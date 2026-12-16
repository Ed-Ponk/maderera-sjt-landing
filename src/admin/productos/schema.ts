import { z } from "zod";

const emptyToNull = (v: unknown) =>
  typeof v === "string" && v.trim() === "" ? null : v;

const productFields = {
  nombre: z.string().trim().min(2, "El nombre es requerido").max(200, "El nombre es demasiado largo"),
  descripcion: z.string().trim().min(1, "La descripción es requerida").max(2000, "La descripción es demasiado larga"),
  tipoProducto: z.enum(["MADERA_TABLON", "TABLERO_PROCESADO", "ACABADO"]),
  categoriaId: z.string().min(1, "Selecciona una categoría"),
  tipoMadera: z.preprocess(emptyToNull, z.string().trim().min(1, "Indica la especie de madera").max(150, "El tipo de madera es demasiado largo").nullable()).optional().nullable(),
  densidad: z.preprocess(emptyToNull, z.string().trim().max(100, "La densidad es demasiado larga").nullable()).optional().nullable(),
  humedad: z.preprocess(emptyToNull, z.string().trim().max(100, "La humedad es demasiado larga").nullable()).optional().nullable(),
  espesorMm: z.preprocess(emptyToNull, z.number().max(1000000).positive("Debe ser mayor a 0").nullable()).optional().nullable(),
  anchoMm: z.preprocess(emptyToNull, z.number().max(1000000).positive("Debe ser mayor a 0").nullable()).optional().nullable(),
  largoMm: z.preprocess(emptyToNull, z.number().max(1000000).positive("Debe ser mayor a 0").nullable()).optional().nullable(),
  medidasDisplay: z.preprocess(emptyToNull, z.string().trim().max(200, "Las medidas descriptivas son demasiado largas").nullable()).optional().nullable(),
};

// Creation retains the established defaults. The edit contract below requires
// the complete form so an omitted value cannot reset a persisted field.
export const productoFormSchema = z.object({
  ...productFields,
  destacado: z.boolean().default(false),
  imagenes: z.array(z.string().min(1)).max(50, "Máximo 50 imágenes").default([]),
  estadosPorSede: z.record(z.string(), z.enum(["DISPONIBLE", "A_PEDIDO", "NO_DISPONIBLE", "SIN_REGISTRO"]))
    .default({}).refine((value) => Object.keys(value).length <= 50, "Máximo 50 sedes por solicitud"),
});

// Historical text and galleries may exceed the new write limits. The action
// compares them with the persisted values inside its transaction.
export const productoUpdateSchema = z.object({
  ...productFields,
  tipoMadera: z.preprocess(emptyToNull, z.string().trim().min(1, "Indica la especie de madera").nullable()).nullable(),
  densidad: z.preprocess(emptyToNull, z.string().trim().nullable()).nullable(),
  humedad: z.preprocess(emptyToNull, z.string().trim().nullable()).nullable(),
  espesorMm: z.preprocess(emptyToNull, z.number().max(1000000).positive("Debe ser mayor a 0").nullable()).nullable(),
  anchoMm: z.preprocess(emptyToNull, z.number().max(1000000).positive("Debe ser mayor a 0").nullable()).nullable(),
  largoMm: z.preprocess(emptyToNull, z.number().max(1000000).positive("Debe ser mayor a 0").nullable()).nullable(),
  medidasDisplay: z.preprocess(emptyToNull, z.string().trim().nullable()).nullable(),
  destacado: z.boolean(),
  imagenes: z.array(z.string().min(1)),
  estadosPorSede: z.record(z.string(), z.enum(["DISPONIBLE", "A_PEDIDO", "NO_DISPONIBLE", "SIN_REGISTRO"]))
    .optional().refine((value) => value === undefined || Object.keys(value).length <= 50, "Máximo 50 sedes por solicitud"),
});

export type ProductoFormValues = z.infer<typeof productoFormSchema>;
export type ProductoUpdateValues = z.infer<typeof productoUpdateSchema>;

export type ProductoFormFieldErrors = Partial<
  Record<keyof ProductoFormValues, string[]>
>;
