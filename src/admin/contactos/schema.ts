import { normalizeMobile } from "@/shared/lib/commercial";
import { z } from "zod";

const emptyToNull = (v: unknown) =>
  typeof v === "string" && v.trim() === "" ? null : v;

export const contactoFormSchema = z.object({
  nombre: z.string().trim().min(2, "El nombre es requerido"),
  whatsapp: z.string().transform((raw, ctx) => {
    const number = normalizeMobile(raw);
    if (number) return number;
    ctx.addIssue({ code: "custom", message: "Ingresa un móvil peruano válido." });
    return z.NEVER;
  }),
  cargo: z.preprocess(emptyToNull, z.string().trim().nullable()).optional().nullable(),
  activo: z.boolean().default(true),
});

export type ContactoFormValues = z.infer<typeof contactoFormSchema>;

export type ContactoFormFieldErrors = Partial<
  Record<keyof ContactoFormValues, string[]>
>;
