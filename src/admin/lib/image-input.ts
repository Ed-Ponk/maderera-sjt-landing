import { crc32 } from "node:zlib";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const MAX_BODY_BYTES = 6 * 1024 * 1024;
export const PIXELS = 24_000_000;
export const READ_MS = 30_000;
export const TRANSFORM_SECONDS = 10;

const errors = {
  request: [400, "Solicitud de imagen inválida."],
  disconnected: [400, "Carga interrumpida."],
  reading: [408, "Se agotó el tiempo de recepción."],
  size: [413, "Máximo de 5 MiB por imagen y 6 MiB por solicitud."],
  format: [415, "Se requiere una imagen JPEG, PNG o WebP con su tipo correcto."],
  invalid: [422, "Imagen dañada o incompatible. Usa una imagen estática válida."],
  geometry: [422, "La imagen supera las dimensiones permitidas."],
  processing: [503, "Se agotó el tiempo de procesamiento."],
  busy: [503, "Procesamiento ocupado. Espera unos segundos antes de reintentar."],
  storage: [500, "No se pudo guardar la imagen."],
} as const;

export class ImageError extends Error {
  constructor(readonly reason: keyof typeof errors) { super(errors[reason][1]); }
  get status() { return errors[this.reason][0]; }
}

export function checkConnected(signal?: AbortSignal) {
  if (signal?.aborted) throw new ImageError("disconnected");
}

export function multipartHeaders(headers: Headers) {
  const type = headers.get("content-type") ?? "";
  if (!/^multipart\/form-data(?:;|$)/i.test(type) ||
      (headers.get("content-encoding") ?? "identity").toLowerCase() !== "identity") throw new ImageError("format");
  const match = /^multipart\/form-data;\s*boundary=(?:"([\w'+.,/:=?()-]{1,70})"|([\w'+.-]{1,70}))\s*$/i.exec(type);
  if (!match) throw new ImageError("request");
  const length = headers.get("content-length");
  if (length !== null && !/^\d+$/.test(length)) throw new ImageError("request");
  const bytes = length === null ? null : Number(length);
  if (bytes !== null && bytes > MAX_BODY_BYTES) throw new ImageError("size");
  return { type, boundary: match[1] ?? match[2], bytes };
}

// No retener un objeto por fragmento ni invocar el parser sobre el stream original.
export async function readBody(request: Request, timeout = READ_MS) {
  const { bytes, boundary, type } = multipartHeaders(request.headers);
  checkConnected(request.signal);
  if (!request.body) throw new ImageError("request");
  const reader = request.body.getReader();
  const end = performance.now() + timeout;
  let expired = false;
  let cancellation: Promise<void> | undefined;
  const cancel = () => { cancellation ??= reader.cancel().catch(() => {}); };
  const timer = setTimeout(() => { expired = true; cancel(); }, timeout);
  request.signal.addEventListener("abort", cancel, { once: true });
  try {
    const data = Buffer.alloc(bytes ?? MAX_BODY_BYTES);
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      checkConnected(request.signal);
      if (expired || performance.now() >= end) throw new ImageError("reading");
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY_BYTES) throw new ImageError("size");
      if (size > data.length) throw new ImageError("request");
      data.set(value, size - value.byteLength);
    }
    if (bytes !== null && size !== bytes) throw new ImageError("request");
    return { body: data.subarray(0, size), boundary, type };
  } catch (error) {
    cancel();
    if (error instanceof ImageError) throw error;
    checkConnected(request.signal);
    throw new ImageError("request");
  } finally {
    clearTimeout(timer);
    request.signal.removeEventListener("abort", cancel);
    await cancellation;
    reader.releaseLock();
  }
}

export async function readImage(request: Request) {
  const { body, boundary, type } = await readBody(request);
  // Solo una parte, sin preámbulo ni epílogo. Limitar también las cabeceras
  // antes de crear el FormData para evitar materializar miles de campos.
  const first = "--" + boundary + "\r\n";
  const last = "\r\n--" + boundary;
  const at = body.indexOf(last);
  const headerEnd = body.indexOf("\r\n\r\n");
  if (body.subarray(0, first.length).toString() !== first || at < 0 ||
      headerEnd < first.length || headerEnd > 8192 || headerEnd >= at ||
      body.length - at > last.length + 4 ||
      ![last + "--", last + "--\r\n"].includes(body.subarray(at).toString())) throw new ImageError("request");
  const form = await new Response(new Uint8Array(body.buffer, body.byteOffset, body.length),
    { headers: { "Content-Type": type } }).formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File) || !form || Array.from(form.keys()).length !== 1) throw new ImageError("request");
  if (!file.size) throw new ImageError("invalid");
  if (file.size > MAX_UPLOAD_BYTES) throw new ImageError("size");
  checkConnected(request.signal);
  return { buffer: Buffer.from(await file.arrayBuffer()), mime: file.type };
}

