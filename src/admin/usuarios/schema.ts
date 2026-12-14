import { fitsBcrypt } from "../auth/policy";
import { z } from "zod";

const rol = z.enum(["ADMIN", "VENDEDOR"]);
const password = z.string()
  .refine(fitsBcrypt, "La contraseña debe contener Unicode válido y como máximo 72 bytes UTF-8")
  .refine(value => value.length >= 15 && Array.from(value).length >= 15, "Mínimo 15 caracteres Unicode");

export const createUsuarioSchema = z.object({
  nombre: z.string().trim().min(2, "El nombre es requerido").max(100, "El nombre es demasiado largo"),
  email: z.string().trim().email("Ingresa un email válido"),
  rol,
  password,
  activo: z.boolean().default(true),
});

export const updateUsuarioSchema = createUsuarioSchema.extend({
  rol: rol.optional(),
  activo: z.boolean().optional(),
  password: password.optional(),
});

export type CreateUsuarioValues = z.infer<typeof createUsuarioSchema>;
export type UpdateUsuarioValues = z.infer<typeof updateUsuarioSchema>;
export type UsuarioFormFieldErrors = Partial<Record<keyof CreateUsuarioValues, string[]>>;
