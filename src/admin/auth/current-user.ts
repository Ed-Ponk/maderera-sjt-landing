import { validVersion } from "./policy";
import { redirect } from "next/navigation";
import { auth } from "@/admin/auth/auth";
import { prisma } from "@/shared/lib/prisma";
import type { Rol } from "@prisma/client";
import { reportApplicationFailure } from "@/admin/lib/action-observability";

export interface CurrentUser {
  id: string;
  email: string;
  nombre: string;
  rol: Rol;
  sessionVersion: number;
}

export type AuthState =
  | { kind: "authenticated"; user: CurrentUser }
  | { kind: "anonymous" }
  | { kind: "expired" };

/**
 * Autoridad de cada request server-side. El JWT solo identifica;
 * el rol y el campo activo se releen de la BD en tiempo real, de modo
 * que desactivar un usuario revoca su sesión en el siguiente request.
 * "expired" = hay sesión pero el usuario ya no es válido/activo.
 */
export async function getAuthState(): Promise<AuthState> {
  const session = await auth();
  if (!session) return { kind: "anonymous" };
  const id = session.user?.id;
  const version = session.user?.sessionVersion;
  if (!validVersion(version)) return { kind: "expired" };
  if (typeof id !== "string" || !id.trim()) return { kind: "expired" };

  const user = await prisma.usuario.findUnique({
    where: { id },
    select: { sessionVersion: true, id: true, nombre: true, email: true, activo: true, rol: true },
  }).catch(() => {
    reportApplicationFailure("auth.lookup");
    return null;
  });
  if (!user || user.sessionVersion !== version || user.id !== id || user.activo !== true ||
      (user.rol !== "ADMIN" && user.rol !== "VENDEDOR")) {
    return { kind: "expired" };
  }

  return {
    kind: "authenticated",
    user: { sessionVersion: version, id: user.id, email: user.email, nombre: user.nombre, rol: user.rol },
  };
}

export async function getCurrentUser(): Promise<CurrentUser | null> {
  const state = await getAuthState();
  return state.kind === "authenticated" ? state.user : null;
}

export async function requireRole(rol: Rol): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) throw new Error("No autenticado");
  if (user.rol !== rol) throw new Error("Acceso restringido");
  return user;
}

// Solo productos admite ambos roles. Una sección nueva requiere ADMIN por defecto.
export async function requirePanelAccess(scope: "ADMIN" | "productos" = "ADMIN") {
  const state = await getAuthState();
  if (state.kind === "anonymous") redirect("/admin/login");
  if (state.kind === "expired") redirect("/admin/login?expired=1");
  if (scope !== "productos" && state.user.rol !== "ADMIN") redirect("/admin/productos");
  return state.user;
}