export function geometry(width: number, height: number, maxWidth = 6000, maxHeight = 6000, pixels = PIXELS) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 ||
      width > maxWidth || height > maxHeight || width * height > pixels) throw new ImageError("geometry");
}

const png = Buffer.from("89504e470d0a1a0a", "hex");
const bad = (): never => { throw new ImageError("invalid"); };

// Inspección de contenedores previa al decoder. No depender de pages=1
// para distinguir animaciones. Avance por longitudes, nunca por texto libre.
export function formatOf(b: Buffer, mime: string) {
  if (b.length > MAX_UPLOAD_BYTES) throw new ImageError("size");
  if (mime === "image/png" && b.subarray(0, 8).equals(png)) {
    for (let p = 8; p + 12 <= b.length;) {
      const end = p + 8 + b.readUInt32BE(p);
      const tag = b.toString("latin1", p + 4, p + 8);
      if (end + 4 > b.length || ["acTL", "fcTL", "fdAT"].includes(tag) ||
          crc32(b.subarray(p + 4, end)) !== b.readUInt32BE(end)) bad();
      if (tag === "IEND" && end === p + 8 && end + 4 === b.length) return "png";
      p = end + 4;
    }
    return bad();
  }
  if (mime === "image/webp" && b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP") {
    if (b.readUInt32LE(4) + 8 !== b.length) bad();
    let frames = 0;
    for (let p = 12; p < b.length;) {
      if (p + 8 > b.length) bad();
      const tag = b.toString("latin1", p, p + 4);
      const length = b.readUInt32LE(p + 4);
      if (tag === "ANIM" || tag === "ANMF" || (tag === "VP8X" && (b[p + 8] & 2))) bad();
      if (tag === "VP8 " || tag === "VP8L") frames++;
      p += 8 + length + (length & 1);
      if (p > b.length) bad();
    }
    if (frames !== 1) bad();
    return "webp";
  }
  if (mime === "image/jpeg" && b[0] === 255 && b[1] === 216 && b[2] === 255) {
    if (b.at(-2) !== 255 || b.at(-1) !== 217) bad();
    // Rechazar MPF y flujos concatenados, saltando metadatos con miniaturas.
    for (let p = 2; p < b.length;) {
      p = b.indexOf(255, p);
      if (p < 0 || ++p >= b.length) bad();
      const tag = b[p++];
      if (tag === 217) return p === b.length ? "jpeg" : bad();
      if (tag === 216) bad();
      if (tag === 255) { p--; continue; }
      if (!tag || tag === 1 || (tag >= 208 && tag <= 215)) continue;
      if (p + 2 > b.length) bad();
      const length = b.readUInt16BE(p);
      if (length < 2 || p + length > b.length ||
          (tag === 226 && b.toString("latin1", p + 2, p + 6) === "MPF\0")) bad();
      p += length;
    }
    return bad();
  }
  throw new ImageError("format");
}
