import sharp from "sharp";
import { checkConnected, formatOf, geometry, ImageError, MAX_UPLOAD_BYTES, PIXELS, TRANSFORM_SECONDS } from "./image-input";

const slot = Symbol.for("sjt.admin.images.active.v1");
const registry = globalThis as typeof globalThis & { [slot]?: Set<symbol> };

export async function withImageSlot<T>(job: () => Promise<T>) {
  const active = registry[slot] ??= new Set();
  if (active.size >= 2) throw new ImageError("busy");
  const ticket = Symbol();
  active.add(ticket);
  try {
    return await job();
  } finally {
    active.delete(ticket);
  }
}

// Esperar siempre la finalización nativa. Un resultado tardío no se publica.
export async function withinDeadline<T>(job: () => Promise<T>, clock = () => performance.now()) {
  const until = clock() + TRANSFORM_SECONDS * 1000;
  try {
    const result = await job();
    if (clock() >= until) throw new ImageError("processing");
    return result;
  } catch (error) {
    if (clock() >= until || (error instanceof Error && /timeout/i.test(error.message))) {
      throw new ImageError("processing");
    }
    throw error;
  }
}

export async function transformImage(buffer: Buffer, mime: string, product: boolean, signal?: AbortSignal) {
  checkConnected(signal);
  const expected = formatOf(buffer, mime);
  const width = product ? 1000 : 1600;
  try {
    const image = sharp(buffer, { limitInputPixels: PIXELS, failOn: "warning", sequentialRead: true,
      animated: false, pages: 1, autoOrient: true });
    const meta = await image.metadata();
    if (meta.format !== expected || (meta.pages ?? 1) !== 1) throw new ImageError("invalid");
    geometry(meta.width, meta.height);
    const swap = (meta.orientation ?? 1) >= 5;
    const w = swap ? meta.height : meta.width;
    const h = swap ? meta.width : meta.height;
    geometry(w, h);
    checkConnected(signal);
    const { data, info } = await withinDeadline(() => image
      .resize({ width, height: 1600, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 80 }).timeout({ seconds: TRANSFORM_SECONDS })
      .toBuffer({ resolveWithObject: true }));
    checkConnected(signal);
    if (info.format !== "webp" || info.size !== data.length || !data.length || data.length > MAX_UPLOAD_BYTES) {
      throw new ImageError("invalid");
    }
    geometry(info.width, info.height, Math.min(w, width), Math.min(h, 1600), width * 1600);
    formatOf(data, "image/webp");
    return data;
  } catch (error) {
    if (error instanceof ImageError) throw error;
    throw new ImageError("invalid");
  }
}
