import { fitsBcrypt, validVersion } from "./policy";
import { verifyPassword } from "./password";
import { prisma } from "@/shared/lib/prisma";

/**
 * Ejecuta SOLO en runtime Node (no edge). Valida credenciales contra la BD:
 * el JWT no tiene autoridad; aquí se re-chequea activo en cada login.
 */
export async function verifyCredentials(
  credentials: Partial<Record<"email" | "password", unknown>>
) {
  const email =
    typeof credentials?.email === "string"
      ? credentials.email.toLowerCase().trim()
      : "";
  const password =
    typeof credentials?.password === "string" ? credentials.password : "";

  if (!email || !fitsBcrypt(password)) return null;

  const user = await prisma.usuario.findUnique({ where: { email } }).catch(() => {
    console.error("AUTH_IDENTITY_LOOKUP_FAILED");
    return null;
  });
  // Mismo coste para una cuenta inexistente. El resultado nunca concede acceso.
  const dummy = "$2b$12$" + ".".repeat(53);
  const valid = await verifyPassword(password, user?.passwordHash ?? dummy);
  if (!user || !valid || !user.activo || !validVersion(user.sessionVersion) ||
      (user.rol !== "ADMIN" && user.rol !== "VENDEDOR")) return null;

  // No adoptar una versión nueva tras verificar un hash anterior.
  const current = await prisma.usuario.findUnique({
    where: { id: user.id },
    select: { email: true, activo: true, rol: true, sessionVersion: true, passwordHash: true },
  }).catch(() => {
    console.error("AUTH_IDENTITY_RECHECK_FAILED");
    return null;
  });
  if (!current?.activo || current.email !== email || current.rol !== user.rol ||
      current.passwordHash !== user.passwordHash || current.sessionVersion !== user.sessionVersion) return null;

  return { id: user.id, email, name: user.nombre, rol: user.rol, sessionVersion: user.sessionVersion };
}
