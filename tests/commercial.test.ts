import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { directory, inquiry, normalizeMobile, quotationsEnabled, resolveBranch, availability, dimensions } from "../src/shared/lib/commercial";

describe("Política del cotizador", () => {
  for (const value of [undefined, "false", "true", "TRUE", " true ", "1", ""]) {
    it(`configuración ${JSON.stringify(value)}`, () => {
      assert.equal(quotationsEnabled(value), value === "true");
    });
  }
});

const branches = ["A & B", "C", "D"].map((nombre, i) => ({
  nombre, activa: true, contacto: null, id: String(i), slug: "prueba-" + i, esProximamente: i === 2,
}));
const contacts = [
  { activo: true, id: "a", whatsapp: "+51 900 000 001" },
  { activo: true, id: "b", whatsapp: "900-000-002" },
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
    const [a, b, c] = directory([
      branches[0], { ...branches[1], contacto: { ...contacts[0], activo: false } },
      { ...branches[2], contacto: contacts[1] },
      { ...branches[0], activa: false, contacto: contacts[0] },
    ]);
    for (const branch of [a, b, c]) assert.equal(inquiry(branch), null);
    assert.equal(directory([{ ...branches[0], activa: false }]).length, 0);
  });
  it("cambia de destino y conserva caracteres especiales sin parámetros adicionales", () => {
    const [a, b] = directory([{ ...branches[0], contacto: contacts[1] }, { ...branches[1], contacto: contacts[0] }]);
    const url = new URL(inquiry(a, "Tablón #1 & 2 + ?")!);
    assert.equal(url.origin + url.pathname, "https://wa.me/51900000002");
    assert.deepEqual([...url.searchParams.keys()], ["text"]);
    assert.match(url.searchParams.get("text")!, /Tablón #1 & 2 \+ \?.*sede A & B\./);
    assert.equal(new URL(inquiry(b)!).pathname, "/51900000001");
    assert.match(decodeURIComponent(inquiry(b)!), /atención comercial en la sede C\./);
  });
  it("permite un mismo contacto con mensajes específicos por sede", () => {
    const [a, b] = directory(branches.map(b => ({ ...b, contacto: contacts[0] })));
    assert.equal(a.mobile, b.mobile);
    assert.notEqual(inquiry(a), inquiry(b));
  });
});

describe("Sede y disponibilidad", () => {
  const [a,b] = directory(branches);
  it("una URL explícita tiene prioridad y una inválida bloquea la preferencia", () => {
    assert.equal(resolveBranch([a,b], [b.slug], a.slug), b);
    assert.equal(resolveBranch([a,b], ["invalid"], a.slug), undefined);
    assert.equal(resolveBranch([a,b], [a.slug,b.slug], a.slug), undefined);
    assert.equal(resolveBranch([a,b], [], a.slug), a);
    assert.equal(resolveBranch([a,b], [], "inactiva"), undefined);
  });
  it("distingue ausencia de registro, próxima apertura y estados registrados", () => {
    for (const estado of ["DISPONIBLE","NO_DISPONIBLE","A_PEDIDO"] as const) {
      const rows = [{ slug: a.slug, estado }];
      assert.equal(availability(a, rows), estado);
      assert.equal(availability(b, rows), "SIN_REGISTRO");
      assert.equal(availability({ ...a, esProximamente: true }, rows), "PROXIMAMENTE");
    }
  });
  it("rechaza medidas inválidas y rangos invertidos", () => {
    for (const value of ["1mm","-3","0","NaN","Infinity","1000001",["2"]])
      assert.equal(dimensions(value, undefined), null);
    assert.equal(dimensions("2","1"), null);
    assert.deepEqual(dimensions("1.2","3"), { gte: 1.2, lte: 3 });
  });
});
