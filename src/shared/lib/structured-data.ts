import { BRAND_NAME, SHARE_IMAGE } from "@/shared/lib/seo-metadata";
import { staticImages } from "@/admin/lib/image-reference";
import { publicDisplayImage } from "@/shared/lib/public-image";
import { toAbsoluteUrl } from "@/shared/lib/site-url";
import type { TipoProducto } from "@/shared/lib/types";

const ORGANIZATION_LOGO = "/images/logo_maderera_san_judas_tadeo.png";

export function organizationStructuredData(): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": toAbsoluteUrl("/#organization"),
    name: BRAND_NAME,
    url: toAbsoluteUrl("/"),
    logo: toAbsoluteUrl(ORGANIZATION_LOGO),
  };
}

export type StoreStructuredDataInput = {
  id: string;
  slug: string;
  nombre: string;
  direccion: string;
  activa: boolean;
  esProximamente: boolean;
  imagen?: string | null;
};

export function storeStructuredData(
  sede: StoreStructuredDataInput | null | undefined,
): Record<string, unknown> | null {
  if (!sede?.id || !sede.slug || !sede.activa || sede.esProximamente) return null;

  const url = toAbsoluteUrl(`/sedes/${sede.slug}`);
  const organizationId = toAbsoluteUrl("/#organization");
  if (!url || !organizationId) return null;

  const image = publicDisplayImage(sede.imagen, "sedes");
  const address = sede.direccion.trim() ? sede.direccion : undefined;
  const imageUrl = image ? toAbsoluteUrl(image) : "";

  return {
    "@context": "https://schema.org",
    "@type": "Store",
    "@id": `${url}#store`,
    name: `${BRAND_NAME} - Sede ${sede.nombre}`,
    url,
    parentOrganization: { "@id": organizationId },
    ...(address ? { address } : {}),
    ...(imageUrl ? { image: imageUrl } : {}),
  };
}

export type ProductStructuredDataInput = {
  slug: string;
  nombre: string;
  categoriaNombre: string;
  descripcion: string | null | undefined;
  imagen: string | null | undefined;
  tipoProducto: TipoProducto;
  tipoMadera?: string | null;
  espesorMm?: number | null;
  anchoMm?: number | null;
  largoMm?: number | null;
  densidad?: string | null;
  humedad?: string | null;
  medidasDisplay?: string | null;
};

type ProductPropertyValue = {
  "@type": "PropertyValue";
  name: string;
  value: string | number;
  unitCode?: "MMT";
};

export type ProductStructuredData = {
  "@context": "https://schema.org";
  "@type": "Product";
  "@id": string;
  name: string;
  url: string;
  category: string;
  description?: string;
  image?: string;
  additionalProperty?: ProductPropertyValue[];
};

const PRODUCT_NON_PHOTOGRAPH_IMAGES = new Set([...staticImages, SHARE_IMAGE]);

function nonEmptyText(value: string | null | undefined): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

/** Builds only the public, visible Product facts; it does not query or infer business data. */
export function productStructuredData(product: ProductStructuredDataInput): ProductStructuredData {
  const url = toAbsoluteUrl(`/producto/${product.slug}`);
  const rawImage = publicDisplayImage(product.imagen, "productos");
  const absoluteImage = rawImage && !PRODUCT_NON_PHOTOGRAPH_IMAGES.has(rawImage)
    ? toAbsoluteUrl(rawImage)
    : "";

  const additionalProperty: ProductPropertyValue[] = [];
  if (product.tipoProducto !== "TABLERO_PROCESADO" && nonEmptyText(product.tipoMadera)) {
    additionalProperty.push({ "@type": "PropertyValue", name: "Especie", value: product.tipoMadera });
  }
  if (nonEmptyText(product.densidad)) {
    additionalProperty.push({ "@type": "PropertyValue", name: "Densidad", value: product.densidad });
  }
  if (nonEmptyText(product.humedad)) {
    additionalProperty.push({ "@type": "PropertyValue", name: "Humedad", value: product.humedad });
  }

  const dimensions = [
    ["Espesor", product.espesorMm],
    ["Ancho", product.anchoMm],
    ["Largo", product.largoMm],
  ] as const;
  let hasVisibleDimension = false;
  for (const [name, value] of dimensions) {
    // Mirrors the public ficha's positive millimetre rows and its existing form validation.
    if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) continue;
    hasVisibleDimension = true;
    additionalProperty.push({ "@type": "PropertyValue", name, value, unitCode: "MMT" });
  }

  // Keep the visible free-form measure only when structured dimensions do not already represent it.
  if (!hasVisibleDimension && nonEmptyText(product.medidasDisplay)) {
    additionalProperty.unshift({ "@type": "PropertyValue", name: "Medidas", value: product.medidasDisplay });
  }

  return {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${url}#product`,
    name: product.nombre,
    url,
    category: product.categoriaNombre,
    ...(nonEmptyText(product.descripcion) ? { description: product.descripcion } : {}),
    ...(absoluteImage ? { image: absoluteImage } : {}),
    ...(additionalProperty.length > 0 ? { additionalProperty } : {}),
  };
}
