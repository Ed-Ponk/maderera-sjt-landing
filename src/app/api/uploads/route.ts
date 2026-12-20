import { NextResponse } from "next/server";
import { getAuthState } from "@/admin/auth/current-user";
import { isAllowedRequestOrigin } from "@/admin/auth/origin-policy";
import { protection } from "@/admin/auth/rate-limit";
import { getUploadOrigin } from "@/shared/lib/site-url";
import {
  IMAGE_TARGETS,
  publishImage,
  type ImageTarget,
} from "@/admin/lib/images";

import { ImageError, readImage } from "@/admin/lib/image-input";
import { transformImage, withImageSlot } from "@/admin/lib/image-processing";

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
  const origin = getUploadOrigin();
  if (!origin || !isAllowedRequestOrigin(request.headers.get("origin"), origin)) {
    return NextResponse.json({ error: "Origen de solicitud no permitido" },
      { status: 403, headers: { "Cache-Control": "no-store" } });
  }
  const identity = await getAuthState();
  if (identity.kind === "unavailable") {
    return NextResponse.json({ error: "Servicio temporalmente no disponible" },
      { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  if (identity.kind !== "authenticated") {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }
  const user = identity.user;

  const url = new URL(request.url);
  const target = url.searchParams.get("target") as ImageTarget | null;
  if (url.searchParams.getAll("target").length !== 1 || !target || !IMAGE_TARGETS.includes(target)) {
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

  try {
    return await withImageSlot(async () => {
      const { buffer, mime } = await readImage(request);
      const webp = await transformImage(buffer, mime, target === "productos", request.signal);
      const url = await publishImage(webp, target, request.signal);
      return NextResponse.json({ url });
    });
  } catch (cause) {
    const error = cause instanceof ImageError ? cause : new ImageError("storage");
    limits.event(error.status >= 500 ? "image_failure" : "image_rejected", `image.${error.reason}`);
    return NextResponse.json({ error: error.message }, {
      status: error.status,
      headers: { "Cache-Control": "no-store", ...(error.status === 503 ? { "Retry-After": "3" } : {}) },
    });
  }
}
