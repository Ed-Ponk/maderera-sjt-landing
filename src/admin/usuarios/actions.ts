"use server";

import { revalidatePath } from "next/cache";
import type { z } from "zod";
import { prisma } from "@/shared/lib/prisma";
import { requirePanelAccess, type CurrentUser } from "@/admin/auth/current-user";
import { redirect } from "next/navigation";
import { Denied, writeUser, type Mutation } from "./write";
import { reportApplicationFailure, revalidateAfterCommit } from "@/admin/lib/action-observability";
import { hashPassword, verifyPassword } from "@/admin/auth/password";
import {
  createUsuarioSchema,
  updateUsuarioSchema,
  type UpdateUsuarioValues,
  type UsuarioFormFieldErrors,
  type CreateUsuarioValues,
} from "./schema";

export type UsuarioActionResult =
  | { ok: true }
  | { ok: false; message?: string; fieldErrors?: UsuarioFormFieldErrors };

function flattenErrors(error: z.ZodError): UsuarioFormFieldErrors {
  const result: UsuarioFormFieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path[0] as keyof CreateUsuarioValues;
    if (!result[key]) result[key] = [];
    result[key]!.push(issue.message);
  }
  return result;
}

function failure(error: unknown): UsuarioActionResult {
  if (error instanceof Denied) return { ok: false, message: error.message };
  const code = (error as { code?: string } | null)?.code;
  if (code === "P2002") return { ok: false, fieldErrors: { email: ["Ya existe un usuario con ese email"] } };
  if (code && ["P1008", "P2024", "P2028", "P2034"].includes(code)) {
    return { ok: false, message: "Conflicto de escritura. Recarga antes de reintentar." };
  }
  reportApplicationFailure("admin.write");
  return { ok: false, message: "No se pudo guardar el cambio." };
}

async function commit(actor: CurrentUser, prepare: () => Promise<Mutation>): Promise<UsuarioActionResult> {
  let revoked: boolean;
  try {
    revoked = await writeUser(prisma, actor, await prepare());
  } catch (error) {
    return failure(error);
  }
  revalidateAfterCommit(() => revalidatePath("/admin/usuarios"));
  if (revoked) redirect("/admin/login?expired=1");
  return { ok: true };
}

export async function createUsuario(input: CreateUsuarioValues): Promise<UsuarioActionResult> {
  const actor = await requirePanelAccess();
  const parsed = createUsuarioSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: flattenErrors(parsed.error) };
  const { nombre, email, rol, activo, password } = parsed.data;
  return commit(actor, async () => ({
    kind: "create", fields: { nombre, email: email.toLowerCase(), rol, activo, passwordHash: await hashPassword(password) },
  }));
}

export async function updateUsuario(id: string, input: UpdateUsuarioValues): Promise<UsuarioActionResult> {
  const actor = await requirePanelAccess();
  if (typeof id !== "string" || !id.trim()) return { ok: false, message: "Datos inválidos" };
  const parsed = updateUsuarioSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: flattenErrors(parsed.error) };
  const { nombre, email, rol, activo, password } = parsed.data;
  return commit(actor, async () => {
    const fields = { nombre, email: email.toLowerCase(), rol, activo };
    if (password === undefined) return { kind: "edit", id, fields };
    const target = await prisma.usuario.findUnique({ where: { id }, select: { passwordHash: true } });
    if (!target) throw new Denied("Usuario no encontrado");
    const same = await verifyPassword(password, target.passwordHash);
    return { kind: "edit", id, comparedHash: target.passwordHash,
      samePassword: same, fields: { ...fields, passwordHash: await hashPassword(password) } };
  });
}

export async function setActivo(id: string, activo: boolean): Promise<UsuarioActionResult> {
  const actor = await requirePanelAccess();
  if (typeof id !== "string" || !id.trim() || typeof activo !== "boolean") return { ok: false, message: "Datos inválidos" };
  return commit(actor, async () => ({ kind: "edit", id, fields: { activo } }));
}

export async function deleteUsuario(id: string): Promise<UsuarioActionResult> {
  const actor = await requirePanelAccess();
  if (typeof id !== "string" || !id.trim()) return { ok: false, message: "Datos inválidos" };
  return commit(actor, async () => ({ kind: "delete", id }));
}
