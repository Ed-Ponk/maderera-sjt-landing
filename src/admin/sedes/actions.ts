"use server";

import { acceptsImage } from "@/admin/lib/images";
import { revalidatePath } from "next/cache";
import type { z } from "zod";
import { prisma } from "@/shared/lib/prisma";
import { requirePanelAccess } from "@/admin/auth/current-user";
import { uniqueSlug } from "@/admin/lib/unique-slug";
import {
  sedeFormSchema,
  type SedeFormFieldErrors,
  type SedeFormValues,
} from "./schema";

export type SedeActionResult =
  | { ok: true }
  | { ok: false; message?: string; fieldErrors?: SedeFormFieldErrors };

function flattenErrors(error: z.ZodError): SedeFormFieldErrors {
  const result: SedeFormFieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path[0] as keyof SedeFormValues;
    if (!result[key]) result[key] = [];
    result[key]!.push(issue.message);
  }
  return result;
}

function buildSedeData(data: SedeFormValues) {
  return {
    nombre: data.nombre,
    direccion: data.direccion,
    telefono: data.telefono,
    contactoId: data.contactoId,
    horario: data.horario || null,
    esProximamente: data.esProximamente,
    activa: data.activa,
  };
}

export async function createSede(
  input: SedeFormValues
): Promise<SedeActionResult> {
  await requirePanelAccess();

  const parsed = sedeFormSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, fieldErrors: flattenErrors(parsed.error) };
  }

  const data = parsed.data;
  for (const url of data.imagenes) if (!await acceptsImage(url, "sedes")) {
    return { ok: false, message: "Imagen de sede inválida" };
  }
  if (data.contactoId && !await prisma.contacto.findUnique({ where: { id: data.contactoId }, select: { id: true } })) {
    return { ok: false, message: "El contacto seleccionado ya no existe." };
  }
  const slug = await uniqueSlug(data.nombre, (s) =>
    prisma.sede.findUnique({ where: { slug: s }, select: { id: true } })
  );

  const imagenes = data.imagenes.length > 0 ? data.imagenes : null;

  await prisma.sede.create({
    data: {
      ...buildSedeData(data),
      slug,
      imagenUrl: imagenes?.[0] ?? null,
      imagenes: imagenes
        ? { create: imagenes.map((url, i) => ({ url, orden: i })) }
        : undefined,
    },
  });

  revalidatePath("/sedes");
  revalidatePath("/sedes/[sedeSlug]", "page");
  revalidatePath("/producto/[productSlug]", "page");
  revalidatePath("/catalogo/[categorySlug]", "page");
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function updateSede(
  id: string,
  input: SedeFormValues
): Promise<SedeActionResult> {
  await requirePanelAccess();
  if (typeof id !== "string" || !id.trim()) return { ok: false, message: "Datos inválidos" };

  const parsed = sedeFormSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, fieldErrors: flattenErrors(parsed.error) };
  }

  const data = parsed.data;
  if (data.contactoId && !await prisma.contacto.findUnique({ where: { id: data.contactoId }, select: { id: true } })) {
    return { ok: false, message: "El contacto seleccionado ya no existe." };
  }
  const existing = await prisma.sede.findUnique({
    where: { id },
    include: { imagenes: { orderBy: { orden: "asc" } } },
  });
  if (!existing) return { ok: false, message: "Sede no encontrada" };

  const slug = data.nombre === existing.nombre ? existing.slug : await uniqueSlug(
    data.nombre,
    (s) => prisma.sede.findUnique({ where: { slug: s }, select: { id: true } }),
    id
  );

  const imagenes = data.imagenes.length > 0 ? data.imagenes : null;

  const urls = existing.imagenes.length ? existing.imagenes.map(i => i.url)
    : existing.imagenUrl ? [existing.imagenUrl] : [];
  const changed = JSON.stringify(urls) !== JSON.stringify(data.imagenes);
  const previousCount = new Map<string, number>();
  for (const url of urls) previousCount.set(url, (previousCount.get(url) ?? 0) + 1);
  const seen = new Map<string, number>();
  const accepted = new Map<string, boolean>();
  for (const url of data.imagenes) {
    const next = (seen.get(url) ?? 0) + 1;
    seen.set(url, next);
    if (next <= (previousCount.get(url) ?? 0)) continue;
    if (previousCount.has(url)) return { ok: false, message: "Imagen de sede inválida" };
    if (!accepted.has(url)) accepted.set(url, await acceptsImage(url, "sedes"));
    if (!accepted.get(url)) return { ok: false, message: "Imagen de sede inválida" };
  }
  await prisma.sede.update({
    where: { id },
    data: {
      ...buildSedeData(data),
      slug,
      imagenUrl: changed ? imagenes?.[0] ?? null : undefined,
      imagenes: !changed ? undefined : {
        deleteMany: {},
        create: (imagenes ?? []).map((url, i) => ({ url, orden: i })),
      },
    },
  });

  revalidatePath("/sedes");
  revalidatePath("/sedes/[sedeSlug]", "page");
  revalidatePath("/producto/[productSlug]", "page");
  revalidatePath("/catalogo/[categorySlug]", "page");
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function deleteSede(id: string): Promise<SedeActionResult> {
  await requirePanelAccess();
  if (typeof id !== "string" || !id.trim()) return { ok: false, message: "Datos inválidos" };

  const exists = await prisma.sede.findUnique({ where: { id }, select: { id: true } });
  if (!exists) return { ok: false, message: "Sede no encontrada" };

  await prisma.sede.delete({ where: { id } });

  revalidatePath("/sedes");
  revalidatePath("/", "layout");
  return { ok: true };
}
