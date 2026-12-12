import { z } from "zod";

const rol = z.enum(["ADMIN", "VENDEDOR"]);
const password = z.string().trim()
  .min(8, "La contraseña debe tener al menos 8 caracteres")
  .max(128, "La contraseña es demasiado larga");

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
  password: z.preprocess(
    value => typeof value === "string" && !value.trim() ? undefined : value,
    password.optional()
  ),
});

export type CreateUsuarioValues = z.infer<typeof createUsuarioSchema>;
export type UpdateUsuarioValues = z.infer<typeof updateUsuarioSchema>;
export type UsuarioFormFieldErrors = Partial<Record<keyof CreateUsuarioValues, string[]>>;
