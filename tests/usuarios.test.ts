import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readdirSync } from "node:fs";
import { createHash, randomBytes } from "node:crypto";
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
    for (const password of ["", "  "]) assert.equal(updateUsuarioSchema.safeParse({ nombre: data.nombre, email: data.email, password }).success, false);
    const result = updateUsuarioSchema.parse({ nombre: data.nombre, email: data.email });
    assert.equal(result.password, undefined);
    assert.equal(result.rol, undefined);
    assert.equal(result.activo, undefined);
  });
});

describe("Server Actions y SQLite sintética", () => {
  let invalidations = 0;
  let sessionId: string | undefined;
  let prisma: typeof import("../src/shared/lib/prisma").prisma;
  let contacts: typeof import("../src/admin/contactos/actions");
  let branches: typeof import("../src/admin/sedes/actions");
  let products: typeof import("../src/admin/productos/actions");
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
      auth: async () => sessionId ? { user: { id: sessionId, sessionVersion: 1, rol: "ADMIN" } } : null,
    });
    substitute("next/cache", { revalidatePath: () => { invalidations++; } });
    ({ prisma } = await import("../src/shared/lib/prisma"));
    contacts = await import("../src/admin/contactos/actions");
    branches = await import("../src/admin/sedes/actions");
    products = await import("../src/admin/productos/actions");
    actions = await import("../src/admin/usuarios/actions");
    assert.equal(await prisma.usuario.count(), 0);
    await prisma.usuario.create({
      data: {
        id: "editor", nombre: "Editor", email: "editor@example.invalid",
        rol: "ADMIN", passwordHash: await hashPassword(password),
      },
    });
    for (const [id, rol, activo] of [["ventas", "VENDEDOR", true], ["baja", "ADMIN", false]] as const) {
      await prisma.usuario.create({ data: { id, rol, activo, nombre: id, email: id + "@example.invalid",
        passwordHash: await hashPassword(password) } });
    }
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
      const edit = { nombre: "Editado", email };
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

  const contact = { nombre: "Canal A", whatsapp: "+51 900 000 001", activo: true };
  const branch = {
    nombre: "Sede A", telefono: "Línea independiente", direccion: "Dirección de prueba",
    horario: "Horario prueba", activa: true, esProximamente: false, imagenes: ["/test.png"], contactoId: null,
  };
  const product = {
    nombre: "Test", descripcion: "Producto sintético", categoriaId: "cat", tipoProducto: "ACABADO" as const,
    imagenes: ["/one.png"], destacado: false, estadosPorSede: {},
  };

  it("rechaza administración comercial anónima, inactiva y de vendedor", async () => {
    for (sessionId of [undefined, "ventas", "baja"]) {
      for (const run of [
        () => branches.createSede(branch), () => branches.updateSede("a", branch),
        () => contacts.createContacto(contact), () => contacts.updateContacto("c", contact),
        () => contacts.deleteContacto("c"), () => branches.deleteSede("a"),
      ]) await assert.rejects(run, /NEXT_REDIRECT/);
      await assert.rejects(products.deleteProducto("p"), /No autenticado|Acceso restringido/);
    }
    assert.equal(await prisma.contacto.count(), 0);
    assert.equal(await prisma.sede.count(), 0);
  });

  it("incorpora tres sedes con dos contactos, protege, desactiva y reasigna independientemente", async () => {
    sessionId = "editor";
    assert.equal((await contacts.createContacto(contact)).ok, true);
    assert.equal((await contacts.createContacto({ ...contact, whatsapp: "900-000-001" })).ok, false);
    assert.equal((await contacts.createContacto({ ...contact, whatsapp: "no" })).ok, false);
    assert.equal((await contacts.createContacto({ ...contact, nombre: "Canal B", whatsapp: "900000002" })).ok, true);
    const [a,b] = await prisma.contacto.findMany({ orderBy: { nombre: "asc" } });
    assert.equal(a.whatsapp, "51900000001");
    assert.equal((await branches.createSede({ ...branch, contactoId: "missing" })).ok, false);
    for (const [nombre, contactoId] of [["Sede A", a.id], ["Sede B", b.id], ["Sede C", a.id]]) {
      assert.equal((await branches.createSede({ ...branch, nombre, contactoId })).ok, true);
    }
    const rows = () => prisma.sede.findMany({ orderBy: { nombre: "asc" }, include: { imagenes: true, contacto: true } });
    const [first] = await rows();
    assert.equal((await contacts.deleteContacto(a.id)).ok, false);
    assert.equal((await contacts.updateContacto(a.id, { ...contact, whatsapp: "900000003", activo: false })).ok, true);
    const changed = await rows();
    assert.deepEqual(changed.map(r => r.contacto?.activo), [false, true, false]);
    assert.deepEqual(changed.map(r => r.contacto?.whatsapp), ["51900000003", "51900000002", "51900000003"]);
    assert.equal((await contacts.updateContacto(a.id, contact)).ok, true);
    assert.equal((await branches.updateSede(first.id, { ...branch, contactoId: b.id })).ok, true);
    const result = await rows();
    assert.deepEqual(result.map(r => r.contactoId), [b.id, b.id, a.id]);
    assert.deepEqual(result[0].imagenes, first.imagenes);
    assert.equal(result[0].telefono, branch.telefono);
    assert.equal(result[0].horario, branch.horario);
    assert.equal((await branches.updateSede(first.id, { ...branch, activa: false, telefono: "", horario: null })).ok, true);
    assert.equal((await rows())[0].contactoId, null);
  });

  it("operación atómica de producto y rollback de edición y alta ante fallo de la segunda sede", async () => {
    sessionId = "editor";
    await prisma.categoria.create({ data: { id: "cat", nombre: "Prueba", slug: "prueba" } });
    for (const id of ["x", "y"]) await prisma.sede.create({
      data: { id, nombre: id, slug: id, telefono: "", direccion: "Pruebas" },
    });
    const input = { ...product, estadosPorSede: { x: "DISPONIBLE", y: "A_PEDIDO" } } as const;
    assert.equal((await products.createProducto({ ...product, categoriaId: "missing" })).ok, false);
    assert.equal((await products.createProducto({ ...product, estadosPorSede: { missing: "DISPONIBLE" } })).ok, false);
    sessionId = "ventas";
    assert.equal((await products.createProducto(input)).ok, true);
    const snapshot = () => prisma.producto.findFirstOrThrow({
      include: { imagenes: true, sedes: { orderBy: { sedeId: "asc" } } },
    });
    const created = await snapshot();
    assert.equal(created.sedes.length, 2);
    // A real read failure must reject, never be interpreted as missing inventory.
    const { inventorySelect } = await import("../src/shared/lib/directory");
    await assert.rejects(prisma.$transaction(async tx => {
      await tx.$executeRawUnsafe("ALTER TABLE producto_sedes RENAME TO fixture_unavailable");
      await tx.producto.findUniqueOrThrow({
        where: { id: created.id }, include: { sedes: inventorySelect },
      });
      throw new Error("Expected SQLite read failure");
    }), { code: "P2021" });
    assert.deepEqual(await snapshot(), created);
    assert.equal((await products.updateProducto(created.id, { ...input, nombre: "Nuevo",
      estadosPorSede: { x: "NO_DISPONIBLE", y: "SIN_REGISTRO" } })).ok, true);
    const before = await snapshot();
    assert.equal(before.nombre, "Nuevo");
    assert.deepEqual(before.sedes.map(s => s.estado), ["NO_DISPONIBLE"]);
    assert.equal((await products.updateProducto(created.id, { ...product, estadosPorSede: { missing: "A_PEDIDO" } })).ok, false);
    assert.deepEqual(await snapshot(), before);
    assert.equal(process.env.SJT_ENV, "test");
    await prisma.$executeRawUnsafe("CREATE TRIGGER reject_fixture BEFORE INSERT ON producto_sedes WHEN NEW.sedeId='y' BEGIN SELECT RAISE(ABORT,'fixture rollback'); END");
    try {
      await assert.rejects(products.createProducto(input), { code: "P2003" });
      await assert.rejects(products.updateProducto(created.id, { ...input, imagenes: ["/changed.png"] }), { code: "P2003" });
      assert.equal(await prisma.producto.count(), 1);
      assert.deepEqual(await snapshot(), before);
    } finally {
      await prisma.$executeRawUnsafe("DROP TRIGGER reject_fixture");
    }
    await assert.rejects(products.deleteProducto(created.id), /Acceso restringido/);
    sessionId = "editor";
    assert.equal((await products.deleteProducto(created.id)).ok, true);
    assert.equal(await prisma.productoSede.count(), 0);
  });

  async function snapshot() {
    const rows = await Promise.all([
      prisma.usuario.findMany(), prisma.contacto.findMany(), prisma.sede.findMany(),
      prisma.producto.findMany(), prisma.productoImagen.findMany(), prisma.sedeImagen.findMany(),
      prisma.productoSede.findMany(), prisma.redSocial.findMany(), prisma.siteContent.findMany(),
      prisma.categoria.findMany(),
    ]);
    const files = readdirSync(process.env.IMAGES_ROOT!, { recursive: true }).sort();
    return createHash("sha256").update(JSON.stringify({ rows, files, invalidations })).digest("hex");
  }

  it("rechaza acciones directas sin cambiar tablas, imágenes ni caché y conserva los permisos legítimos", async () => {
    const social = await import("../src/admin/redes/actions");
    const content = await import("../src/admin/content/actions");
    const red = { nombre: "Red", icono: "facebook", url: "https://example.invalid", orden: 1, activo: true };
    const key = "inicio_hero_imagen";
    sessionId = "editor";
    assert.equal((await social.createRedSocial(red)).ok, true);
    const network = await prisma.redSocial.findFirstOrThrow();
    assert.equal((await social.updateRedSocial(network.id, { ...red, orden: 2 })).ok, true);
    assert.equal((await content.updateSiteContent(key, "/hero.png")).ok, true);
    assert.equal((await products.createProducto(product)).ok, true);
    const { id } = await prisma.producto.findFirstOrThrow();
    assert.equal((await products.updateProducto(id, { ...product, destacado: true })).ok, true);
    const channel = await prisma.contacto.findFirstOrThrow();
    const forged = { ...product, rol: "ADMIN", activo: false, estadosPorSede: { x: "DISPONIBLE" } } as const;
    sessionId = "ventas";
    assert.equal((await products.updateProducto(id, forged)).ok, true);
    assert.equal((await prisma.usuario.findUniqueOrThrow({ where: { id: sessionId } })).rol, "VENDEDOR");
    const restricted = [
      () => actions.createUsuario({ ...data, rol: "ADMIN" }),
      () => actions.updateUsuario("ventas", { ...data, rol: "ADMIN" }),
      () => actions.setActivo("editor", false), () => actions.deleteUsuario("ventas"),
      () => contacts.createContacto(contact), () => contacts.updateContacto(channel.id, contact),
      () => contacts.deleteContacto(channel.id), () => branches.createSede(branch),
      () => branches.updateSede("x", branch), () => branches.deleteSede("x"),
      () => social.createRedSocial(red), () => social.updateRedSocial(network.id, red),
      () => social.deleteRedSocial(network.id), () => content.updateSiteContent(key, "/other.png"),
      () => products.deleteProducto(id),
    ];
    for (sessionId of ["ventas", "baja", undefined, "missing", " ", {} as string]) {
      const runs = sessionId === "ventas" ? restricted : [
        ...restricted, () => products.createProducto(product), () => products.updateProducto(id, product),
      ];
      const before = await snapshot();
      for (const run of runs) {
        await assert.rejects(run(), /NEXT_REDIRECT|Acceso restringido|No autenticado/);
        assert.equal(await snapshot(), before);
      }
    }
    sessionId = "ventas";
    const before = await snapshot();
    for (const url of ["/uploads/sedes/a.webp", "/uploads/contenido/b.webp", "/uploads/productos/missing.webp"]) {
      assert.equal((await products.updateProducto(id, { ...product, imagenes: [url] })).ok, false);
    }
    sessionId = "editor";
    for (const bad of ["missing", undefined as unknown as string, {} as string]) {
      assert.equal((await products.updateProducto(bad, product)).ok, false);
      assert.equal((await actions.deleteUsuario(bad)).ok, false);
      assert.equal((await branches.deleteSede(bad)).ok, false);
      assert.equal((await social.deleteRedSocial(bad)).ok, false);
      assert.equal((await contacts.updateContacto(bad, contact)).ok, false);
    }
    assert.equal((await actions.setActivo("ventas", {} as boolean)).ok, false);
    assert.equal(await snapshot(), before);
    assert.equal((await social.deleteRedSocial(network.id)).ok, true);
    assert.equal((await products.deleteProducto(id)).ok, true);
  });

  it("relee el rol, rechaza una baja y una eliminación sin cambiar la sesión", async () => {
    const { requirePanelAccess } = await import("../src/admin/auth/current-user");
    sessionId = "temporal";
    const where = { id: sessionId };
    await prisma.usuario.create({ data: { ...where, nombre: "Temporal", email: "tmp@example.invalid",
      rol: "ADMIN", passwordHash: await hashPassword(password) } });
    assert.equal((await requirePanelAccess()).rol, "ADMIN");
    await prisma.usuario.update({ where, data: { rol: "VENDEDOR" } });
    await assert.rejects(requirePanelAccess(), /NEXT_REDIRECT/);
    assert.equal((await requirePanelAccess("productos")).rol, "VENDEDOR");
    await prisma.usuario.update({ where, data: { activo: false } });
    for (const deleted of [false, true]) {
      if (deleted) await prisma.usuario.delete({ where });
      const before = await snapshot();
      await assert.rejects(products.createProducto(product), /NEXT_REDIRECT/);
      assert.equal(await snapshot(), before);
    }
  });

  it("deniega ante rol ausente, desconocido o error de consulta", async () => {
    sessionId = "editor";
    const before = await snapshot();
    for (const rol of ["", "OTRO"]) {
      await prisma.$executeRaw`UPDATE usuarios SET rol = ${rol} WHERE id = 'editor'`;
      try {
        await assert.rejects(products.createProducto(product), /NEXT_REDIRECT/);
        await assert.rejects(products.deleteProducto("missing"), /No autenticado/);
      } finally {
        await prisma.$executeRaw`UPDATE usuarios SET rol = 'ADMIN' WHERE id = 'editor'`;
      }
    }
    await prisma.$executeRaw`ALTER TABLE usuarios RENAME TO usuarios_temporales`;
    try {
      await assert.rejects(products.createProducto(product), /NEXT_REDIRECT/);
      await assert.rejects(products.deleteProducto("missing"), /No autenticado/);
    } finally {
      await prisma.$executeRaw`ALTER TABLE usuarios_temporales RENAME TO usuarios`;
    }
    assert.equal(await snapshot(), before);
  });

  it("protege las 16 páginas privadas y los 10 modales incluso sin layout ni middleware", async () => {
    const before = await snapshot();
    const props = { params: Promise.resolve({ id: "editor" }), searchParams: Promise.resolve({}) };
    let count = 0;
    for (const section of ["usuarios", "sedes", "redes", "contactos", "contenido", "productos"]) {
      const paths = [section];
      if (section !== "contenido") {
        for (const route of ["nuevo", "[id]"]) {
          paths.push(section + "/" + route, "@modal/(.)" + section + "/" + route);
        }
      }
      for (const path of paths) {
        const page = load("../src/app/admin/(panel)/" + path + "/page.tsx").default;
        for (sessionId of [undefined, "baja", "missing", "ventas"]) {
          if (sessionId === "ventas" && section === "productos") continue;
          const target = sessionId === "ventas" ? "/admin/productos" :
            sessionId ? "/admin/login?expired=1" : "/admin/login";
          await assert.rejects(page(props), (error: { digest?: string }) =>
            error.digest?.startsWith("NEXT_REDIRECT;") === true && error.digest.includes(";" + target + ";"));
        }
        count++;
      }
    }
    assert.equal(count, 26);
    assert.equal(await snapshot(), before);
  });
});
