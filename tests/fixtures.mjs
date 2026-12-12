import assert from "node:assert/strict";
import sharp from "sharp";
import { prisma } from "../src/shared/lib/prisma.ts";

assert.equal(process.env.NODE_ENV, "test");
assert.equal(process.env.SJT_ENV, "test");
assert.equal(process.cwd(), process.env.SJT_TEST_ROOT + "/app");
const logo = "/images/logo_maderera_san_judas_tadeo";
try {
  for (const suffix of ["", "_white"]) {
    await sharp({ create: { width: 120, height: 40, channels: 3, background: "#ddd" } })
      .png().toFile("public" + logo + suffix + ".png");
  }
  const sede = await prisma.sede.create({
    data: { id: "test-branch", nombre: "Sede sintética", slug: "sjt-test", direccion: "Solo pruebas", telefono: "" },
  });
  await prisma.contacto.create({
    data: { id: "test-contact", nombre: "Contacto sintético", whatsapp: "900 000 001" },
  });
  await prisma.sede.create({
    data: { nombre: "Sin canal", slug: "sin-canal", direccion: "Solo pruebas", telefono: "900000002", orden: 10 },
  });
  await prisma.producto.create({
    data: {
      nombre: "SJT sintético", slug: "sjt-test", descripcion: "Solo pruebas",
      imagenUrl: logo + ".png", destacado: true,
      categoria: { create: { nombre: "Prueba", slug: "maderas-en-tablones" } },
      sedes: { create: { sedeId: sede.id, estado: "DISPONIBLE" } },
    },
  });
} finally {
  await prisma.$disconnect();
}
