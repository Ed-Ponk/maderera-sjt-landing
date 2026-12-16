import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { productoFormSchema, productoUpdateSchema } from "../src/admin/productos/schema";
import { sedeFormSchema, sedeUpdateSchema } from "../src/admin/sedes/schema";
import { contactoFormSchema, contactoUpdateSchema } from "../src/admin/contactos/schema";
import { ICONOS_REDES, redSocialFormSchema, redSocialUpdateSchema } from "../src/admin/redes/schema";
import { resolveTextUpdate } from "../src/admin/lib/legacy-text";
import { dimensions, resolveBranch, type Branch } from "../src/shared/lib/commercial";
import { singleSearchValue, validWoodFilter } from "../src/shared/lib/catalog-filters";

const product = {
  nombre: "Producto válido", descripcion: "Descripción", tipoProducto: "MADERA_TABLON", categoriaId: "cat",
  tipoMadera: "Pino", densidad: null, humedad: null, espesorMm: null, anchoMm: null, largoMm: null,
  medidasDisplay: null, destacado: false, imagenes: [],
};
const sede = {
  nombre: "Sede válida", direccion: "Dirección", telefono: "", contactoId: null, horario: null,
  activa: true, esProximamente: false, imagenes: [],
};
const contact = { nombre: "Contacto", whatsapp: "900000001", cargo: null, activo: true };
const social = { nombre: "Red válida", url: "https://example.invalid/profile", icono: "facebook", activo: true, orden: 0 };

