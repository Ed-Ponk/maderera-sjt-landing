"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "@prisma/client";
import { normalizeMobile } from "@/shared/lib/commercial";
import type { z } from "zod";
import { prisma } from "@/shared/lib/prisma";
import { requireRole } from "@/admin/auth/current-user";
import {
  contactoFormSchema,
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

async function authorizeContactoEditor() {
  try {
    return await requireRole("ADMIN");
  } catch {
    redirect("/admin/login");
  }
}

async function save(input: ContactoFormValues, id?: string): Promise<ContactoActionResult> {
  await authorizeContactoEditor();
  const parsed = contactoFormSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: flattenErrors(parsed.error) };
  const data = { ...parsed.data, cargo: parsed.data.cargo ?? null };
  try {
    const saved = await prisma.$transaction(async tx => {
      // Historical records may use spaces or a local prefix.
      const others = await tx.contacto.findMany({ select: { whatsapp: true, id: true } });
      if (others.some(c => c.id !== id && normalizeMobile(c.whatsapp) === data.whatsapp)) return false;
      if (id !== undefined) await tx.contacto.update({ where: { id }, data });
      else await tx.contacto.create({ data });
      return true;
    });
    if (!saved) return { ok: false, message: "WhatsApp ya registrado. Reutiliza el contacto existente." };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2002", "P2025"].includes(error.code))
      return { ok: false, message: "El contacto cambió o el WhatsApp ya está registrado." };
    throw error;
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function createContacto(input: ContactoFormValues) {
  return save(input);
}

export async function updateContacto(id: string, input: ContactoFormValues) {
  if (typeof id !== "string" || !id) return { ok: false, message: "Contacto inválido" } as const;
  return save(input, id);
}

export async function deleteContacto(id: string): Promise<ContactoActionResult> {
  await authorizeContactoEditor();

  const exists = await prisma.contacto.findUnique({ where: { id }, select: { id: true } });
  if (!exists) return { ok: false, message: "Contacto no encontrado" };

  try {
    await prisma.contacto.delete({ where: { id } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003")
      return { ok: false, message: "Reasigna o desvincula las sedes antes de eliminar el contacto." };
    throw error;
  }

  revalidatePath("/", "layout");
  revalidatePath("/admin/contactos");
  return { ok: true };
}
