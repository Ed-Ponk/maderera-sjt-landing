"use server";

import { acceptsImage } from "@/admin/lib/images";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/shared/lib/prisma";
import { requirePanelAccess } from "@/admin/auth/current-user";
import { CONTENT_IMAGE_KEYS } from "./content";
import { reportApplicationFailure, revalidateAfterCommit } from "@/admin/lib/action-observability";

export type ContentActionResult =
  | { ok: true }
  | { ok: false; message?: string };

const schema = z.object({
  key: z
    .string()
    .refine((k) => CONTENT_IMAGE_KEYS.some((c) => c.key === k), "Clave desconocida"),
  value: z.string().trim().min(1, "La URL de la imagen es requerida"),
});

export async function updateSiteContent(
  key: string,
  value: string
): Promise<ContentActionResult> {
  await requirePanelAccess();

  const parsed = schema.safeParse({ key, value });
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Datos inválidos" };
  }

  try {
    if (!await acceptsImage(parsed.data.value, "contenido")) return { ok: false, message: "Imagen inválida" };
    await prisma.siteContent.upsert({
      where: { key: parsed.data.key },
      create: { key: parsed.data.key, value: parsed.data.value },
      update: { value: parsed.data.value },
    });
  } catch {
    reportApplicationFailure("admin.write");
    return { ok: false, message: "No se pudo guardar el contenido. Inténtalo nuevamente." };
  }

  revalidateAfterCommit(() => { revalidatePath("/"); revalidatePath("/nosotros"); revalidatePath("/admin/contenido"); });
  return { ok: true };
}
