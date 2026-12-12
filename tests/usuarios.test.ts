import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { randomBytes } from "node:crypto";
import { after, before, describe, it } from "node:test";
import { createUsuarioSchema, updateUsuarioSchema } from "../src/admin/usuarios/schema";
import { hashPassword, verifyPassword } from "../src/admin/auth/password";

const password = randomBytes(20).toString("hex");
const data = { nombre: "Prueba", email: "prueba@example.invalid", password, activo: true };

describe("Contratos Zod", () => {
  for (const rol of ["ADMIN", "VENDEDOR"] as const) {
    it("conserva " + rol + " al crear", () => {
      assert.equal(createUsuarioSchema.parse({ ...data, rol }).rol, rol);
    });
  }

  it("rechaza rol ausente en alta y roles inválidos en alta y edición", () => {
    assert.equal(createUsuarioSchema.safeParse(data).success, false);
    for (const rol of ["OTRO", "", null, 1]) {
      for (const schema of [createUsuarioSchema, updateUsuarioSchema]) {
        assert.equal(schema.safeParse({ ...data, rol }).success, false);
      }
    }
  });

  it("exige nombre, correo y contraseña válidos en el alta", () => {
    for (const key of ["nombre", "email", "password"]) {
      for (const value of [undefined, "", "x"]) {
        assert.equal(createUsuarioSchema.safeParse({ ...data, rol: "ADMIN", [key]: value }).success, false);
      }
    }
  });

  it("una edición sin contraseña, rol o estado no aplica valores predeterminados", () => {
    for (const value of [undefined, "", "  "]) {
      const result = updateUsuarioSchema.parse({ nombre: data.nombre, email: data.email, password: value });
      assert.equal(result.password, undefined);
      assert.equal(result.rol, undefined);
      assert.equal(result.activo, undefined);
    }
  });
});

describe("Server Actions y SQLite sintética", () => {
  let sessionId: string | undefined;
  let prisma: typeof import("../src/shared/lib/prisma").prisma;
  let actions: typeof import("../src/admin/usuarios/actions");

  const load = createRequire(import.meta.url);
  const restore: Array<() => void> = [];

  function substitute(id: string, exports: object) {
    const path = load.resolve(id);
    load(path);
    const entry = load.cache[path];
    assert.ok(entry);
    const original: unknown = entry.exports;
    entry.exports = exports;
    restore.push(() => { entry.exports = original; });
  }

  before(async () => {
    assert.equal(process.env.SJT_ENV, "test");
    assert.equal(process.env.NODE_ENV, "test");
    // Las fronteras de Next se sustituyen antes de importar las acciones.
    // requireRole, la lectura de usuario activo, Prisma y bcrypt son reales.
    substitute("../src/admin/auth/auth", {
      auth: async () => sessionId ? { user: { id: sessionId } } : null,
    });
    substitute("next/cache", { revalidatePath: () => {} });
    ({ prisma } = await import("../src/shared/lib/prisma"));
    actions = await import("../src/admin/usuarios/actions");
    assert.equal(await prisma.usuario.count(), 0);
    await prisma.usuario.create({
      data: {
        id: "editor", nombre: "Editor", email: "editor@example.invalid",
        rol: "ADMIN", passwordHash: await hashPassword(password),
      },
    });
  });

  after(async () => {
    await prisma?.$disconnect();
    for (const reset of restore) reset();
  });

  for (const rol of ["ADMIN", "VENDEDOR"] as const) {
    it("persiste " + rol + " y edita sin cambiar contraseña ni rol implícitamente", async () => {
      sessionId = "editor";
      const email = rol.toLowerCase() + "@example.invalid";
      assert.deepEqual(await actions.createUsuario({ ...data, rol, email }), { ok: true });
      const created = await prisma.usuario.findUniqueOrThrow({ where: { email } });
      assert.equal(created.rol, rol);
      assert.notEqual(created.passwordHash, password);
      assert.ok(await verifyPassword(password, created.passwordHash));
      const edit = { nombre: "Editado", email, password: "" };
      assert.deepEqual(await actions.updateUsuario(created.id, edit), { ok: true });
      const updated = await prisma.usuario.findUniqueOrThrow({ where: { email } });
      assert.equal(updated.nombre, edit.nombre);
      assert.equal(updated.passwordHash, created.passwordHash);
      assert.equal(updated.rol, rol);
      const replacement = randomBytes(20).toString("hex");
      const target = rol === "ADMIN" ? "VENDEDOR" : "ADMIN";
      assert.deepEqual(await actions.updateUsuario(created.id, {
        ...edit, rol: target, password: replacement, activo: false,
      }), { ok: true });
      assert.deepEqual(await actions.updateUsuario(created.id, { nombre: "Otro", email }), { ok: true });
      const changed = await prisma.usuario.findUniqueOrThrow({ where: { email } });
      assert.equal(changed.rol, target);
      assert.equal(changed.activo, false);
      assert.ok(await verifyPassword(replacement, changed.passwordHash));
      assert.ok(!(await verifyPassword(password, changed.passwordHash)));
    });
  }

  it("rechaza entradas inválidas en servidor antes de persistir", async () => {
    sessionId = "editor";
    const count = await prisma.usuario.count();
    const input = { ...data, rol: "ADMIN" as const, email: "incorrecto" };
    assert.equal((await actions.createUsuario(input)).ok, false);
    assert.equal((await actions.updateUsuario("editor", input)).ok, false);
    assert.equal(await prisma.usuario.count(), count);
    assert.equal((await prisma.usuario.findUniqueOrThrow({ where: { id: "editor" } })).rol, "ADMIN");
  });

  it("conserva al último administrador activo ante desactivación o degradación", async () => {
    sessionId = "editor";
    const input = { nombre: "Editor", email: "editor@example.invalid" };
    for (const change of [{ rol: "VENDEDOR" }, { activo: false }] as const) {
      const result = await actions.updateUsuario("editor", { ...input, ...change });
      assert.equal(result.ok, false);
    }
    const user = await prisma.usuario.findUniqueOrThrow({ where: { id: "editor" } });
    assert.equal(user.rol, "ADMIN");
    assert.equal(user.activo, true);
  });

  it("la sesión anónima, un vendedor y un administrador inactivo no pueden crear ni editar", async () => {
    for (const [id, rol, activo] of [
      ["seller", "VENDEDOR", true], ["inactive", "ADMIN", false],
    ] as const) {
      await prisma.usuario.create({
        data: { id, rol, activo, nombre: id, email: id + "@example.invalid", passwordHash: await hashPassword(password) },
      });
    }
    const count = await prisma.usuario.count();
    for (sessionId of [undefined, "seller", "inactive"]) {
      await assert.rejects(actions.createUsuario({ ...data, rol: "ADMIN" }), /NEXT_REDIRECT/);
      await assert.rejects(actions.updateUsuario("seller", { ...data, rol: "ADMIN" }), /NEXT_REDIRECT/);
    }
    assert.equal(await prisma.usuario.count(), count);
    assert.equal((await prisma.usuario.findUniqueOrThrow({ where: { id: "seller" } })).rol, "VENDEDOR");
  });
});
