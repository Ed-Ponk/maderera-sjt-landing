import { z } from "zod";

const sedeText = {
  nombre: z.string().trim().min(2, "El nombre es requerido").max(200, "El nombre de la sede es demasiado largo"),
  direccion: z.string().trim().min(1, "La dirección es requerida").max(500, "La dirección es demasiado larga"),
};

const sedeFields = {
  telefono: z.string().trim().max(50),
  contactoId: z.string().min(1).nullable(),
  horario: z.string().trim().max(400).nullable(),
};

export const sedeFormSchema = z.object({
  ...sedeText,
  ...sedeFields,
  esProximamente: z.boolean().default(false),
  activa: z.boolean().default(true),
  imagenes: z.array(z.string().min(1)).max(50, "Máximo 50 imágenes").default([]),
});

export const sedeUpdateSchema = z.object({
  nombre: z.string().trim().min(2, "El nombre es requerido"),
  direccion: z.string().trim().min(1, "La dirección es requerida"),
  ...sedeFields,
  esProximamente: z.boolean(),
  activa: z.boolean(),
  imagenes: z.array(z.string().min(1)),
});

export type SedeFormValues = z.infer<typeof sedeFormSchema>;
export type SedeFormFieldErrors = Partial<Record<keyof SedeFormValues, string[]>>;
