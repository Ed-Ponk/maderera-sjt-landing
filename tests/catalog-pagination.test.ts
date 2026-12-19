import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CATALOG_PAGE_SIZE,
  catalogCanonicalPath,
  catalogHref,
  catalogOffset,
  hasCatalogFilters,
  pageWindow,
  parseCatalogPage,
  storedSqliteBoolean,
} from "../src/shared/lib/catalog-pagination";

describe("paginación del catálogo", () => {

  it("valida booleanos SQLite persistidos sin coerción ni truthiness", () => {
    assert.equal(storedSqliteBoolean("integer", BigInt(0)), false);
    assert.equal(storedSqliteBoolean("integer", BigInt(1)), true);
    for (const value of [BigInt(2), BigInt(-1), BigInt(7)]) {
      assert.throws(() => storedSqliteBoolean("integer", value), /Invalid catalog boolean value/);
    }
    for (const [storage, value] of [
      ["real", BigInt(1)], ["text", BigInt(1)], ["blob", BigInt(0)], ["null", null],
      ["integer", null], ["integer", 1], ["integer", 0], ["integer", undefined],
      [undefined, BigInt(1)], ["integer", Number.NaN], ["integer", Number.POSITIVE_INFINITY],
    ] as const) {
      assert.throws(() => storedSqliteBoolean(storage, value));
    }
  });
  it("valida page con gramática decimal estricta", () => {
    assert.deepEqual(parseCatalogPage(undefined), { valid: true, page: 1, normalize: false });
    assert.deepEqual(parseCatalogPage("1"), { valid: true, page: 1, normalize: true });
    assert.deepEqual(parseCatalogPage("24"), { valid: true, page: 24, normalize: false });
    for (const value of ["", "0", "-1", "+1", "1.0", "1e2", " 2", "02", "999999999999999999999999", ["2", "3"]]) {
      assert.deepEqual(parseCatalogPage(value), { valid: false }, String(value));
    }
  });

  it("calcula offsets acotados a enteros seguros", () => {
    assert.equal(CATALOG_PAGE_SIZE, 24);
    assert.equal(catalogOffset(1), 0);
    assert.equal(catalogOffset(2), 24);
    assert.equal(catalogOffset(Number.MAX_SAFE_INTEGER), null);
    assert.equal(catalogOffset(0), null);
    assert.equal(catalogOffset(1.5), null);
  });

  it("construye URLs internas deterministas, preservando filtros y sede pero omitiendo parámetros ajenos", () => {
    const params = { sede: "paita", madera: "Pino", espesorMin: "20", page: "3", tracking: "omit" };
    assert.equal(catalogHref("/catalogo/tablon", params, 1), "/catalogo/tablon?madera=Pino&espesorMin=20&sede=paita");
    assert.equal(catalogHref("/catalogo/tablon", params, 2), "/catalogo/tablon?madera=Pino&espesorMin=20&sede=paita&page=2");
    assert.equal(catalogCanonicalPath("/catalogo/tablon", params, 2), "/catalogo/tablon?madera=Pino&espesorMin=20&page=2");
    assert.equal(hasCatalogFilters(params), true);
    assert.equal(hasCatalogFilters({ sede: "paita", page: "2" }), false);
    assert.equal(catalogHref("/catalogo/tablon", { sede: "//evil.invalid", page: "9" }, 1), "/catalogo/tablon?sede=%2F%2Fevil.invalid");
  });

  it("mantiene una ventana acotada para cantidades grandes de páginas", () => {
    assert.deepEqual(pageWindow(1, 1), [1]);
    assert.deepEqual(pageWindow(1, 3), [1, 2, 3]);
    assert.deepEqual(pageWindow(6, 11), [1, "ellipsis", 5, 6, 7, "ellipsis", 11]);
    assert.deepEqual(pageWindow(1, 10000), [1, 2, "ellipsis", 10000]);
    assert.deepEqual(pageWindow(10000, 10000), [1, "ellipsis", 9999, 10000]);
  });
});
