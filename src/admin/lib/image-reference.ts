import { isApprovedRemoteImage } from "@/shared/lib/url-policy";

export const IMAGE_TARGETS = ["productos", "sedes", "contenido"] as const;
export type ImageTarget = typeof IMAGE_TARGETS[number];
export const generatedName = /^\d{13}-[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}\.webp$/;
export const staticImages = [
  "/images/logo_maderera_san_judas_tadeo.png",
  "/images/logo_maderera_san_judas_tadeo_white.png",
];

export function imageKind(value: string, target: ImageTarget) {
  if (!value) return "empty";
  if (value.length > 2048 || value.includes("\\") || Array.from(value).some(c => c.charCodeAt(0) <= 32)) return "invalid";
  if (value.startsWith("/uploads/")) {
    const parts = value.split("/");
    if (parts.length !== 4 || !generatedName.test(parts[3])) return "unknown";
    return parts[2] === target ? "upload" : "incompatible";
  }
  if (staticImages.includes(value)) return "static";
  if (/^\/(?:images\/)?[\w-][\w.-]*\.(png|jpe?g|webp)$/i.test(value)) return "historical";
  if (isApprovedRemoteImage(value)) return "external";
  return "invalid";
}

// Solo para renderizar datos existentes. No otorga permisos de escritura.
export function displayImage(value: string | null | undefined, target: ImageTarget) {
  return value && ["static","external","upload","historical"].includes(imageKind(value, target)) ? value : "";
}

export function isExternalImage(value: string | null | undefined) {
  return typeof value === "string" && isApprovedRemoteImage(value);
}
