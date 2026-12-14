import { NextResponse } from "next/server";
import { getCurrentUser } from "@/admin/auth/current-user";
import { protection } from "@/admin/auth/rate-limit";
import {
  IMAGE_TARGETS,
  MAX_UPLOAD_BYTES,
  processAndSaveImage,
  type ImageTarget,
} from "@/admin/lib/images";

export const runtime = "nodejs";

function limited(seconds: number) {
  return NextResponse.json(
    { error: `Demasiadas solicitudes de carga. Espera al menos ${seconds} segundos antes de reintentar.` },
    { status: 429, headers: { "Retry-After": String(seconds), "Cache-Control": "no-store" } }
  );
}

export async function POST(request: Request) {
  const limits = protection();
  const wait = limits.upload(request.headers);
  if (wait === null) return NextResponse.json({ error: "Servicio temporalmente no disponible" },
    { status: 503, headers: { "Cache-Control": "no-store" } });
  if (wait) return limited(wait);
  const user = await getCurrentUser().catch(() => null);
  if (!user) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }

  const url = new URL(request.url);
  const target = url.searchParams.get("target") as ImageTarget | null;
  if (!target || !IMAGE_TARGETS.includes(target)) {
    return NextResponse.json({ error: "Destino de imágenes inválido" }, { status: 400 });
  }

  if (user.rol !== "ADMIN" && target !== "productos") {
    return NextResponse.json(
      { error: "Los vendedores solo pueden subir imágenes de productos" },
      { status: 403 }
    );
  }

  const userWait = limits.uploadUser(user.id);
  if (userWait) return limited(userWait);

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Falta el archivo" }, { status: 400 });
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json({ error: "El archivo supera el máximo de 5 MB" }, { status: 413 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());

  try {
    const url = await processAndSaveImage(buffer, target);
    return NextResponse.json({ url });
  } catch {
    return NextResponse.json({ error: "No se pudo procesar la imagen" }, { status: 400 });
  }
}
