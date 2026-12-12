import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { directory, inquiry, normalizeMobile, quotationsEnabled } from "../src/shared/lib/commercial";

describe("Política del cotizador", () => {
  for (const value of [undefined, "false", "true", "TRUE", " true ", "1", ""]) {
    it(`configuración ${JSON.stringify(value)}`, () => {
      assert.equal(quotationsEnabled(value), value === "true");
    });
  }
});

const branches = ["A & B", "C", "D"].map((nombre, i) => ({
  nombre, id: String(i), slug: "prueba-" + i, esProximamente: i === 2,
}));
const contacts = [
  { id: "a", whatsapp: "+51 900 000 001" },
  { id: "b", whatsapp: "900-000-002" },
];
describe("Consulta por sede", () => {
  it("normaliza móviles peruanos y descarta entradas inválidas", () => {
    for (const input of ["900000001", "+51 900 000 001", "51900000001", "900-000-001"]) {
      assert.equal(normalizeMobile(input), "51900000001");
    }
    for (const input of ["", "800000001", "90000000", "+12900000001", "900000001?text=X", "abc900000001"]) {
      assert.equal(normalizeMobile(input), null);
    }
  });
  it("no elige el primer contacto ni usa asociaciones ambiguas", () => {
    assert.equal(inquiry(undefined), null);
    for (const config of [undefined, "[", '{}', '[["0","a"],["0","b"]]', '[["0","unknown"]]']) {
      assert.equal(inquiry(directory(branches, contacts, config)[0]), null);
    }
    assert.equal(inquiry(directory(branches, [], '[["0","a"]]')[0]), null);
    assert.equal(inquiry(directory(branches, contacts, '[["2","a"]]')[2]), null);
  });
  it("cambia de destino y conserva caracteres especiales sin parámetros adicionales", () => {
    const [a, b] = directory(branches, contacts, '[["0","b"],["1","a"]]');
    const url = new URL(inquiry(a, "Tablón #1 & 2 + ?")!);
    assert.equal(url.origin + url.pathname, "https://wa.me/51900000002");
    assert.deepEqual([...url.searchParams.keys()], ["text"]);
    assert.match(url.searchParams.get("text")!, /Tablón #1 & 2 \+ \?.*sede A & B\./);
    assert.equal(new URL(inquiry(b)!).pathname, "/51900000001");
    assert.match(decodeURIComponent(inquiry(b)!), /atención comercial en la sede C\./);
  });
  it("permite un mismo contacto con mensajes específicos por sede", () => {
    const [a, b] = directory(branches, contacts, '[["0","a"],["1","a"]]');
    assert.equal(a.mobile, b.mobile);
    assert.notEqual(inquiry(a), inquiry(b));
  });
});
