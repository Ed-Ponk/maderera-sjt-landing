import { lstatSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import sharp from "sharp";
import { checkLocal, imagesRoot } from "../../shared/lib/storage";

export const IMAGES_ROOT = imagesRoot();

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

export const IMAGE_TARGETS = ["productos", "sedes", "contenido"] as const;
export type ImageTarget = (typeof IMAGE_TARGETS)[number];

export const SUPPORTED_FORMATS = ["jpeg", "png", "webp"] as const;

export function resolveWithinImages(...segments: string[]): string | null {
  if (segments.some(s => !/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/.test(s))) return null;
  const candidate = resolve(IMAGES_ROOT, ...segments);
  if (!candidate.startsWith(IMAGES_ROOT + "/")) return null;
  try {
    checkLocal(candidate, segments.length === 1 && IMAGE_TARGETS.some(t => t === segments[0]), true);
    return candidate;
  } catch {
    return null;
  }
}

export function mimeForPath(filePath: string): string {
  const lower = filePath.toLowerCase();
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  return "application/octet-stream";
}

export async function processAndSaveImage(
  buffer: Buffer,
  target: ImageTarget
): Promise<string> {
  if (buffer.length > MAX_UPLOAD_BYTES) {
    throw new Error("El archivo supera el máximo de 5 MB");
  }

  let image;
  try {
    image = sharp(buffer, { failOn: "error" });
  } catch {
    throw new Error("El archivo no es una imagen válida");
  }

  const metadata = await image.metadata();
  if (!metadata.format) {
    throw new Error("Solo se aceptan imágenes JPG, PNG o WebP");
  }
  if (!(SUPPORTED_FORMATS as readonly string[]).includes(metadata.format)) {
    throw new Error("Solo se aceptan imágenes JPG, PNG o WebP");
  }

  const maxWidth = target === "productos" ? 1000 : 1600;
  const outBuffer = await image
    .resize({ width: maxWidth, withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer();

  const dir = resolveWithinImages(target);
  if (!dir) throw new Error("Destino de imágenes inválido");
  await mkdir(dir, { recursive: true });

  const filename = `${Date.now()}-${randomUUID()}.webp`;
  checkLocal(dir, true);
  await writeFile(resolve(dir, filename), outBuffer, { flag: "wx" });

  return `/uploads/${target}/${filename}`;
}

// Las cargas pertenecen al módulo, no a una sede ni a un usuario.
export function acceptsImage(url: string, target: ImageTarget): boolean {
  if (/^\/(?:images\/)?[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\.(png|jpe?g|webp)$/i.test(url)) return true;
  const parts = url.split("/");
  if (parts.length !== 4 || !url.startsWith('/uploads/' + target + '/') || !url.endsWith(".webp")) return false;
  const path = resolveWithinImages(target, parts[3]);
  return !!path && lstatSync(path, { throwIfNoEntry: false })?.isFile() === true;
}
