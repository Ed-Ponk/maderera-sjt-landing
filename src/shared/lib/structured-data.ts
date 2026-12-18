import { BRAND_NAME } from "@/shared/lib/seo-metadata";
import { publicDisplayImage } from "@/shared/lib/public-image";
import { toAbsoluteUrl } from "@/shared/lib/site-url";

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
