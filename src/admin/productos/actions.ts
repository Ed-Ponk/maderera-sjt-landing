"use server";

import { acceptsImage } from "@/admin/lib/images";
import { revalidatePath } from "next/cache";
import type { z } from "zod";
import { prisma } from "@/shared/lib/prisma";
import { requirePanelAccess, requireRole } from "@/admin/auth/current-user";
import { uniqueSlug } from "@/admin/lib/unique-slug";
import {
  productoFormSchema,
  type ProductoFormFieldErrors,
  type ProductoFormValues,
} from "./schema";

export type ProductoActionResult =
  | { ok: true }
  | { ok: false; message?: string; fieldErrors?: ProductoFormFieldErrors };

function flattenErrors(error: z.ZodError): ProductoFormFieldErrors {
  const result: ProductoFormFieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path[0] as keyof ProductoFormValues;
    if (!result[key]) result[key] = [];
    result[key]!.push(issue.message);
  }
  return result;
}

function buildProductData(data: ProductoFormValues) {
  return {
    nombre: data.nombre,
    descripcion: data.descripcion,
    tipoProducto: data.tipoProducto,
    destacado: data.destacado,
    tipoMadera:
      data.tipoProducto === "TABLERO_PROCESADO" ? null : (data.tipoMadera ?? null),
    densidad: data.densidad ?? null,
    humedad: data.humedad ?? null,
    espesorMm: data.espesorMm ?? null,
    anchoMm: data.anchoMm ?? null,
    largoMm: data.largoMm ?? null,
    medidasDisplay: data.medidasDisplay ?? null,
    categoriaId: data.categoriaId,
  };
}

async function saveProduct(input: ProductoFormValues, id?: string): Promise<ProductoActionResult> {
  const parsed = productoFormSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: flattenErrors(parsed.error) };
  const data = parsed.data;
  const error = await prisma.$transaction(async tx => {
    const existing = id === undefined ? null : await tx.producto.findUnique({ where: { id }, include: { imagenes: { orderBy: { orden: "asc" } } } });
    if (id !== undefined && !existing) return "Producto no encontrado";
    const previous = existing?.imagenes.length ? existing.imagenes.map(i => i.url)
      : existing?.imagenUrl ? [existing.imagenUrl] : [];
    const changed = JSON.stringify(previous) !== JSON.stringify(data.imagenes);
    const previousCount = new Map<string, number>();
    for (const url of previous) previousCount.set(url, (previousCount.get(url) ?? 0) + 1);
    const seen = new Map<string, number>();
    const accepted = new Map<string, boolean>();
    for (const url of data.imagenes) {
      const next = (seen.get(url) ?? 0) + 1;
      seen.set(url, next);
      if (next <= (previousCount.get(url) ?? 0)) continue;
      if (previousCount.has(url)) return "Imagen de producto inválida";
      if (!accepted.has(url)) accepted.set(url, await acceptsImage(url, "productos"));
      if (!accepted.get(url)) return "Imagen de producto inválida";
    }
    if (!await tx.categoria.findUnique({ where: { id: data.categoriaId } })) return "Categoría inexistente";
    const ids = Object.keys(data.estadosPorSede);
    const count = await tx.sede.count({ where: { activa: true, id: { in: ids } } });
    if (count !== ids.length) return "Sede inactiva o inexistente";
    const slug = existing?.nombre === data.nombre ? existing.slug : await uniqueSlug(
      data.nombre, slug => tx.producto.findUnique({ where: { slug }, select: { id: true } }), id
    );
    const fields = { ...buildProductData(data), slug, imagenUrl: data.imagenes[0] ?? "" };
    const create = data.imagenes.map((url, orden) => ({ url, orden }));
    const product = existing
      ? await tx.producto.update({ where: { id }, data: { ...fields, imagenUrl: changed ? fields.imagenUrl : undefined, imagenes: !changed ? undefined : { deleteMany: {}, create } } })
      : await tx.producto.create({ data: { ...fields, imagenes: { create } } });
    for (const [sedeId, estado] of Object.entries(data.estadosPorSede)) {
      const key = { productoId: product.id, sedeId };
      if (estado === "SIN_REGISTRO") {
        await tx.productoSede.deleteMany({ where: key });
      } else {
        await tx.productoSede.upsert({
          where: { productoId_sedeId: key }, create: { ...key, estado }, update: { estado },
        });
      }
    }
    return null;
  });
  if (error) return { ok: false, message: error };
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function createProducto(input: ProductoFormValues) {
  await requirePanelAccess("productos");
  return saveProduct(input);
}

export async function updateProducto(id: string, input: ProductoFormValues): Promise<ProductoActionResult> {
  await requirePanelAccess("productos");
  if (typeof id !== "string" || !id.trim()) return { ok: false, message: "Producto inválido" };
  return saveProduct(input, id);
}

export async function deleteProducto(id: string): Promise<ProductoActionResult> {
  await requireRole("ADMIN");
  if (typeof id !== "string" || !id.trim()) return { ok: false, message: "Datos inválidos" };

  const exists = await prisma.producto.findUnique({ where: { id }, select: { id: true } });
  if (!exists) return { ok: false, message: "Producto no encontrado" };

  await prisma.producto.delete({ where: { id } });

  revalidatePath("/catalogo");
  revalidatePath("/", "layout");
  return { ok: true };
}
