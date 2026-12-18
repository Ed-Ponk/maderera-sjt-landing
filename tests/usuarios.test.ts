import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readdirSync, readFileSync } from "node:fs";
import { createHash, randomBytes } from "node:crypto";
import { after, before, describe, it } from "node:test";
import { createUsuarioSchema, updateUsuarioSchema } from "../src/admin/usuarios/schema";
import { hashPassword, verifyPassword } from "../src/admin/auth/password";
import { productoFormSchema } from "../src/admin/productos/schema";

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
  const revalidationCalls: Array<{ path: string; type: string | undefined }> = [];
  let failRevalidation = false;
  let version: unknown = 1;
  let sessionId: string | undefined;
  let authFailure = false;
  let prisma: typeof import("../src/shared/lib/prisma").prisma;
  let contacts: typeof import("../src/admin/contactos/actions");
  let branches: typeof import("../src/admin/sedes/actions");
  let products: typeof import("../src/admin/productos/actions");
  let actions: typeof import("../src/admin/usuarios/actions");
  let socials: typeof import("../src/admin/redes/actions");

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

  let changedImage: string, hero: string, secondBranchImage: string, thirdBranchImage: string;
  before(async () => {
    assert.equal(process.env.SJT_ENV, "test");
    assert.equal(process.env.NODE_ENV, "test");
    // Las fronteras de Next se sustituyen antes de importar las acciones.
    // requireRole, la lectura de usuario activo, Prisma y bcrypt son reales.
    substitute("../src/admin/auth/auth", {
      auth: async () => { if (authFailure) throw new Error("synthetic auth outage"); return sessionId ? { user: { id: sessionId, sessionVersion: version, rol: "ADMIN" } } : null; },
    });
    substitute("next/cache", { revalidatePath: (path: string, type?: string) => {
      invalidations++;
      revalidationCalls.push({ path, type });
      if (failRevalidation) throw new Error("fixture cache failure");
    } });
    ({ prisma } = await import("../src/shared/lib/prisma"));
    const { publishImage } = await import("../src/admin/lib/images");
    const sharp = (await import("sharp")).default;
    const webp = await sharp({create:{width:3,height:4,channels:3,background:"red"}}).webp().toBuffer();
    branch.imagenes[0] = await publishImage(webp, "sedes");
    secondBranchImage = await publishImage(webp, "sedes");
    thirdBranchImage = await publishImage(webp, "sedes");
    product.imagenes[0] = await publishImage(webp, "productos");
    changedImage = await publishImage(webp, "productos");
    hero = await publishImage(webp, "contenido");
    contacts = await import("../src/admin/contactos/actions");
    branches = await import("../src/admin/sedes/actions");
    products = await import("../src/admin/productos/actions");
    actions = await import("../src/admin/usuarios/actions");
    socials = await import("../src/admin/redes/actions");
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

  const contact = { nombre: "Canal A", whatsapp: "+51 900 000 001", cargo: null, activo: true };
  const branch = {
    nombre: "Sede A", telefono: "Línea independiente", direccion: "Dirección de prueba",
    horario: "Horario prueba", activa: true, esProximamente: false, imagenes: ["/test.png"], contactoId: null,
  };
  const product = {
    nombre: "Test", descripcion: "Producto sintético", categoriaId: "cat", tipoProducto: "ACABADO" as const,
    tipoMadera: null, densidad: null, humedad: null, espesorMm: null, anchoMm: null, largoMm: null,
    medidasDisplay: null, imagenes: ["/one.png"], destacado: false, estadosPorSede: {},
  };

  it("errores de invalidación posteriores al commit no convierten la escritura en fallo", async () => {
    sessionId = "editor";
    await prisma.categoria.create({ data: { id: "group4-cat", nombre: "Grupo cuatro", slug: "grupo-cuatro" } });
    failRevalidation = true;
    try {
      assert.deepEqual(await products.createProducto({ ...product, categoriaId: "group4-cat", nombre: "Committed cache failure" }), { ok: true });
    } finally { failRevalidation = false; }
    assert.equal(await prisma.producto.count({ where: { nombre: "Committed cache failure" } }), 1);
    await prisma.producto.deleteMany({ where: { nombre: "Committed cache failure" } });
    await prisma.categoria.delete({ where: { id: "group4-cat" } });
  });

  it("eliminaciones de registros ya ausentes no devuelven éxito ni invalidan caché", async () => {
    sessionId = "editor";
    const before = invalidations;
    for (const result of [
      await products.deleteProducto("already-gone-product"),
      await branches.deleteSede("already-gone-branch"),
      await contacts.deleteContacto("already-gone-contact"),
      await socials.deleteRedSocial("already-gone-social"),
      await actions.deleteUsuario("already-gone-user"),
    ]) assert.equal(result.ok, false);
    assert.equal(invalidations, before);
  });

  it("dos eliminaciones concurrentes no producen dos éxitos para un mismo registro", async () => {
    sessionId = "editor";
    const category = await prisma.categoria.create({ data: { id: "delete-race-cat", nombre: "Carrera", slug: "delete-race" } });
    const row = await prisma.producto.create({ data: { nombre: "Delete race", slug: "delete-race-product", descripcion: "fixture",
      tipoProducto: "ACABADO", categoriaId: category.id, imagenUrl: "" } });
    const results = await Promise.all([products.deleteProducto(row.id), products.deleteProducto(row.id)]);
    assert.equal(results.filter(result => result.ok).length, 1);
    assert.equal(results.filter(result => !result.ok).length, 1);
    assert.equal(await prisma.producto.count({ where: { id: row.id } }), 0);
    await prisma.categoria.delete({ where: { id: category.id } });
  });

  it("sede, contacto, red social y usuario solo tienen un éxito ante eliminaciones concurrentes", async () => {
    sessionId = "editor";
    const cases = [
      {
        name: "sede",
        create: () => prisma.sede.create({ data: { nombre: "Carrera sede", slug: "carrera-sede", telefono: "", direccion: "fixture" } }),
        remove: (id: string) => branches.deleteSede(id),
        count: (id: string) => prisma.sede.count({ where: { id } }),
        invalidationsPerSuccess: 3,
        expectedRevalidations: [
          { path: "/sedes", type: undefined },
          { path: "/sitemap.xml", type: undefined },
          { path: "/", type: "layout" },
        ],
      },
      {
        name: "contacto",
        create: () => prisma.contacto.create({ data: { nombre: "Carrera contacto", whatsapp: "51900000871" } }),
        remove: (id: string) => contacts.deleteContacto(id),
        count: (id: string) => prisma.contacto.count({ where: { id } }),
        invalidationsPerSuccess: 2,
      },
      {
        name: "red social",
        create: () => prisma.redSocial.create({ data: { nombre: "Carrera red", url: "https://example.invalid", icono: "facebook", orden: 17 } }),
        remove: (id: string) => socials.deleteRedSocial(id),
        count: (id: string) => prisma.redSocial.count({ where: { id } }),
        invalidationsPerSuccess: 2,
      },
      {
        name: "usuario vendedor",
        create: () => prisma.usuario.create({ data: { nombre: "Carrera usuario", email: "race-delete@example.invalid",
          passwordHash: "synthetic-hash", rol: "VENDEDOR", activo: true } }),
        remove: (id: string) => actions.deleteUsuario(id),
        count: (id: string) => prisma.usuario.count({ where: { id } }),
        invalidationsPerSuccess: 1,
      },
    ];
    for (const scenario of cases) {
      const row = await scenario.create();
      const before = invalidations;
      const callsBefore = revalidationCalls.length;
      const results = await Promise.all([scenario.remove(row.id), scenario.remove(row.id)]);
      assert.equal(results.filter(result => result.ok).length, 1, scenario.name);
      assert.equal(results.filter(result => !result.ok).length, 1, scenario.name);
      const rejected = results.find(result => !result.ok)!;
      assert.match(rejected.message ?? "", /ya no existe|eliminado previamente|usuario no encontrado/i, scenario.name);
      assert.equal(await scenario.count(row.id), 0, scenario.name);
      assert.equal(invalidations - before, scenario.invalidationsPerSuccess, scenario.name);
      if (scenario.expectedRevalidations) {
        const sortCalls = (calls: Array<{ path: string; type: string | undefined }>) => calls
          .map(({ path, type }) => ({ path, type }))
          .sort((a, b) => `${a.path}\0${a.type ?? ""}`.localeCompare(`${b.path}\0${b.type ?? ""}`));
        assert.deepEqual(
          sortCalls(revalidationCalls.slice(callsBefore)),
          sortCalls(scenario.expectedRevalidations),
          scenario.name + " revalidation paths and types",
        );
      }
      assert.equal(await prisma.usuario.count({ where: { id: "editor", rol: "ADMIN", activo: true } }), 1);
    }
    console.log("CONCURRENT_DELETE_MODULES_OK");
  });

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

  it("preserva galerías y textos históricos sin permitir aumentarlos sobre el máximo", async () => {
    sessionId = "editor";
    await prisma.categoria.create({ data: { id: "cat", nombre: "Prueba", slug: "prueba" } });
    const legacyText = "D".repeat(101);
    const legacyProduct = await prisma.producto.create({ data: {
      nombre: "Legacy text", slug: "legacy-text", descripcion: "fixture", tipoProducto: "ACABADO",
      categoriaId: "cat", imagenUrl: product.imagenes[0], densidad: legacyText,
    } });
    const beforeInvalidation = invalidations;
    assert.deepEqual(await products.updateProducto(legacyProduct.id, { ...product, nombre: "Legacy preserved", densidad: legacyText }), { ok: true });
    assert.equal((await prisma.producto.findUniqueOrThrow({ where: { id: legacyProduct.id } })).densidad, legacyText);
    const unchanged = await prisma.producto.findUniqueOrThrow({ where: { id: legacyProduct.id } });
    assert.equal((await products.updateProducto(legacyProduct.id, { ...product, densidad: "E".repeat(101) })).ok, false);
    assert.deepEqual(await prisma.producto.findUniqueOrThrow({ where: { id: legacyProduct.id } }), unchanged);
    assert.equal(invalidations, beforeInvalidation + 1);

    const galleryProduct = await prisma.producto.create({ data: {
      nombre: "Legacy gallery", slug: "legacy-gallery", descripcion: "fixture", tipoProducto: "ACABADO",
      categoriaId: "cat", imagenUrl: product.imagenes[0],
      imagenes: { create: Array.from({ length: 51 }, (_, orden) => ({ url: product.imagenes[0], orden })) },
    } });
    const galleryRows = () => prisma.productoImagen.findMany({ where: { productoId: galleryProduct.id }, orderBy: { orden: "asc" } });
    const galleryBefore = await galleryRows();
    await prisma.$executeRawUnsafe(`CREATE TRIGGER forbid_product_gallery_delete BEFORE DELETE ON producto_imagenes WHEN OLD.productoId='${galleryProduct.id}' BEGIN SELECT RAISE(ABORT,'unexpected product gallery delete'); END`);
    await prisma.$executeRawUnsafe(`CREATE TRIGGER forbid_product_gallery_insert BEFORE INSERT ON producto_imagenes WHEN NEW.productoId='${galleryProduct.id}' BEGIN SELECT RAISE(ABORT,'unexpected product gallery insert'); END`);
    try {
      assert.equal((await products.updateProducto(galleryProduct.id, { ...product, nombre: "Gallery unchanged", imagenes: galleryBefore.map((row) => row.url) })).ok, true);
    } finally {
      await prisma.$executeRawUnsafe("DROP TRIGGER forbid_product_gallery_delete");
      await prisma.$executeRawUnsafe("DROP TRIGGER forbid_product_gallery_insert");
    }
    assert.deepEqual(await galleryRows(), galleryBefore);
    const filePath = process.env.IMAGES_ROOT + product.imagenes[0].slice(8);
    const imageBytes = readFileSync(filePath);
    assert.equal((await products.updateProducto(galleryProduct.id, { ...product, imagenes: galleryBefore.slice(0, 50).map((row) => row.url) })).ok, true);
    assert.equal((await galleryRows()).length, 50);
    assert.deepEqual(readFileSync(filePath), imageBytes);
    const invalidationsBeforeProductRejectedIncrease = invalidations;
    assert.equal((await products.updateProducto(galleryProduct.id, { ...product, imagenes: Array(51).fill(product.imagenes[0]) })).ok, false);
    assert.equal(invalidations, invalidationsBeforeProductRejectedIncrease);
    assert.equal((await galleryRows()).length, 50);

    const branchImages = Array.from({ length: 51 }, (_, orden) => ({ url: branch.imagenes[0], orden }));
    const legacyBranch = await prisma.sede.create({ data: {
      nombre: "Sede histórica", slug: "sede-historica", direccion: "Dirección", telefono: "", activa: true,
      imagenes: { create: branchImages },
    } });
    const branchRows = () => prisma.sedeImagen.findMany({ where: { sedeId: legacyBranch.id }, orderBy: { orden: "asc" } });
    const branchBefore = await branchRows();
    const branchImagePath = process.env.IMAGES_ROOT + branch.imagenes[0].slice(8);
    const branchImageBytes = readFileSync(branchImagePath);
    const beforeMissingGallery = await prisma.sede.findUniqueOrThrow({ where: { id: legacyBranch.id }, include: { imagenes: true } });
    const invalidationsBeforeMissingGallery = invalidations;
    assert.equal((await branches.updateSede(legacyBranch.id, { ...branch, imagenes: undefined })).ok, false);
    assert.equal((await branches.updateSede(legacyBranch.id, { ...branch, imagenes: null })).ok, false);
    assert.deepEqual(await prisma.sede.findUniqueOrThrow({ where: { id: legacyBranch.id }, include: { imagenes: true } }), beforeMissingGallery);
    assert.equal(invalidations, invalidationsBeforeMissingGallery);
    await prisma.$executeRawUnsafe(`CREATE TRIGGER forbid_branch_gallery_delete BEFORE DELETE ON sede_imagenes WHEN OLD.sedeId='${legacyBranch.id}' BEGIN SELECT RAISE(ABORT,'unexpected branch gallery delete'); END`);
    await prisma.$executeRawUnsafe(`CREATE TRIGGER forbid_branch_gallery_insert BEFORE INSERT ON sede_imagenes WHEN NEW.sedeId='${legacyBranch.id}' BEGIN SELECT RAISE(ABORT,'unexpected branch gallery insert'); END`);
    try {
      assert.equal((await branches.updateSede(legacyBranch.id, { ...branch, nombre: "Sede histórica", imagenes: branchBefore.map((row) => row.url) })).ok, true);
    } finally {
      await prisma.$executeRawUnsafe("DROP TRIGGER forbid_branch_gallery_delete");
      await prisma.$executeRawUnsafe("DROP TRIGGER forbid_branch_gallery_insert");
    }
    assert.deepEqual(await branchRows(), branchBefore);
    assert.equal((await branches.updateSede(legacyBranch.id, { ...branch, imagenes: branchBefore.slice(0, 50).map((row) => row.url) })).ok, true);
    assert.equal((await branchRows()).length, 50);
    assert.deepEqual(readFileSync(branchImagePath), branchImageBytes);
    const invalidationsBeforeBranchRejectedIncrease = invalidations;
    assert.equal((await branches.updateSede(legacyBranch.id, { ...branch, imagenes: Array(51).fill(branch.imagenes[0]) })).ok, false);
    assert.equal(invalidations, invalidationsBeforeBranchRejectedIncrease);
    assert.equal((await branchRows()).length, 50);

    const validReplacement = [...branchBefore.slice(0, 49).map((row) => row.url), secondBranchImage];
    assert.equal((await branches.updateSede(legacyBranch.id, { ...branch, imagenes: validReplacement })).ok, true);
    assert.deepEqual((await branchRows()).map((row) => row.url), validReplacement);
    const beforeInvalidBranchRef = await prisma.sede.findUniqueOrThrow({ where: { id: legacyBranch.id }, include: { imagenes: true } });
    const invalidationsBeforeInvalidBranchRef = invalidations;
    assert.equal((await branches.updateSede(legacyBranch.id, { ...branch, imagenes: [...validReplacement.slice(0, 49), "/uploads/sedes/not-published.webp"] })).ok, false);
    assert.deepEqual(await prisma.sede.findUniqueOrThrow({ where: { id: legacyBranch.id }, include: { imagenes: true } }), beforeInvalidBranchRef);
    assert.equal(invalidations, invalidationsBeforeInvalidBranchRef);

    const multiplicityBranch = await prisma.sede.create({ data: {
      nombre: "Sede multiplicidad", slug: "sede-multiplicidad", direccion: "Dirección", telefono: "",
      imagenes: { create: [
        { url: branch.imagenes[0], orden: 0 }, { url: branch.imagenes[0], orden: 1 },
        ...Array.from({ length: 49 }, (_, orden) => ({ url: secondBranchImage, orden: orden + 2 })),
      ] },
    } });
    const multiplicityBefore = await prisma.sede.findUniqueOrThrow({ where: { id: multiplicityBranch.id }, include: { imagenes: { orderBy: { orden: "asc" } } } });
    const invalidationsBeforeMultiplicity = invalidations;
    const increasedMultiplicity = [branch.imagenes[0], branch.imagenes[0], branch.imagenes[0], ...Array(47).fill(secondBranchImage)];
    assert.equal((await branches.updateSede(multiplicityBranch.id, { ...branch, imagenes: increasedMultiplicity })).ok, false);
    assert.deepEqual(await prisma.sede.findUniqueOrThrow({ where: { id: multiplicityBranch.id }, include: { imagenes: { orderBy: { orden: "asc" } } } }), multiplicityBefore);
    assert.equal(invalidations, invalidationsBeforeMultiplicity);

    const rollbackBranch = await prisma.sede.create({ data: {
      nombre: "Sede rollback", slug: "sede-rollback", direccion: "Dirección", telefono: "",
      imagenes: { create: [{ url: branch.imagenes[0], orden: 0 }] },
    } });
    const rollbackBefore = await prisma.sede.findUniqueOrThrow({ where: { id: rollbackBranch.id }, include: { imagenes: { orderBy: { orden: "asc" } } } });
    const thirdImagePath = process.env.IMAGES_ROOT + thirdBranchImage.slice(8);
    const thirdImageBytes = readFileSync(thirdImagePath);
    const invalidationsBeforeRollback = invalidations;
    await prisma.$executeRawUnsafe(`CREATE TRIGGER reject_branch_gallery_insert BEFORE INSERT ON sede_imagenes WHEN NEW.sedeId='${rollbackBranch.id}' AND NEW.url='${thirdBranchImage}' BEGIN SELECT RAISE(ABORT,'synthetic branch gallery failure'); END`);
    try {
      assert.equal((await branches.updateSede(rollbackBranch.id, { ...branch, imagenes: [thirdBranchImage] })).ok, false);
    } finally {
      await prisma.$executeRawUnsafe("DROP TRIGGER reject_branch_gallery_insert");
    }
    assert.deepEqual(await prisma.sede.findUniqueOrThrow({ where: { id: rollbackBranch.id }, include: { imagenes: { orderBy: { orden: "asc" } } } }), rollbackBefore);
    assert.equal(invalidations, invalidationsBeforeRollback);
    assert.deepEqual(readFileSync(thirdImagePath), thirdImageBytes);

    const oldName = "N".repeat(201), oldAddress = "A".repeat(501);
    const textBranch = await prisma.sede.create({ data: {
      nombre: oldName, slug: "sede-text-historica", direccion: oldAddress, telefono: "",
    } });
    assert.equal((await branches.updateSede(textBranch.id, { ...branch, nombre: oldName, direccion: oldAddress })).ok, true);
    const branchTextBefore = await prisma.sede.findUniqueOrThrow({ where: { id: textBranch.id } });
    assert.equal((await branches.updateSede(textBranch.id, { ...branch, nombre: oldName + "x", direccion: oldAddress })).ok, false);
    assert.deepEqual(await prisma.sede.findUniqueOrThrow({ where: { id: textBranch.id } }), branchTextBefore);

    const oldCargo = "Cargo".repeat(31);
    const textContact = await prisma.contacto.create({ data: { nombre: "Contacto legacy", whatsapp: "51900000991", cargo: oldCargo } });
    assert.equal((await contacts.updateContacto(textContact.id, { nombre: "Contacto legacy", whatsapp: "51900000991", cargo: oldCargo, activo: true })).ok, true);
    assert.equal((await prisma.contacto.findUniqueOrThrow({ where: { id: textContact.id } })).cargo, oldCargo);
    assert.equal((await contacts.updateContacto(textContact.id, { nombre: "Contacto legacy", whatsapp: "51900000991", cargo: oldCargo + "x", activo: true })).ok, false);

    const social = await import("../src/admin/redes/actions");
    const oldSocialName = "R".repeat(101);
    const oldSocial = await prisma.redSocial.create({ data: { nombre: oldSocialName, url: "https://example.invalid", icono: " legacy-icon ", orden: 0 } });
    assert.equal((await social.updateRedSocial(oldSocial.id, { nombre: oldSocialName, url: oldSocial.url, icono: oldSocial.icono, orden: 0, activo: true })).ok, true);
    assert.equal((await prisma.redSocial.findUniqueOrThrow({ where: { id: oldSocial.id } })).icono, " legacy-icon ");
    assert.equal((await social.updateRedSocial(oldSocial.id, { nombre: oldSocialName, url: oldSocial.url, icono: "another-unknown", orden: 0, activo: true })).ok, false);

    const unsafeHistorical = await prisma.redSocial.create({ data: {
      nombre: "Enlace histórico", url: "javascript:alert(1)", icono: "facebook", orden: 1,
    } });
    const preservedUnsafeUrl = await socials.updateRedSocial(unsafeHistorical.id, {
      nombre: "Nombre histórico editado", url: unsafeHistorical.url, icono: "facebook", orden: 1, activo: true,
    });
    assert.deepEqual(preservedUnsafeUrl, { ok: true });
    assert.equal((await prisma.redSocial.findUniqueOrThrow({ where: { id: unsafeHistorical.id } })).url, unsafeHistorical.url);
    const beforeRejectedSocialUpdate = await prisma.redSocial.findUniqueOrThrow({ where: { id: unsafeHistorical.id } });
    const invalidationsBeforeRejectedSocialUpdate = invalidations;
    assert.equal((await socials.updateRedSocial(unsafeHistorical.id, {
      nombre: "Nombre histórico editado", url: "data:text/html,x", icono: "facebook", orden: 1, activo: true,
    })).ok, false);
    assert.deepEqual(await prisma.redSocial.findUniqueOrThrow({ where: { id: unsafeHistorical.id } }), beforeRejectedSocialUpdate);
    assert.equal(invalidations, invalidationsBeforeRejectedSocialUpdate);
    assert.equal((await socials.updateRedSocial(unsafeHistorical.id, {
      nombre: "Nombre histórico editado", url: "https://example.invalid/new", icono: "facebook", orden: 1, activo: true,
    })).ok, true);
    const socialCountBeforeRejectedCreate = await prisma.redSocial.count();
    assert.equal((await socials.createRedSocial({
      nombre: "Copia", url: "javascript:alert(1)", icono: "facebook", activo: true, orden: 2,
    })).ok, false);
    assert.equal(await prisma.redSocial.count(), socialCountBeforeRejectedCreate);
    console.log("GROUP1_HISTORICAL_COMPATIBILITY_OK");
  });

  it("operación atómica de producto y rollback de edición y alta ante fallo de la segunda sede", async () => {
    sessionId = "editor";
    if (!await prisma.categoria.findUnique({ where: { id: "cat" } }))
      await prisma.categoria.create({ data: { id: "cat", nombre: "Prueba", slug: "prueba" } });
    for (const id of ["x", "y"]) await prisma.sede.create({
      data: { id, nombre: id, slug: id, telefono: "", direccion: "Pruebas" },
    });
    const input = { ...product, estadosPorSede: { x: "DISPONIBLE", y: "A_PEDIDO" } } as const;
    assert.deepEqual(productoFormSchema.parse(input).estadosPorSede, input.estadosPorSede);
    assert.equal((await products.createProducto({ ...product, categoriaId: "missing" })).ok, false);
    assert.equal((await products.createProducto({ ...product, estadosPorSede: { missing: "DISPONIBLE" } })).ok, false);
    sessionId = "ventas";
    assert.equal((await products.createProducto(input)).ok, true);
    const created = await prisma.producto.findFirstOrThrow({ where: { nombre: product.nombre }, orderBy: { createdAt: "desc" }, include: {
      imagenes: true, sedes: { orderBy: { sedeId: "asc" } },
    } });
    const snapshot = () => prisma.producto.findUniqueOrThrow({ where: { id: created.id }, include: {
      imagenes: true, sedes: { orderBy: { sedeId: "asc" } },
    } });
    const current = await snapshot();
    assert.equal(current.sedes.length, 2);
    const beforeRejectedEdit = current;
    const beforeRejectedInvalidations = invalidations;
    const { imagenes: omittedImages, ...withoutImages } = input;
    void omittedImages;
    assert.equal((await products.updateProducto(created.id, withoutImages)).ok, false);
    assert.equal((await products.updateProducto(created.id, { ...input, imagenes: null })).ok, false);
    assert.deepEqual(await snapshot(), beforeRejectedEdit);
    assert.equal(invalidations, beforeRejectedInvalidations);
    assert.equal((await products.updateProducto(created.id, { ...input, estadosPorSede: undefined })).ok, true);
    assert.deepEqual((await snapshot()).sedes, beforeRejectedEdit.sedes);
    assert.equal((await products.updateProducto(created.id, { ...input, estadosPorSede: {} })).ok, true);
    assert.deepEqual((await snapshot()).sedes, beforeRejectedEdit.sedes);
    assert.equal((await products.updateProducto(created.id, { ...input, estadosPorSede: { x: "SIN_REGISTRO" } })).ok, true);
    assert.deepEqual((await snapshot()).sedes.map((row) => row.sedeId), ["y"]);
    // A real read failure must reject, never be interpreted as missing inventory.
    const { inventorySelect } = await import("../src/shared/lib/directory");
    const beforeReadFailure = await snapshot();
    await assert.rejects(prisma.$transaction(async tx => {
      await tx.$executeRawUnsafe("ALTER TABLE producto_sedes RENAME TO fixture_unavailable");
      await tx.producto.findUniqueOrThrow({
        where: { id: created.id }, include: { sedes: inventorySelect },
      });
      throw new Error("Expected SQLite read failure");
    }), { code: "P2021" });
    assert.deepEqual(await snapshot(), beforeReadFailure);
    assert.equal((await products.updateProducto(created.id, { ...input, nombre: "Nuevo",
      estadosPorSede: { x: "NO_DISPONIBLE", y: "SIN_REGISTRO" } })).ok, true);
    const before = await snapshot();
    assert.equal(before.nombre, "Nuevo");
    assert.deepEqual(before.sedes.map(s => s.estado), ["NO_DISPONIBLE"]);
    assert.equal((await products.updateProducto(created.id, { ...product, estadosPorSede: { missing: "A_PEDIDO" } })).ok, false);
    assert.deepEqual(await snapshot(), before);
    assert.equal(process.env.SJT_ENV, "test");
    const contents = () => [changedImage, product.imagenes[0]].map(ref =>
      readFileSync(process.env.IMAGES_ROOT + ref.slice(8)));
    const bytes = contents();
    const productCountBeforeFailure = await prisma.producto.count();
    await prisma.$executeRawUnsafe("CREATE TRIGGER reject_fixture BEFORE INSERT ON producto_sedes WHEN NEW.sedeId='y' BEGIN SELECT RAISE(ABORT,'fixture rollback'); END");
    try {
      assert.deepEqual(await products.createProducto(input), { ok: false, message: "No se pudo guardar el producto. Inténtalo nuevamente." });
      assert.deepEqual(await products.updateProducto(created.id, { ...input, imagenes: [changedImage] }), { ok: false, message: "No se pudo guardar el producto. Inténtalo nuevamente." });
      assert.equal(await prisma.producto.count(), productCountBeforeFailure);
      assert.deepEqual(await snapshot(), before);
    } finally {
      await prisma.$executeRawUnsafe("DROP TRIGGER reject_fixture");
    }
    assert.deepEqual(contents(), bytes);
    console.log("IMAGE_ROLLBACK_PRESERVATION_OK");
    await assert.rejects(products.deleteProducto(created.id), /Acceso restringido/);
    sessionId = "editor";
    assert.equal((await products.deleteProducto(created.id)).ok, true);
    assert.equal(await prisma.productoSede.count(), 0);
  });

  it("mantiene históricos por posición, referencias compartidas e inventario sin escritura", async () => {
    sessionId = "editor";
    const { inventory } = await import("../scripts/image-inventory");
    const { imageKind, displayImage } = await import("../src/admin/lib/image-reference");
    const { execFileSync } = await import("node:child_process");
    const missing = changedImage.replace(/\d{13}/,"0000000000000");
    const remote = "https://images.unsplash.com/photo-100";
    assert.equal(imageKind(remote,"productos"), "external");
    for (const url of [hero, branch.imagenes[0], "javascript:1", "https://other.invalid/a", missing, "/test.png", remote]) {
      const before = await snapshot();
      assert.equal((await products.createProducto({...product,imagenes:[url]})).ok,false);
      assert.equal(await snapshot(), before);
    }
    assert.equal(displayImage(hero,"productos"),"");
    assert.equal(displayImage("data:image/png,a","productos"),"");
    const legacy = await prisma.producto.create({data:{nombre:"Legacy",slug:"legacy",descripcion:"Demo",
      tipoProducto:"ACABADO",categoriaId:"cat",imagenUrl:remote}});
    assert.equal((await products.updateProducto(legacy.id,{...product,nombre:"Histórico",imagenes:[remote]})).ok,true);
    assert.equal((await prisma.producto.findUniqueOrThrow({where:{id:legacy.id}})).imagenUrl,remote);
    assert.equal((await products.updateProducto(legacy.id,{...product,imagenes:[remote+"2"]})).ok,false);
    const dup = await prisma.producto.create({data:{nombre:"Dup",slug:"dup",descripcion:"Demo",tipoProducto:"ACABADO",categoriaId:"cat",imagenUrl:product.imagenes[0]}});
    await prisma.productoImagen.createMany({data:[{productoId:dup.id,url:product.imagenes[0],orden:0},{productoId:dup.id,url:product.imagenes[0],orden:1}]});
    const dupBefore = await snapshot();
    assert.equal((await products.updateProducto(dup.id,{...product,nombre:"Dup",imagenes:[product.imagenes[0],product.imagenes[0],product.imagenes[0]]})).ok,false);
    assert.equal(await snapshot(), dupBefore);
    const history = await prisma.producto.create({data:{nombre:"History",slug:"history",descripcion:"Demo",
      tipoProducto:"ACABADO",categoriaId:"cat",imagenUrl:product.imagenes[0]}});
    await prisma.productoImagen.createMany({data:[
      {productoId:history.id,url:product.imagenes[0],orden:0},
      {productoId:history.id,url:changedImage,orden:1},
    ]});
    const historyBefore = await snapshot();
    assert.equal((await products.updateProducto(history.id,{...product,nombre:"Comercial",descripcion:"Sin imágenes",imagenes:[product.imagenes[0],changedImage]})).ok,true);
    let row = await prisma.producto.findUniqueOrThrow({where:{id:history.id},include:{imagenes:{orderBy:{orden:"asc"}}}});
    assert.equal(row.imagenUrl,product.imagenes[0]);
    assert.deepEqual(row.imagenes.map(i=>i.url),[product.imagenes[0],changedImage]);
    assert.equal((await products.updateProducto(history.id,{...product,imagenes:[changedImage,product.imagenes[0]]})).ok,true);
    row = await prisma.producto.findUniqueOrThrow({where:{id:history.id},include:{imagenes:{orderBy:{orden:"asc"}}}});
    assert.deepEqual(row.imagenes.map(i=>i.url),[changedImage,product.imagenes[0]]);
    assert.equal((await products.updateProducto(history.id,{...product,imagenes:[product.imagenes[0]]})).ok,true);
    row = await prisma.producto.findUniqueOrThrow({where:{id:history.id},include:{imagenes:{orderBy:{orden:"asc"}}}});
    assert.deepEqual(row.imagenes.map(i=>i.url),[product.imagenes[0]]);
    assert.equal((await products.updateProducto(history.id,{...product,imagenes:[product.imagenes[0],changedImage]})).ok,true);
    row = await prisma.producto.findUniqueOrThrow({where:{id:history.id},include:{imagenes:{orderBy:{orden:"asc"}}}});
    assert.deepEqual(row.imagenes.map(i=>i.url),[product.imagenes[0],changedImage]);
    assert.equal((await products.updateProducto(history.id,{...product,imagenes:[product.imagenes[0],hero]})).ok,false);
    assert.equal((await products.updateProducto(history.id,{...product,imagenes:[product.imagenes[0],branch.imagenes[0]]})).ok,false);
    assert.equal((await products.updateProducto(history.id,{...product,imagenes:[product.imagenes[0],changedImage+"x"]})).ok,false);
    assert.equal((await products.updateProducto(history.id,{...product,imagenes:[product.imagenes[0],changedImage,changedImage]})).ok,false);
    const afterHistory = await snapshot();
    assert.notEqual(afterHistory,historyBefore);
    for (const p of await prisma.producto.findMany({where:{id:history.id},include:{imagenes:true}})) {
      assert.ok(p.imagenes.every(i=>i.url.startsWith("/uploads/productos/")));
    }
    console.log("IMAGE_HISTORICAL_TEN_CASES_OK");
    console.log("IMAGE_REFERENCE_POLICY_OK");
    for (const nombre of ["Shared A","Shared B"]) assert.ok((await products.createProducto({...product,nombre})).ok);
    await prisma.productoImagen.create({data:{productoId:legacy.id,url:missing,orden:0}});
    const before = await snapshot();
    const database = process.env.DATABASE_URL!.slice(5);
    const bytes = readFileSync(database);
    const counts = await inventory();
    assert.ok(counts.shared >= 1 && counts.valid >= 1 && counts.missing >= 1 && counts.unreferenced >= 1 && counts.external >= 1);
    const cli = execFileSync(process.execPath,["--import","tsx","scripts/image-inventory.ts"],{encoding:"utf8"});
    assert.deepEqual(JSON.parse(cli),counts);
    assert.deepEqual(readFileSync(database),bytes);
    assert.equal(await snapshot(),before);
    console.log("IMAGE_READONLY_INVENTORY_OK");
    const shared=await prisma.producto.findMany();
    for(const p of shared) {
      assert.ok((await products.deleteProducto(p.id)).ok);
      assert.ok(readFileSync(process.env.IMAGES_ROOT + product.imagenes[0].slice(8)).length);
    }
    console.log("IMAGE_SHARED_REFERENCE_OK");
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

  it("detiene cargas antes de leer el cuerpo y sin efectos sobre recursos o caché", async () => {
    const { POST } = await import("../src/app/api/uploads/route");
    sessionId = "editor";
    const before = await snapshot();
    let reads = 0;
    const request = () => {
      const req = new Request("http://localhost:3000/api/uploads?target=productos", {
        method: "POST", headers: { origin: "http://localhost:3000" }, body: new FormData(),
      });
      const get = req.body!.getReader.bind(req.body);
      Object.defineProperty(req.body, "getReader", {value: () => { reads++; return get(); }});
      return req;
    };
    for (let i = 0; i < 20; i++) assert.equal((await POST(request())).status, 400);
    assert.equal((await POST(request())).status, 429);
    assert.equal(reads, 20);
    sessionId = undefined;
    for (let i = 0; i < 39; i++) assert.equal((await POST(request())).status, 401);
    assert.equal((await POST(request())).status, 429);
    assert.equal(reads, 20);
    assert.equal(await snapshot(), before);
    sessionId = "editor";
  });

  it("rechaza acciones directas sin cambiar tablas, imágenes ni caché y conserva los permisos legítimos", async () => {
    const social = await import("../src/admin/redes/actions");
    const content = await import("../src/admin/content/actions");
    const red = { nombre: "Red", icono: "facebook", url: "https://example.invalid", orden: 1, activo: true };
    const key = "inicio_hero_imagen";
    sessionId = "editor";
    assert.equal((await social.createRedSocial(red)).ok, true);
    const network = await prisma.redSocial.findFirstOrThrow();
    assert.equal((await social.updateRedSocial(network.id, { ...red, orden: 2 })).ok, true);
    assert.equal((await content.updateSiteContent(key, hero)).ok, true);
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
    const { getAuthState } = await import("../src/admin/auth/current-user");
    const { verifyCredentials } = await import("../src/admin/auth/verify-credentials");
    const before = await snapshot();
    for (const rol of ["", "OTRO"]) {
      await prisma.$executeRaw`UPDATE usuarios SET rol = ${rol} WHERE id = 'editor'`;
      try {
        assert.equal((await getAuthState()).kind, "expired");
        await assert.rejects(products.createProducto(product), /NEXT_REDIRECT/);
        await assert.rejects(products.deleteProducto("missing"), /No autenticado/);
        assert.equal(await verifyCredentials({ email: "editor@example.invalid", password }), null);
      } finally {
        await prisma.$executeRaw`UPDATE usuarios SET rol = 'ADMIN' WHERE id = 'editor'`;
      }
    }
    const { IdentityUnavailable, requirePanelAccess } = await import("../src/admin/auth/current-user");
    await prisma.$executeRaw`ALTER TABLE usuarios RENAME TO usuarios_temporales`;
    try {
      assert.deepEqual(await getAuthState(), { kind: "unavailable" });
      await assert.rejects(requirePanelAccess(), (error) => error instanceof IdentityUnavailable && error.message === "El servicio de identidad no está disponible temporalmente.");
      await assert.rejects(products.createProducto(product), IdentityUnavailable);
      await assert.rejects(products.deleteProducto("missing"), IdentityUnavailable);
    } finally {
      await prisma.$executeRaw`ALTER TABLE usuarios_temporales RENAME TO usuarios`;
    }
    assert.equal((await getAuthState()).kind, "authenticated");
    assert.equal(await snapshot(), before);
  });

  it("valida tipos de la fila SQLite y distingue identidades expiradas de una sesión anónima", async () => {
    const { getAuthState } = await import("../src/admin/auth/current-user");
    sessionId = "editor";
    version = 1;

    const rows = await prisma.$queryRaw<Array<Record<string, unknown>>>`SELECT id, sessionVersion, nombre, email,
      CASE WHEN activo = 1 THEN 1 ELSE 0 END AS activo, CAST(rol AS TEXT) AS rol
      FROM usuarios WHERE id = ${sessionId} LIMIT 1`;
    assert.equal(Array.isArray(rows), true);
    assert.equal(typeof rows[0].id, "string");
    assert.equal(typeof rows[0].sessionVersion, "number");
    assert.equal(typeof rows[0].activo, "bigint");
    assert.equal(rows[0].activo, BigInt(1));
    assert.equal(typeof rows[0].rol, "string");
    assert.equal((await getAuthState()).kind, "authenticated");

    sessionId = "baja";
    assert.equal((await getAuthState()).kind, "expired");
    sessionId = "missing";
    assert.equal((await getAuthState()).kind, "expired");

    sessionId = "editor";
    version = 2;
    assert.equal((await getAuthState()).kind, "expired");
    version = 1;

    await prisma.$executeRaw`UPDATE usuarios SET sessionVersion = 'malformed' WHERE id = 'editor'`;
    try {
      assert.equal((await getAuthState()).kind, "expired");
    } finally {
      await prisma.$executeRaw`UPDATE usuarios SET sessionVersion = 1 WHERE id = 'editor'`;
    }

    sessionId = undefined;
    assert.deepEqual(await getAuthState(), { kind: "anonymous" });
  });

  it("distingue el fallo operativo de Auth.js y recupera identidad sin mutaciones", async () => {
    const { IdentityUnavailable, getAuthState, getCurrentUser, requirePanelAccess } = await import("../src/admin/auth/current-user");
    sessionId = "editor";
    const before = await snapshot();
    authFailure = true;
    try {
      assert.deepEqual(await getAuthState(), { kind: "unavailable" });
      await assert.rejects(getCurrentUser(), IdentityUnavailable);
      await assert.rejects(requirePanelAccess(), IdentityUnavailable);
      await assert.rejects(products.createProducto(product), IdentityUnavailable);
      await assert.rejects(products.deleteProducto("missing"), IdentityUnavailable);
      assert.equal(await snapshot(), before);
    } finally { authFailure = false; }
    assert.equal((await getAuthState()).kind, "authenticated");
    assert.ok(await getCurrentUser());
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

  it("cuenta puntos de código y bytes sin recortar ni normalizar", async () => {
    const bcrypt = load("bcryptjs") as typeof import("bcryptjs").default;
    const { verifyCredentials } = await import("../src/admin/auth/verify-credentials");
    const email = "bytes@example.invalid";
    const exact = "😀".repeat(18);
    for (const [value, valid] of [
      ["a".repeat(14), false], ["😀".repeat(15), true], ["a".repeat(15), true],
      [exact, true], [exact + "x", false], ["á".repeat(37), false], ["x".repeat(73), false],
      ["  !@#ñ😀   12345 ", true], ["a".repeat(16) + "\ud800", false],
    ] as const) {
      const input = { ...data, email, rol: "VENDEDOR" as const, password: value };
      assert.equal(createUsuarioSchema.safeParse(input).success, valid);
      assert.equal(updateUsuarioSchema.safeParse(input).success, valid);
    }
    sessionId = "editor";
    assert.equal((await actions.createUsuario({ ...data, email, rol: "VENDEDOR", password: exact })).ok, true);
    const initial = await prisma.usuario.findUniqueOrThrow({ where: { email } });
    assert.equal((await verifyCredentials({ email, password: exact }))?.sessionVersion, 1);
    const before = await snapshot();
    for (const value of ["", "x".repeat(14), exact + "x"]) {
      assert.equal((await actions.updateUsuario(initial.id, { ...data, email, password: value })).ok, false);
      assert.equal(await verifyCredentials({ email, password: value }), null);
    }
    assert.equal(await snapshot(), before);
    const spaced = "  ¡Clave 😀 " + randomBytes(10).toString("hex") + " ";
    const input = { ...data, email, password: spaced };
    assert.equal((await actions.updateUsuario(initial.id, input)).ok, true);
    const changed = await prisma.usuario.findUniqueOrThrow({ where: { email } });
    assert.equal(changed.sessionVersion, 2);
    assert.equal(bcrypt.getRounds(changed.passwordHash), 12);
    assert.ok(changed.passwordHash !== initial.passwordHash);
    assert.equal(await verifyCredentials({ email, password: exact }), null);
    assert.equal(await verifyCredentials({ email, password: spaced.trim() }), null);
    assert.equal((await verifyCredentials(input))?.sessionVersion, 2);
    assert.equal((await actions.updateUsuario(initial.id, { ...input, nombre: "Nuevo nombre" })).ok, true);
    const same = await prisma.usuario.findUniqueOrThrow({ where: { email } });
    assert.equal(same.sessionVersion, 2);
    assert.ok(same.passwordHash !== changed.passwordHash);
    assert.ok(await verifyPassword(spaced, same.passwordHash));
    assert.equal((await verifyCredentials(input))?.sessionVersion, 2);
    assert.equal((await actions.updateUsuario(initial.id, { nombre: "Solo nombre", email })).ok, true);
    const omitted = await prisma.usuario.findUniqueOrThrow({ where: { email } });
    assert.ok(omitted.passwordHash === same.passwordHash);
    assert.equal(omitted.sessionVersion, 2);
    const legacy = randomBytes(5).toString("hex");
    await prisma.usuario.update({ where: { email }, data: { passwordHash: await bcrypt.hash(legacy, 12) } });
    assert.ok(await verifyCredentials({ email, password: legacy }));
    assert.equal(await verifyCredentials({ email, password: " " + legacy }), null);
    assert.equal(await verifyCredentials({ email: "missing@example.invalid", password: legacy }), null);
    assert.equal((await actions.setActivo(initial.id, false)).ok, true);
    assert.equal(await verifyCredentials({ email, password: legacy }), null);
    assert.equal((await actions.deleteUsuario(initial.id)).ok, true);
  });

  it("rechaza JWT inválidos, expirados y actualizaciones de versión desde cliente", async () => {
    const { authConfig } = await import("../src/admin/auth/config");
    const { encode, decode } = await import("next-auth/jwt");
    const { requirePanelAccess } = await import("../src/admin/auth/current-user");
    const jwt = authConfig.callbacks!.jwt!;
    sessionId = "editor";
    const before = await snapshot();
    for (version of [undefined, null, "1", 0, -1, 1.1, 2147483648, NaN]) {
      assert.equal(await jwt({ token: { id: "editor", sessionVersion: version as number }, trigger: "update",
        session: { sessionVersion: 1 } } as Parameters<typeof jwt>[0]), null);
      await assert.rejects(requirePanelAccess(), /NEXT_REDIRECT/);
    }
    version = 1;
    const refreshed = await jwt({ token: { id: "editor", sessionVersion: 1 }, trigger: "update",
      session: { user: { sessionVersion: 2 }, sessionVersion: 2 } } as Parameters<typeof jwt>[0]);
    assert.equal(refreshed?.sessionVersion, 1);
    const opts = { secret: randomBytes(32).toString("hex"), salt: "synthetic" };
    const token = await encode({ ...opts, token: refreshed!, maxAge: authConfig.session!.maxAge });
    const decoded = await decode({ ...opts, token });
    assert.equal(decoded!.exp! - decoded!.iat!, 86400);
    const expired = await encode({ ...opts, token: refreshed!, maxAge: -60 });
    await assert.rejects(decode({ ...opts, token: expired }), { code: "ERR_JWT_EXPIRED" });
    assert.equal(await snapshot(), before);
  });

  it("revoca por correo, cambios combinados y reactivación sin desbordamiento", async () => {
    const { getCurrentUser } = await import("../src/admin/auth/current-user");
    sessionId = "editor";
    const id = "ventas";
    const where = { id };
    const read = () => prisma.usuario.findUniqueOrThrow({ where });
    const edit = { nombre: "Ventas", email: "otro@example.invalid" };
    assert.equal((await actions.updateUsuario(id, edit)).ok, true);
    assert.equal((await read()).sessionVersion, 2);
    sessionId = id;
    assert.equal(await getCurrentUser(), null);
    version = 2;
    assert.ok(await getCurrentUser());
    sessionId = "editor";
    version = 1;
    assert.equal((await actions.updateUsuario(id, { ...edit, email: "third@example.invalid", activo: false,
      rol: "ADMIN", password: randomBytes(20).toString("hex") })).ok, true);
    assert.equal((await read()).sessionVersion, 3);
    assert.equal((await actions.setActivo(id, true)).ok, true);
    assert.equal((await actions.setActivo(id, true)).ok, true);
    assert.equal((await read()).sessionVersion, 4);
    sessionId = id;
    version = 2;
    assert.equal(await getCurrentUser(), null);
    sessionId = "editor";
    version = 1;
    await prisma.usuario.update({ where, data: { sessionVersion: 2147483647 } });
    const before = await snapshot();
    assert.equal((await actions.setActivo(id, false)).ok, false);
    assert.equal(await snapshot(), before);
    await prisma.usuario.delete({ where });
  });

  it("coordina la comparación bcrypt con cambios concurrentes de correo y contraseña", async t => {
    const bcrypt = load("bcryptjs") as typeof import("bcryptjs").default;
    const { verifyCredentials } = await import("../src/admin/auth/verify-credentials");
    const { PrismaClient } = await import("@prisma/client");
    const other = new PrismaClient();
    const email = "login@example.invalid";
    sessionId = "editor";
    try {
      for (const change of ["email", "password"]) {
        const user = await other.usuario.create({ data: { nombre: "Login", email, rol: "VENDEDOR", passwordHash: await hashPassword(password) } });
        const gate = Promise.withResolvers<void>();
        const resume = Promise.withResolvers<void>();
        const compare = bcrypt.compare;
        const mock = t.mock.method(bcrypt, "compare", async (plain: string, hash: string) => {
          const result = await compare(plain, hash);
          gate.resolve();
          await resume.promise;
          return result;
        });
        const pending = verifyCredentials({ email, password });
        await Promise.race([gate.promise, pending.then(() => assert.fail("Falta barrera bcrypt"))]);
        mock.mock.restore();
        try {
          const input = { nombre: "Login", email, [change]: change === "email" ? "nuevo@example.invalid" : randomBytes(20).toString("hex") };
          assert.equal((await actions.updateUsuario(user.id, input)).ok, true);
        } finally { resume.resolve(); }
        assert.equal(await pending, null);
        assert.equal((await other.usuario.findUniqueOrThrow({ where: { id: user.id } })).sessionVersion, 2);
        await other.usuario.delete({ where: { id: user.id } });
      }
      const mock = t.mock.method(bcrypt, "compare", () => assert.fail("bcrypt no debe recibir más de 72 bytes"));
      assert.equal(await verifyCredentials({ email, password: "a".repeat(73) }), null);
      assert.equal(mock.mock.callCount(), 0);
      console.log("LOGIN_RACE_OK");
    } finally { await other.$disconnect(); }
  });

  it("serializa administradores con dos clientes, rollback, conflicto y revocación del actor", async () => {
    const { PrismaClient } = await import("@prisma/client");
    const { applyUserChange, writeUser, Denied } = await import("../src/admin/usuarios/write");
    type Mutation = import("../src/admin/usuarios/write").Mutation;
    const other = new PrismaClient({ datasourceUrl: process.env.DATABASE_URL + "?connection_limit=1&socket_timeout=1" });
    const actor = (id: string) => ({ id, sessionVersion: 1 });
    const active = () => prisma.usuario.count({ where: { activo: true, rol: "ADMIN" } });
    const hash = await hashPassword(password);
    const add = (id: string) => prisma.usuario.create({ data: {
      id, email: id + "@example.invalid", nombre: id, rol: "ADMIN", passwordHash: hash,
    } });
    const drop = (id: string, mode: string): Mutation => mode === "delete" ? { kind: "delete", id }
      : { kind: "edit", id, fields: mode === "role" ? { rol: "VENDEDOR" } : { activo: false } };
    const editor = actor("editor");
    sessionId = editor.id;
    assert.equal(await active(), 1);
    const before = await snapshot();
    assert.equal((await actions.deleteUsuario(editor.id)).ok, false);
    assert.equal((await actions.setActivo(editor.id, false)).ok, false);
    assert.equal((await actions.updateUsuario(editor.id, { ...data, rol: "VENDEDOR", activo: false })).ok, false);
    assert.equal(await snapshot(), before);
    try {
      await other.$connect();
      // Barrera común tras abrir ambas conexiones. Se exige exactamente un compromiso.
      for (const [a, b] of [["off", "off"], ["delete", "delete"], ["role", "role"], ["delete", "off"], ["role", "delete"]]) {
        await add("peer");
        assert.equal(await active(), 2);
        const start = Promise.withResolvers<void>();
        const tasks = ([prisma, other] as const).map(async (client, index) => {
          const id = index ? "peer" : "editor";
          await start.promise;
          return writeUser(client, actor(id), drop(id, index ? b : a));
        });
        start.resolve();
        const results = await Promise.allSettled(tasks);
        assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
        const rejected = results.find(r => r.status === "rejected");
        assert.ok(rejected?.reason instanceof Denied);
        assert.match(rejected.reason.message, /administrador activo/);
        assert.equal(await active(), 1);
        // Restaurar solo la identidad sintética para la siguiente pareja.
        if (await prisma.usuario.findUnique({ where: { id: "editor" } })) {
          await prisma.usuario.update({ where: { id: "editor" }, data: { rol: "ADMIN", activo: true, sessionVersion: 1 } });
        } else await add("editor");
        await prisma.usuario.deleteMany({ where: { id: "peer" } });
      }
      await add("peer");
      await add("third");
      const emailChange = (email: string): Mutation => ({ kind: "edit", id: "third", fields: { email } });
      await Promise.all([writeUser(prisma, editor, emailChange("first@example.invalid")),
        writeUser(other, editor, emailChange("second@example.invalid"))]);
      const third = () => prisma.usuario.findUniqueOrThrow({ where: { id: "third" } });
      assert.equal((await third()).sessionVersion, 3);
      assert.equal(await active(), 3);
      const state = await snapshot();
      await assert.rejects(prisma.$transaction(async tx => {
        await applyUserChange(tx, editor, drop("peer", "delete"));
        throw Error("rollback sintético");
      }), /rollback sintético/);
      assert.equal(await snapshot(), state);
      // Mantener el escritor hasta observar un conflicto real en el segundo cliente.
      await prisma.$transaction(async tx => {
        await tx.$executeRaw`UPDATE usuarios SET activo=activo WHERE 0`;
        await assert.rejects(writeUser(other, editor, drop("third", "delete")), (error: { code: string }) => {
          console.log("SQLITE_CONFLICT", error.code);
          return ["P1008", "P2028", "P2034"].includes(error.code);
        });
      }, { timeout: 15000 });
      assert.equal(await snapshot(), state);
      let concurrent: Promise<boolean> | undefined;
      await prisma.$transaction(async tx => {
        await applyUserChange(tx, editor, drop("peer", "off"));
        concurrent = writeUser(other, actor("peer"), drop("third", "delete"));
        await tx.usuario.count();
      });
      await assert.rejects(concurrent!, /Sesión no válida/);
      assert.equal((await third()).sessionVersion, 3);
      assert.equal(await active(), 2);
      const sameTarget = await Promise.allSettled([writeUser(prisma, editor, drop("third", "delete")),
        writeUser(other, editor, drop("third", "delete"))]);
      assert.equal(sameTarget.filter(r => r.status === "fulfilled").length, 1);
      assert.equal(await active(), 1);
      assert.equal(await prisma.usuario.count({ where: { id: "third" } }), 0);
      console.log("CONCURRENT_ADMIN_INVARIANT_OK");
    } finally { await other.$disconnect(); }
  });

  it("ensaya recuperación autorizada del único ADMIN sin sesión y conserva su identidad", async () => {
    const { verifyCredentials } = await import("../src/admin/auth/verify-credentials");
    const { getCurrentUser } = await import("../src/admin/auth/current-user");
    const bcrypt = load("bcryptjs") as typeof import("bcryptjs").default;
    const where = { id: "editor" };
    const active = { rol: "ADMIN" as const, activo: true };
    assert.equal(await prisma.usuario.count({ where: active }), 1);
    const legacy = randomBytes(40).toString("hex");
    const user = await prisma.usuario.update({ where, data: { passwordHash: await bcrypt.hash(legacy, 12) } });
    assert.equal(await verifyCredentials({ email: user.email, password: legacy }), null);
    sessionId = undefined;
    const replacement = randomBytes(20).toString("hex");
    const passwordHash = await hashPassword(replacement);
    // Simulación limitada a la fixture. No hay una vía de recuperación en la aplicación.
    await prisma.$transaction(async tx => {
      const changed = await tx.usuario.updateMany({
        where: { ...where, ...active, sessionVersion: user.sessionVersion },
        data: { passwordHash, sessionVersion: { increment: 1 } },
      });
      assert.equal(changed.count, 1);
      assert.equal(await tx.usuario.count({ where: active }), 1);
    });
    sessionId = user.id;
    version = user.sessionVersion;
    assert.equal(await getCurrentUser(), null);
    const identity = await verifyCredentials({ email: user.email, password: replacement });
    assert.equal(identity?.id, user.id);
    assert.equal(identity?.sessionVersion, user.sessionVersion + 1);
    version = identity!.sessionVersion;
    assert.equal((await getCurrentUser())?.rol, "ADMIN");
    console.log("SYNTHETIC_RECOVERY_OK");
  });
});
