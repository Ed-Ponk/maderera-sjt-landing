import { constants, lstatSync, type Stats } from "node:fs";
import { randomUUID } from "node:crypto";
import { link, mkdir, open, unlink } from "node:fs/promises";
import { resolve } from "node:path";
import { checkLocal, imagesRoot, storagePaths } from "../../shared/lib/storage";
import { checkConnected, formatOf, ImageError, MAX_UPLOAD_BYTES } from "./image-input";
import { generatedName, IMAGE_TARGETS, imageKind, type ImageTarget } from "./image-reference";

export { IMAGE_TARGETS, type ImageTarget };
export const IMAGES_ROOT = imagesRoot();
export const staging = IMAGES_ROOT + ".pending";

export function resolveWithinImages(...segments: string[]): string | null {
  if (segments.length < 1 || segments.length > 2 || !IMAGE_TARGETS.some(t => t === segments[0]) ||
      (segments.length === 2 && !generatedName.test(segments[1]))) return null;
  const path = resolve(IMAGES_ROOT, ...segments);
  try {
    checkLocal(path, segments.length === 1, true);
    return path;
  } catch {
    return null;
  }
}

export function checkStaging() {
  const { database, backups, images } = storagePaths();
  if (images !== IMAGES_ROOT || [database, backups, resolve("public")].some(p =>
    p && (p === staging || p.startsWith(staging + "/") || staging.startsWith(p + "/")))) throw new ImageError("storage");
  checkLocal(staging, true, true);
}

async function ensureDirectory(dir: string) {
  checkLocal(dir, true, true);
  await mkdir(dir, { recursive: true, mode: 0o700 });
  checkLocal(dir, true);
  const stat = lstatSync(dir);
  if (stat.uid !== process.getuid?.() || (stat.mode & 0o777) !== 0o700) throw new ImageError("storage");
}

function regular(stat: Stats) {
  return stat.isFile() && stat.nlink === 1 && stat.uid === process.getuid?.() &&
    (stat.mode & 0o777) === 0o600 && stat.size >= 20 && stat.size <= MAX_UPLOAD_BYTES;
}

async function syncDirectory(dir: string) {
  const fd = await open(dir, constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW);
  try { await fd.sync(); } finally { await fd.close(); }
}

export async function publishImage(data: Buffer, target: ImageTarget, signal?: AbortSignal) {
  checkConnected(signal);
  formatOf(data, "image/webp");
  const dir = resolveWithinImages(target);
  if (!dir) throw new ImageError("storage");
  checkStaging();
  await ensureDirectory(dir);
  await ensureDirectory(staging);
  if (lstatSync(dir).dev !== lstatSync(staging).dev) throw new ImageError("storage");
  const name = Date.now() + "-" + randomUUID() + ".webp";
  const path = resolve(dir, name);
  const temp = resolve(staging, randomUUID() + ".part");
  const file = await open(temp, "wx", 0o600);
  let original: Stats | undefined;
  try {
    try {
      original = await file.stat();
      await file.writeFile(data, { signal });
      await file.sync();
      const info = await file.stat();
      if (!regular(info) || info.size !== data.length) throw new ImageError("storage");
    } finally { await file.close(); }
    checkLocal(temp, false);
    checkLocal(dir, true);
    if (lstatSync(temp).ino !== original.ino) throw new ImageError("storage");
    checkConnected(signal);
    await link(temp, path); // Exclusivo incluso ante colisión concurrente.
    await syncDirectory(dir);
  } finally {
    const current = lstatSync(temp, { throwIfNoEntry: false });
    if (original && current?.isFile() && current.dev === original.dev && current.ino === original.ino) {
      await unlink(temp);
      await syncDirectory(staging);
    }
  }
  checkLocal(path, false);
  const result = lstatSync(path);
  if (!regular(result) || result.ino !== original.ino || result.dev !== original.dev) throw new ImageError("storage");
  return "/uploads/" + target + "/" + name;
}

export async function openImage(target: string, name: string) {
  const path = resolveWithinImages(target, name);
  if (!path) return null;
  const entry = lstatSync(path, { throwIfNoEntry: false });
  if (!entry || !regular(entry)) return null;
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = await file.stat();
    const header = Buffer.alloc(20);
    if (!regular(stat) || entry.dev !== stat.dev || entry.ino !== stat.ino ||
        (await file.read(header, 0, 20, 0)).bytesRead !== 20 ||
        header.toString("latin1", 0, 4) !== "RIFF" || header.readUInt32LE(4) !== stat.size - 8 ||
        header.toString("latin1", 8, 12) !== "WEBP" ||
        !["VP8 ", "VP8L", "VP8X"].includes(header.toString("latin1", 12, 16)) ||
        header.readUInt32LE(16) > stat.size - 20) {
      await file.close();
      return null;
    }
    return { file, size: stat.size };
  } catch (error) {
    await file.close();
    throw error;
  }
}

export async function acceptsImage(value: string, target: ImageTarget) {
  if (imageKind(value, target) !== "upload") return false;
  const opened = await openImage(target, value.split("/")[3]).catch(() => null);
  if (!opened) return false;
  await opened.file.close();
  return true;
}
