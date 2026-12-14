import { openImage } from "@/admin/lib/images";
import { protection } from "@/admin/auth/rate-limit";

export const runtime = "nodejs";

export async function GET(request: Request, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params;
  const missing = () => new Response("Not Found", { status: 404, headers: { "Cache-Control": "no-store" } });
  if (path.length !== 2 || new URL(request.url).pathname !== "/uploads/" + path.join("/")) return missing();
  const report = () => protection().event("image_failure", "image.delivery");
  const image = await openImage(path[0], path[1]).catch(() => { report(); return null; });
  if (!image) return missing();
  const { file, size } = image;
  const stream = file.createReadStream({ start: 0, end: size - 1, autoClose: true, signal: request.signal });
  stream.on("error", () => { if (!request.signal.aborted) report(); });
  const iterator = stream[Symbol.asyncIterator]();
  return new Response(new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const chunk = await iterator.next();
        if (chunk.done) controller.close();
        else controller.enqueue(chunk.value);
      } catch {
        stream.destroy();
        controller.error(new Error("Lectura interrumpida"));
      }
    },
    async cancel() {
      stream.destroy();
      await file.close();
    },
  }), { headers: {
    "Content-Type": "image/webp",
    "Content-Length": String(size),
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "public, max-age=31536000, immutable",
  } });
}
