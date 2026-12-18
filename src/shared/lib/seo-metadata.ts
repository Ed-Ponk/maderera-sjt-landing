import type { Metadata } from "next";
import { toAbsoluteUrl } from "@/shared/lib/site-url";

export const BRAND_NAME = "Maderera San Judas Tadeo";
export const SHARE_IMAGE = "/images/maderera-san-judas-og.png";

type PageMetadataInput = {
  title: string;
  description: string;
  path: string;
  image?: string | null;
  index?: boolean;
};

/** Builds public page metadata only from the configured canonical origin. */
export function pageMetadata({ title, description, path, image, index = true }: PageMetadataInput): Metadata {
  const imageUrl = toAbsoluteUrl(image || SHARE_IMAGE);
  const url = toAbsoluteUrl(path);

  return {
    title,
    description,
    alternates: url ? { canonical: url } : undefined,
    robots: { index, follow: true },
    openGraph: {
      title,
      description,
      url,
      siteName: BRAND_NAME,
      locale: "es_PE",
      type: "website",
      images: imageUrl ? [{ url: imageUrl, alt: title }] : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: imageUrl ? [imageUrl] : undefined,
    },
  };
}
