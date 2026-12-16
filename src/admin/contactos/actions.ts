"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { normalizeMobile } from "@/shared/lib/commercial";
import { resolveTextUpdate } from "@/admin/lib/legacy-text";
import { reportApplicationFailure, revalidateAfterCommit } from "@/admin/lib/action-observability";
import type { z } from "zod";
import { prisma } from "@/shared/lib/prisma";
import { requirePanelAccess } from "@/admin/auth/current-user";
import {
  contactoFormSchema,
  contactoUpdateSchema,
  type ContactoFormFieldErrors,
  type ContactoFormValues,
} from "./schema";

export type ContactoActionResult =
  | { ok: true }
  | { ok: false; message?: string; fieldErrors?: ContactoFormFieldErrors };

function flattenErrors(error: z.ZodError): ContactoFormFieldErrors {
  const result: ContactoFormFieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path[0] as keyof ContactoFormValues;
    if (!result[key]) result[key] = [];
    result[key]!.push(issue.message);
  }
  return result;
}

async function save(input: unknown, id?: string): Promise<ContactoActionResult> {
  const parsed = (id === undefined ? contactoFormSchema : contactoUpdateSchema).safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: flattenErrors(parsed.error) };
  const data = { ...parsed.data, cargo: parsed.data.cargo ?? null };
  const raw = input as Record<string, unknown>;
  try {
    const saved = await prisma.$transaction(async tx => {
      const existing = id === undefined ? null : await tx.contacto.findUnique({ where: { id } });
      if (id !== undefined && !existing) return "missing" as const;
      if (existing) {
        const nombre = resolveTextUpdate(raw.nombre, data.nombre, existing.nombre, 200);
        const cargo = resolveTextUpdate(raw.cargo, data.cargo, existing.cargo, 150);
        if (!nombre.ok || !cargo.ok) return "invalid" as const;
        data.nombre = nombre.value!;
        data.cargo = cargo.value;
      }
      // Historical records may use spaces or a local prefix.
      const others = await tx.contacto.findMany({ select: { whatsapp: true, id: true } });
      if (others.some(c => c.id !== id && normalizeMobile(c.whatsapp) === data.whatsapp)) return "duplicate" as const;
      if (id !== undefined) await tx.contacto.update({ where: { id }, data });
      else await tx.contacto.create({ data });
      return "saved" as const;
    });
    if (saved === "missing") return { ok: false, message: "Contacto no encontrado" };
    if (saved === "invalid") return { ok: false, message: "Nombre o cargo superan el máximo permitido" };
    if (saved === "duplicate") return { ok: false, message: "WhatsApp ya registrado. Reutiliza el contacto existente." };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2002", "P2025"].includes(error.code))
      return { ok: false, message: "El contacto cambió o el WhatsApp ya está registrado." };
    reportApplicationFailure("admin.write");
    return { ok: false, message: "No se pudo guardar el contacto. Inténtalo nuevamente." };
  }
  revalidateAfterCommit(() => revalidatePath("/", "layout"));
  return { ok: true };
}

export async function createContacto(input: unknown) {
  await requirePanelAccess();
  return save(input);
}

export async function updateContacto(id: string, input: unknown) {
  await requirePanelAccess();
  if (typeof id !== "string" || !id.trim()) return { ok: false, message: "Contacto inválido" } as const;
  return save(input, id);
}

export async function deleteContacto(id: string): Promise<ContactoActionResult> {
  await requirePanelAccess();
  if (typeof id !== "string" || !id.trim()) return { ok: false, message: "Datos inválidos" };

  try {
    const deleted = await prisma.contacto.deleteMany({ where: { id } });
    if (deleted.count === 0) return { ok: false, message: "El registro ya no existe o fue eliminado previamente." };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003")
      return { ok: false, message: "Reasigna o desvincula las sedes antes de eliminar el contacto." };
    reportApplicationFailure("admin.delete");
    return { ok: false, message: "No se pudo eliminar el contacto." };
  }

  revalidateAfterCommit(() => { revalidatePath("/", "layout"); revalidatePath("/admin/contactos"); });
  return { ok: true };
}
