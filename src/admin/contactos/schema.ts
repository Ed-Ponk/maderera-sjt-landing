import { normalizeMobile } from "@/shared/lib/commercial";
import { z } from "zod";

const emptyToNull = (v: unknown) =>
  typeof v === "string" && v.trim() === "" ? null : v;

const whatsapp = z.string().transform((raw, ctx) => {
  const number = normalizeMobile(raw);
  if (number) return number;
  ctx.addIssue({ code: "custom", message: "Ingresa un móvil peruano válido." });
  return z.NEVER;
});

export const contactoFormSchema = z.object({
  nombre: z.string().trim().min(2, "El nombre es requerido").max(200, "El nombre es demasiado largo"),
  whatsapp,
  cargo: z.preprocess(emptyToNull, z.string().trim().max(150, "El cargo es demasiado largo").nullable()).optional().nullable(),
  activo: z.boolean().default(true),
});

export const contactoUpdateSchema = z.object({
  nombre: z.string().trim().min(2, "El nombre es requerido"),
  whatsapp,
  cargo: z.preprocess(emptyToNull, z.string().trim().nullable()).nullable(),
  activo: z.boolean(),
});

export type ContactoFormValues = z.infer<typeof contactoFormSchema>;
export type ContactoFormFieldErrors = Partial<Record<keyof ContactoFormValues, string[]>>;
