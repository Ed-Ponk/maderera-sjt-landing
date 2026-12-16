import { validVersion } from "./policy";
import { redirect, unstable_rethrow } from "next/navigation";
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
  | { kind: "expired" }
  | { kind: "unavailable" };

/** Safe operational error; its message contains no infrastructure details. */
export class IdentityUnavailable extends Error {
  constructor() {
    super("El servicio de identidad no está disponible temporalmente.");
    this.name = "IdentityUnavailable";
  }
}

/** Persisted identity is authoritative; a JWT never grants access by itself. */
export async function getAuthState(): Promise<AuthState> {
  let session;
  try {
    session = await auth();
  } catch (error) {
    unstable_rethrow(error);
    reportApplicationFailure("framework.auth");
    return { kind: "unavailable" };
  }
  if (!session) return { kind: "anonymous" };
  const id = session.user?.id;
  const version = session.user?.sessionVersion;
  if (!validVersion(version)) return { kind: "expired" };
  if (typeof id !== "string" || !id.trim()) return { kind: "expired" };

  let row: unknown;
  try {
    // Read the stored enum as text so corrupt/legacy role values are treated
    // as an invalid identity, not as an infrastructure outage during Prisma decoding.
    const rows = await prisma.$queryRaw<unknown>`SELECT id, sessionVersion, nombre, email,
        CASE WHEN activo = 1 THEN 1 ELSE 0 END AS activo, CAST(rol AS TEXT) AS rol
      FROM usuarios WHERE id = ${id} LIMIT 1`;
    row = Array.isArray(rows) ? rows[0] : undefined;
  } catch {
    reportApplicationFailure("auth.lookup");
    return { kind: "unavailable" };
  }

  if (!row || typeof row !== "object" || Array.isArray(row)) return { kind: "expired" };
  const persisted = row as Record<string, unknown>;
  const persistedId = persisted.id;
  const persistedVersion = persisted.sessionVersion;
  const nombre = persisted.nombre;
  const email = persisted.email;
  const activo = persisted.activo;
  const rol = persisted.rol;
  if (typeof persistedId !== "string" || !validVersion(persistedVersion) ||
      typeof nombre !== "string" || typeof email !== "string" ||
      typeof activo !== "bigint" || typeof rol !== "string" ||
      persistedVersion !== version || persistedId !== id || activo !== BigInt(1) ||
      (rol !== "ADMIN" && rol !== "VENDEDOR")) {
    return { kind: "expired" };
  }

  return {
    kind: "authenticated",
    user: { sessionVersion: persistedVersion, id: persistedId, email, nombre, rol },
  };
}

export async function getCurrentUser(): Promise<CurrentUser | null> {
  const state = await getAuthState();
  if (state.kind === "unavailable") throw new IdentityUnavailable();
  return state.kind === "authenticated" ? state.user : null;
}

export async function requireRole(rol: Rol): Promise<CurrentUser> {
  const state = await getAuthState();
  if (state.kind === "unavailable") throw new IdentityUnavailable();
  if (state.kind !== "authenticated") throw new Error("No autenticado");
  if (state.user.rol !== rol) throw new Error("Acceso restringido");
  return state.user;
}

// Solo productos admite ambos roles. Una sección nueva requiere ADMIN por defecto.
export async function requirePanelAccess(scope: "ADMIN" | "productos" = "ADMIN") {
  const state = await getAuthState();
  if (state.kind === "unavailable") throw new IdentityUnavailable();
  if (state.kind === "anonymous") redirect("/admin/login");
  if (state.kind === "expired") redirect("/admin/login?expired=1");
  if (scope !== "productos" && state.user.rol !== "ADMIN") redirect("/admin/productos");
  return state.user;
}
