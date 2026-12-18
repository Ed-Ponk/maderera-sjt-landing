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
  await prisma.contacto.createMany({ data: [
    { id: "shared", nombre: "Contacto sintético", whatsapp: "51900000001" },
    { id: "other", nombre: "Segundo", whatsapp: "51900000002" },
  ] });
  const branches = [
    { slug: "sjt-test", nombre: "Sede sintética", contactoId: "shared" },
    { slug: "beta", nombre: "Beta", contactoId: "other" },
    { slug: "gamma", nombre: "Gamma", contactoId: "shared" },
    { slug: "sin-canal", nombre: "Sin canal", telefono: "900000002" },
    { slug: "oculta", nombre: "Sede privada", contactoId: "other", activa: false },
    { slug: "futura", nombre: "Futura", direccion: 'Dirección sintética: Ñandú & "Robles" <script>window.__sjtStoreInjected=true</script> ☃', telefono: "51900000003", horario: "Horario sintético de prueba", contactoId: "other", esProximamente: true },
  ];
  await prisma.sede.createMany({ data: branches.map((row, orden) => ({
    id: row.slug, orden, direccion: "Solo pruebas", telefono: "", horario: "Horario inicial", ...row,
  })) });
  await prisma.sedeImagen.create({ data: {
    sedeId: "futura",
    url: "https://images.unsplash.com/photo-1472851294608-062f824d29cc?w=1200&q=80",
    orden: 0,
  } });
  const category = await prisma.categoria.create({ data: { nombre: "Prueba", slug: "maderas-en-tablones" } });
  await prisma.categoria.create({ data: { nombre: "Triplay sintético", slug: "triplays-y-procesados", orden: 1 } });
  await prisma.categoria.create({ data: { nombre: "Otra categoría", slug: "otra", orden: 2 } });
  await prisma.producto.create({
    data: {
      nombre: "SJT sintético", slug: "sjt-test",
      descripcion: '</script><script>window.__sjtJsonLdExecuted=true</script> "comillas" & ☃',
      imagenUrl: logo + ".png", destacado: true, categoriaId: category.id,
      sedes: { create: [
        { sedeId: "sjt-test", estado: "DISPONIBLE" },
        { sedeId: "beta", estado: "A_PEDIDO" },
        { sedeId: "gamma", estado: "NO_DISPONIBLE" },
      ] },
    },
  });
  await prisma.producto.create({ data: {
    nombre: "Relacionado", slug: "relacionado", descripcion: "Sin inventario",
    categoriaId: category.id, imagenUrl: "",
  } });
} finally {
  await prisma.$disconnect();
}
