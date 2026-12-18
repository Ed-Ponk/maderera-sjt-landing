"use server";

import { acceptsImage } from "@/admin/lib/images";
import { revalidatePath } from "next/cache";
import type { z } from "zod";
import { prisma } from "@/shared/lib/prisma";
import { requirePanelAccess } from "@/admin/auth/current-user";
import { uniqueSlug } from "@/admin/lib/unique-slug";
import { resolveTextUpdate } from "@/admin/lib/legacy-text";
import { reportApplicationFailure, revalidateAfterCommit } from "@/admin/lib/action-observability";
import {
  sedeFormSchema,
  sedeUpdateSchema,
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
  try {
    for (const url of data.imagenes) if (!await acceptsImage(url, "sedes")) {
      return { ok: false, message: "Imagen de sede inválida" };
    }
  } catch {
    reportApplicationFailure("admin.write");
    return { ok: false, message: "No se pudo validar la galería de la sede." };
  }
  try {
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
  } catch {
    reportApplicationFailure("admin.write");
    return { ok: false, message: "No se pudo guardar la sede. Inténtalo nuevamente." };
  }

  revalidateAfterCommit(() => {
    revalidatePath("/sedes"); revalidatePath("/sedes/[sedeSlug]", "page");
    revalidatePath("/producto/[productSlug]", "page"); revalidatePath("/catalogo/[categorySlug]", "page");
    revalidatePath("/sitemap.xml");
    revalidatePath("/", "layout");
  });
  return { ok: true };
}

export async function updateSede(
  id: string,
  input: unknown
): Promise<SedeActionResult> {
  await requirePanelAccess();
  if (typeof id !== "string" || !id.trim()) return { ok: false, message: "Datos inválidos" };

  const parsed = sedeUpdateSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, fieldErrors: flattenErrors(parsed.error) };
  }

  const data = parsed.data;
  const raw = input as Record<string, unknown>;
  let error: string | null;
  try { error = await prisma.$transaction(async (tx) => {
    const existing = await tx.sede.findUnique({
      where: { id },
      include: { imagenes: { orderBy: { orden: "asc" } } },
    });
    if (!existing) return "Sede no encontrada";

    const nombre = resolveTextUpdate(raw.nombre, data.nombre, existing.nombre, 200);
    const direccion = resolveTextUpdate(raw.direccion, data.direccion, existing.direccion, 500);
    if (!nombre.ok || !direccion.ok) return "Nombre o dirección superan el máximo permitido";
    const safeData = { ...data, nombre: nombre.value!, direccion: direccion.value! };

    if (safeData.contactoId && !await tx.contacto.findUnique({ where: { id: safeData.contactoId }, select: { id: true } })) {
      return "El contacto seleccionado ya no existe.";
    }

    const slug = safeData.nombre === existing.nombre ? existing.slug : await uniqueSlug(
      safeData.nombre,
      (s) => tx.sede.findUnique({ where: { slug: s }, select: { id: true } }),
      id
    );

    const urls = existing.imagenes.length ? existing.imagenes.map(i => i.url)
      : existing.imagenUrl ? [existing.imagenUrl] : [];
    const changed = JSON.stringify(urls) !== JSON.stringify(safeData.imagenes);
    if (changed && safeData.imagenes.length > 50) return "Máximo 50 imágenes";
    if (urls.length > 50 && changed) {
      const remaining = new Map<string, number>();
      for (const url of urls) remaining.set(url, (remaining.get(url) ?? 0) + 1);
      for (const url of safeData.imagenes) {
        const count = remaining.get(url) ?? 0;
        if (!count) return "Una galería histórica solo puede conservarse o reducirse";
        if (count === 1) remaining.delete(url);
        else remaining.set(url, count - 1);
      }
    }

    const previousCount = new Map<string, number>();
    for (const url of urls) previousCount.set(url, (previousCount.get(url) ?? 0) + 1);
    const seen = new Map<string, number>();
    const accepted = new Map<string, boolean>();
    for (const url of safeData.imagenes) {
      const next = (seen.get(url) ?? 0) + 1;
      seen.set(url, next);
      if (next <= (previousCount.get(url) ?? 0)) continue;
      if (previousCount.has(url)) return "Imagen de sede inválida";
      if (!accepted.has(url)) accepted.set(url, await acceptsImage(url, "sedes"));
      if (!accepted.get(url)) return "Imagen de sede inválida";
    }

    const imagenes = safeData.imagenes.length > 0 ? safeData.imagenes : null;
    await tx.sede.update({
      where: { id },
      data: {
        ...buildSedeData(safeData),
        slug,
        imagenUrl: changed ? imagenes?.[0] ?? null : undefined,
        imagenes: !changed ? undefined : {
          deleteMany: {},
          create: (imagenes ?? []).map((url, i) => ({ url, orden: i })),
        },
      },
    });
    return null;
  }); } catch {
    reportApplicationFailure("admin.write");
    return { ok: false, message: "No se pudo guardar la sede. Inténtalo nuevamente." };
  }
  if (error) return { ok: false, message: error };

  revalidateAfterCommit(() => {
    revalidatePath("/sedes"); revalidatePath("/sedes/[sedeSlug]", "page");
    revalidatePath("/producto/[productSlug]", "page"); revalidatePath("/catalogo/[categorySlug]", "page");
    revalidatePath("/sitemap.xml");
    revalidatePath("/", "layout");
  });
  return { ok: true };
}

export async function deleteSede(id: string): Promise<SedeActionResult> {
  await requirePanelAccess();
  if (typeof id !== "string" || !id.trim()) return { ok: false, message: "Datos inválidos" };

  try {
    const deleted = await prisma.sede.deleteMany({ where: { id } });
    if (deleted.count === 0) return { ok: false, message: "El registro ya no existe o fue eliminado previamente." };
  } catch {
    reportApplicationFailure("admin.delete");
    return { ok: false, message: "No se pudo eliminar la sede." };
  }
  revalidateAfterCommit(() => { revalidatePath("/sedes"); revalidatePath("/sitemap.xml"); revalidatePath("/", "layout"); });
  return { ok: true };
}
