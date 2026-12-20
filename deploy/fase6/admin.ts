import { readFileSync } from "node:fs";
import { prisma } from "../../src/shared/lib/prisma";
import { hashPassword } from "../../src/admin/auth/password";
import { createUsuarioSchema } from "../../src/admin/usuarios/schema";

async function bootstrap() {
  const [email, password, confirm, end, ...extra] = readFileSync(0, "utf8").split("\n");
  if (end !== "" || extra.length || password !== confirm) throw Error();
  const input = createUsuarioSchema.parse({
    nombre: "Administrador", email, password, rol: "ADMIN", activo: true,
  });
  const passwordHash = await hashPassword(input.password);
  await prisma.$transaction(async tx => {
    await tx.$executeRaw`UPDATE usuarios SET activo=activo WHERE 0`;
    if (await tx.usuario.count()) throw Error();
    await tx.usuario.create({ data: {
      email: input.email.toLowerCase(), nombre: input.nombre, rol: input.rol, passwordHash,
    } });
    if (await tx.usuario.count({where:{activo:true,rol:"ADMIN",sessionVersion:1}}) !== 1) throw Error();
  });
  console.log("ADMIN inicial creado.");
}
bootstrap().catch(() => {
  console.error("Alta rechazada. Verifique entrada, estado de usuarios e integridad.");
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