describe("contratos de Grupo 1", () => {
  it("strips unknown keys but requires complete edit fields and explicit galleries", () => {
    const created = productoFormSchema.parse({ ...product, unexpected: "ignored" });
    assert.equal("unexpected" in created, false);
    assert.equal(productoUpdateSchema.safeParse({ ...product, destacado: undefined }).success, false);
    for (const images of [undefined, null]) assert.equal(productoUpdateSchema.safeParse({ ...product, imagenes: images }).success, false);
    assert.equal(productoUpdateSchema.parse({ ...product, imagenes: [] }).imagenes.length, 0);
    assert.equal(sedeUpdateSchema.safeParse({ ...sede, imagenes: undefined }).success, false);
    assert.equal(contactoUpdateSchema.safeParse({ ...contact, activo: undefined }).success, false);
  });

  it("aplica límites UTF-16 en creación y deja validación histórica a la acción", () => {
    const limits: Array<[string, number, (value: string) => boolean]> = [
      ["nombre de sede", 200, value => sedeFormSchema.safeParse({ ...sede, nombre: value }).success],
      ["dirección", 500, value => sedeFormSchema.safeParse({ ...sede, direccion: value }).success],
      ["nombre de contacto", 200, value => contactoFormSchema.safeParse({ ...contact, nombre: value }).success],
      ["cargo", 150, value => contactoFormSchema.safeParse({ ...contact, cargo: value }).success],
      ["nombre de red", 100, value => redSocialFormSchema.safeParse({ ...social, nombre: value }).success],
      ["tipo de madera", 150, value => productoFormSchema.safeParse({ ...product, tipoMadera: value }).success],
      ["densidad", 100, value => productoFormSchema.safeParse({ ...product, densidad: value }).success],
      ["humedad", 100, value => productoFormSchema.safeParse({ ...product, humedad: value }).success],
      ["medidas", 200, value => productoFormSchema.safeParse({ ...product, medidasDisplay: value }).success],
    ];
    for (const [field, maximum, accepts] of limits) {
      assert.equal(accepts("x".repeat(maximum - 1)), true, `${field}: máximo - 1`);
      assert.equal(accepts("x".repeat(maximum)), true, `${field}: máximo`);
      assert.equal(accepts("x".repeat(maximum + 1)), false, `${field}: máximo + 1`);
      assert.equal(accepts("🪵".repeat(maximum / 2)), true, `${field}: UTF-16`);
    }
    assert.equal(productoUpdateSchema.safeParse({ ...product, tipoMadera: "x".repeat(151) }).success, true);
  });

  it("limita galerías y entradas de disponibilidad, sin truncarlas", () => {
    for (const size of [0, 49, 50]) {
      assert.equal(productoFormSchema.safeParse({ ...product, imagenes: Array(size).fill("/local.webp") }).success, true);
      assert.equal(sedeFormSchema.safeParse({ ...sede, imagenes: Array(size).fill("/local.webp") }).success, true);
    }
    assert.equal(productoFormSchema.safeParse({ ...product, imagenes: Array(51).fill("/local.webp") }).success, false);
    assert.equal(sedeFormSchema.safeParse({ ...sede, imagenes: Array(51).fill("/local.webp") }).success, false);
    const statuses = Object.fromEntries(Array.from({ length: 50 }, (_, i) => [`sede-${i}`, "DISPONIBLE"]));
    assert.equal(productoFormSchema.safeParse({ ...product, estadosPorSede: statuses }).success, true);
    assert.equal(productoFormSchema.safeParse({ ...product, estadosPorSede: { ...statuses, extra: "DISPONIBLE" } }).success, false);
    assert.equal(productoUpdateSchema.safeParse({ ...product, estadosPorSede: undefined }).success, true);
  });

  it("restringe iconos nuevos y el entero persistible de orden", () => {
    assert.deepEqual(ICONOS_REDES.map(({ value }) => value), ["facebook", "instagram", "youtube", "tiktok", "linkedin", "whatsapp"]);
    for (const icono of ICONOS_REDES.map(({ value }) => value)) assert.equal(redSocialFormSchema.safeParse({ ...social, icono }).success, true);
    assert.equal(redSocialFormSchema.safeParse({ ...social, icono: "unknown" }).success, false);
    for (const orden of [0, 2147483647, "12"]) assert.equal(redSocialFormSchema.safeParse({ ...social, orden }).success, true);
    for (const orden of [-1, 1.5, NaN, Infinity, 2147483648, Number.MAX_SAFE_INTEGER + 1, null, "", "1.5", true])
      assert.equal(redSocialFormSchema.safeParse({ ...social, orden }).success, false);
    assert.equal(redSocialUpdateSchema.safeParse({ ...social, icono: "legacy-icon" }).success, true);
  });

  it("conserva solo valor histórico idéntico y exige límites al modificarlo", () => {
    const old = "x".repeat(151);
    assert.deepEqual(resolveTextUpdate(old, old, old, 150), { ok: true, value: old });
    assert.deepEqual(resolveTextUpdate(old + "y", old + "y", old, 150), { ok: false });
    assert.deepEqual(resolveTextUpdate("válido", "válido", old, 150), { ok: true, value: "válido" });
    assert.deepEqual(resolveTextUpdate(null, null, old, 150), { ok: true, value: null });
  });

  it("rechaza filtros ambiguos o inválidos sin ampliar el catálogo", () => {
    assert.deepEqual(singleSearchValue(undefined), { valid: true, value: undefined });
    assert.deepEqual(singleSearchValue(""), { valid: true, value: "" });
    assert.deepEqual(singleSearchValue(["Pino", "Cedro"]), { valid: false });
    assert.equal(validWoodFilter("Pino"), true);
    assert.equal(validWoodFilter("desconocida"), true);
    assert.equal(validWoodFilter("x".repeat(151)), false);
    assert.equal(validWoodFilter("\u0000"), false);
    assert.equal(validWoodFilter(""), true);
    for (const value of ["", "10", "1000000"]) assert.notEqual(dimensions(value, undefined), null);
    for (const [min, max] of [["-1", undefined], ["Infinity", undefined], ["1000001", undefined], ["20", "10"], [["10", "11"], undefined]] as const)
      assert.equal(dimensions(min, max), null);
    const branches: Branch[] = [{ slug: "talara", nombre: "Talara", esProximamente: false, mobile: null }];
    assert.equal(resolveBranch(branches, ["missing"], "talara"), undefined);
    assert.equal(resolveBranch(branches, ["talara", "missing"], "talara"), undefined);
  });
});
