"use server";

import { revalidatePath } from "next/cache";
import { isSafeSocialUrl } from "@/shared/lib/url-policy";
import type { z } from "zod";
import { prisma } from "@/shared/lib/prisma";
import { resolveTextUpdate } from "@/admin/lib/legacy-text";
import { reportApplicationFailure, revalidateAfterCommit } from "@/admin/lib/action-observability";
import { requirePanelAccess } from "@/admin/auth/current-user";
import {
  ICONOS_REDES,
  redSocialFormSchema,
  redSocialUpdateSchema,
  type RedSocialFormFieldErrors,
  type RedSocialFormValues,
} from "./schema";

export type RedSocialActionResult =
  | { ok: true }
  | { ok: false; message?: string; fieldErrors?: RedSocialFormFieldErrors };

function flattenErrors(error: z.ZodError): RedSocialFormFieldErrors {
  const result: RedSocialFormFieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path[0] as keyof RedSocialFormValues;
    if (!result[key]) result[key] = [];
    result[key]!.push(issue.message);
  }
  return result;
}

export async function createRedSocial(
  input: unknown
): Promise<RedSocialActionResult> {
  await requirePanelAccess();

  const parsed = redSocialFormSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, fieldErrors: flattenErrors(parsed.error) };
  }

  try { await prisma.redSocial.create({
    data: {
      nombre: parsed.data.nombre,
      url: parsed.data.url,
      icono: parsed.data.icono,
      activo: parsed.data.activo,
      orden: parsed.data.orden,
    },
  }); } catch {
    reportApplicationFailure("admin.write");
    return { ok: false, message: "No se pudo guardar la red social. Inténtalo nuevamente." };
  }

  revalidateAfterCommit(() => { revalidatePath("/"); revalidatePath("/admin/redes"); });
  return { ok: true };
}

export async function updateRedSocial(
  id: string,
  input: unknown
): Promise<RedSocialActionResult> {
  await requirePanelAccess();
  if (typeof id !== "string" || !id.trim()) return { ok: false, message: "Datos inválidos" };

  const parsed = redSocialUpdateSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, fieldErrors: flattenErrors(parsed.error) };
  }

  const raw = input as Record<string, unknown>;
  let result: string;
  try { result = await prisma.$transaction(async (tx) => {
    const existing = await tx.redSocial.findUnique({ where: { id } });
    if (!existing) return "missing";
    const nombre = resolveTextUpdate(raw.nombre, parsed.data.nombre, existing.nombre, 100);
    const url = raw.url === existing.url || isSafeSocialUrl(raw.url) ? raw.url : null;
    if (!url) return "invalid-url";
    if (!nombre.ok) return "invalid-name";
    const knownIcon = ICONOS_REDES.some(({ value }) => value === parsed.data.icono);
    const unchangedLegacyIcon = typeof raw.icono === "string" && raw.icono === existing.icono && !knownIcon;
    if (!knownIcon && !unchangedLegacyIcon) return "invalid-icon";
    await tx.redSocial.update({
      where: { id },
      data: {
        nombre: nombre.value!,
        url,
        icono: unchangedLegacyIcon ? existing.icono : parsed.data.icono,
        activo: parsed.data.activo,
        orden: parsed.data.orden,
      },
    });
    return "saved";
  }); } catch {
    reportApplicationFailure("admin.write");
    return { ok: false, message: "No se pudo guardar la red social. Inténtalo nuevamente." };
  }
  if (result === "missing") return { ok: false, message: "Red social no encontrada" };
  if (result === "invalid-name") return { ok: false, message: "El nombre de la red es demasiado largo" };
  if (result === "invalid-url") return { ok: false, fieldErrors: { url: ["Usa una URL HTTPS válida, sin credenciales ni puerto personalizado"] } };
  if (result === "invalid-icon") return { ok: false, fieldErrors: { icono: ["Selecciona un icono válido"] } };

  revalidateAfterCommit(() => { revalidatePath("/"); revalidatePath("/admin/redes"); });
  return { ok: true };
}

export async function deleteRedSocial(id: string): Promise<RedSocialActionResult> {
  await requirePanelAccess();
  if (typeof id !== "string" || !id.trim()) return { ok: false, message: "Datos inválidos" };

  try {
    const deleted = await prisma.redSocial.deleteMany({ where: { id } });
    if (deleted.count === 0) return { ok: false, message: "El registro ya no existe o fue eliminado previamente." };
  } catch {
    reportApplicationFailure("admin.delete");
    return { ok: false, message: "No se pudo eliminar la red social." };
  }
  revalidateAfterCommit(() => { revalidatePath("/"); revalidatePath("/admin/redes"); });
  return { ok: true };
}
