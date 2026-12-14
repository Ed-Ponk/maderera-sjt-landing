import type { Prisma, PrismaClient, Rol } from "@prisma/client";
import { MAX_VERSION, validVersion } from "../auth/policy";

type Actor = { id: string; sessionVersion: number };
type Fields = { nombre: string; email: string; rol: Rol; activo: boolean; passwordHash: string };
export type Mutation =
  | { kind: "create"; fields: Fields }
  | { kind: "delete"; id: string }
  | { kind: "edit"; id: string; fields: Partial<Fields>; comparedHash?: string; samePassword?: boolean };

export class Denied extends Error {}

export async function applyUserChange(tx: Prisma.TransactionClient, actor: Actor, change: Mutation) {
  // Adquirir el escritor SQLite antes de la primera lectura, incluso con BEGIN diferido.
  await tx.$executeRaw`UPDATE "usuarios" SET "activo" = "activo" WHERE 0`;
  const current = await tx.usuario.findUnique({ where: { id: actor.id },
    select: { rol: true, activo: true, sessionVersion: true } });
  if (!current?.activo || current.rol !== "ADMIN" || !validVersion(actor.sessionVersion)
    || actor.sessionVersion !== current.sessionVersion) throw new Denied("Sesión no válida");

  if (change.kind === "create") {
    await tx.usuario.create({ data: change.fields, select: { id: true } });
    return false;
  }

  const where = { id: change.id };
  const user = await tx.usuario.findUnique({ where });
  if (!user) throw new Denied("Usuario no encontrado");
  const deleting = change.kind === "delete";
  const fields = deleting ? {} : change.fields;
  if (user.activo && user.rol === "ADMIN" && (deleting || fields.activo === false || fields.rol === "VENDEDOR")) {
    const other = await tx.usuario.findFirst({
      where: { id: { not: user.id }, rol: "ADMIN", activo: true }, select: { id: true },
    });
    if (!other) throw new Denied("Debe quedar al menos un administrador activo");
  }
  if (deleting) {
    await tx.usuario.delete({ where });
    return user.id === actor.id;
  }
  if (change.comparedHash !== undefined && user.passwordHash !== change.comparedHash) {
    throw new Denied("Las credenciales cambiaron. Actualiza el formulario.");
  }
  // Solo el servidor puede acreditar una nueva sal para la misma clave ya comparada.
  const rehash = change.samePassword === true && change.comparedHash === user.passwordHash;
  const sensitive = (fields.passwordHash !== undefined && !rehash) ||
    (fields.email !== undefined && fields.email !== user.email) ||
    (fields.activo !== undefined && fields.activo !== user.activo) ||
    (fields.rol !== undefined && fields.rol !== user.rol);
  if (!validVersion(user.sessionVersion) || (sensitive && user.sessionVersion === MAX_VERSION)) {
    throw new Denied("No se puede actualizar la versión de sesión");
  }
  await tx.usuario.update({ where, data: {
    ...fields, ...(sensitive ? { sessionVersion: { increment: 1 } } : {}),
  } });
  return sensitive && user.id === actor.id;
}

export function writeUser(db: PrismaClient, actor: Actor, change: Mutation) {
  return db.$transaction(tx => applyUserChange(tx, actor, change), {
    isolationLevel: "Serializable", maxWait: 5000, timeout: 8000,
  });
}
