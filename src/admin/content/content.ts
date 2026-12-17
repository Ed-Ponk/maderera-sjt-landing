import { displayImage } from "@/admin/lib/image-reference";
import { prisma } from "@/shared/lib/prisma";

export interface ContentImageKey {
  key: string;
  label: string;
  fallback: string;
  hint?: string;
}

export const CONTENT_IMAGE_KEYS: ContentImageKey[] = [
  {
    key: "inicio_hero_imagen",
    label: "Inicio — Imagen hero",
    hint: "Opcional. Usa una imagen corporativa aprobada; si no existe, se muestra una composición tipográfica.",
    fallback: "",
  },
  {
    key: "inicio_categoria_madera_imagen",
    label: "Inicio — Categoría Maderas en Tablones",
    hint: "Opcional. Si no existe una fotografía válida, se muestra una ilustración esquemática.",
    fallback: "",
  },
  {
    key: "inicio_categoria_tablero_imagen",
    label: "Inicio — Categoría Triplays y Tableros",
    hint: "Opcional. Si no existe una fotografía válida, se muestra una ilustración esquemática.",
    fallback: "",
  },
  {
    key: "inicio_categoria_acabados_imagen",
    label: "Inicio — Categoría Acabados y Complementos",
    hint: "Opcional. Si no existe una fotografía válida, se muestra un recurso gráfico neutral.",
    fallback: "",
  },
  {
    key: "nosotros_imagen_1",
    label: "Nosotros — Imagen principal",
    hint: "Opcional. Usa una fotografía corporativa auténtica y aprobada.",
    fallback: "",
  },
  {
    key: "nosotros_imagen_2",
    label: "Nosotros — Imagen complementaria",
    hint: "Opcional. Si no existe una fotografía válida, se muestra una composición tipográfica.",
    fallback: "",
  },
];

/**
 * Devuelve un mapa key -> value con los contenidos almacenados.
 * Las claves ausentes no aparecen: la interfaz pública utiliza un recurso neutral.
 */
export async function getContentImages(): Promise<Record<string, string>> {
  const keys = CONTENT_IMAGE_KEYS.map((c) => c.key);
  const rows = await prisma.siteContent.findMany({
    where: { key: { in: keys } },
  });
  return Object.fromEntries(rows.filter(r => displayImage(r.value, "contenido")).map((r) => [r.key, r.value]));
}
