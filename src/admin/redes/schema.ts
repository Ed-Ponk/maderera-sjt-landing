import { z } from "zod";
import { isSafeSocialUrl } from "@/shared/lib/url-policy";

export const ICONOS_REDES = [
  { value: "facebook", label: "Facebook" },
  { value: "instagram", label: "Instagram" },
  { value: "youtube", label: "YouTube" },
  { value: "tiktok", label: "TikTok" },
  { value: "linkedin", label: "LinkedIn" },
  { value: "whatsapp", label: "WhatsApp" },
] as const;

export const iconoRedSocialSchema = z.enum(ICONOS_REDES.map(({ value }) => value) as [string, ...string[]]);
const ordenSchema = z.union([
  z.number(),
  z.string().regex(/^\d+$/, "El orden debe ser un entero no negativo").transform(Number),
]).pipe(z.number().finite().int().min(0).max(2147483647));

export const redSocialFormSchema = z.object({
  nombre: z.string().trim().min(2, "El nombre es requerido").max(100, "El nombre de la red es demasiado largo"),
  url: z.string().max(2048, "La URL no puede superar 2048 caracteres").refine(isSafeSocialUrl, "Usa una URL HTTPS válida, sin credenciales ni puerto personalizado"),
  icono: iconoRedSocialSchema,
  activo: z.boolean().default(true),
  orden: ordenSchema.default(0),
});

export const redSocialUpdateSchema = z.object({
  nombre: z.string().trim().min(2, "El nombre es requerido"),
  // La acción decide en transacción si conserva exactamente una URL histórica o la valida como nueva.
  url: z.string(),
  // An unknown historical icon is accepted here only so the action can allow
  // it unchanged; changing it requires the approved catalog.
  icono: z.string().trim().min(2, "Selecciona un icono"),
  activo: z.boolean(),
  orden: ordenSchema,
});

export type RedSocialFormValues = z.infer<typeof redSocialFormSchema>;
export type RedSocialFormFieldErrors = Partial<Record<keyof RedSocialFormValues, string[]>>;
