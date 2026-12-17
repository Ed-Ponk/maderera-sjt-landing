import { displayImage, type ImageTarget } from "@/admin/lib/image-reference";

/** Exact stock-photo references used by old static fallbacks and synthetic seed data. */
const KNOWN_REFERENTIAL_IMAGES = new Set([
  "https://images.unsplash.com/photo-1472851294608-062f824d29cc?w=1600&q=80",
  "https://images.unsplash.com/photo-1472851294608-062f824d29cc?w=1200&q=80",
  "https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=1200&q=80",
  "https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=1000&q=80",
  "https://images.unsplash.com/photo-1530124566582-a618bc2615dc?w=900&q=80",
  "https://images.unsplash.com/photo-1546484475-7f7bd55792da?w=1200&q=80",
  "https://images.unsplash.com/photo-1504307651254-35680f356dfd?w=1200&q=80",
  "https://images.unsplash.com/photo-1504307651254-35680f356dfd?w=900&q=80",
  "https://images.unsplash.com/photo-1516826957135-700dedea698c?w=900&q=80",
  "https://images.unsplash.com/photo-1503387762-592deb58ef4e?w=900&q=80",
  "https://images.unsplash.com/photo-1546484475-7f7bd55792da?auto=format&fit=crop&w=800&q=80",
  "https://images.unsplash.com/photo-1513694203232-719a280e022f?auto=format&fit=crop&w=800&q=80",
  "https://images.unsplash.com/photo-1589939705384-5185137a7f0f?auto=format&fit=crop&w=800&q=80",
  "https://images.unsplash.com/photo-1538688525198-9b88f6f53126?auto=format&fit=crop&w=800&q=80",
  "https://images.unsplash.com/photo-1516455590571-18256e5bb9ff?auto=format&fit=crop&w=800&q=80",
]);

export function isKnownReferentialImage(value: string | null | undefined): boolean {
  return typeof value === "string" && KNOWN_REFERENTIAL_IMAGES.has(value);
}

/** Suppresses only exact, previously inventoried stock references at public presentation time. */
export function publicDisplayImage(
  value: string | null | undefined,
  target: ImageTarget,
): string {
  if (!value || isKnownReferentialImage(value)) return "";
  return displayImage(value, target);
}
