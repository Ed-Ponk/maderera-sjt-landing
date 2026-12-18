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
  await sharp({ create: { width: 64, height: 48, channels: 3, background: "#9b7653" } })
    .png().toFile("public/images/sjt-test-product.png");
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
  const plywoodCategory = await prisma.categoria.create({ data: { nombre: "Triplay sintético", slug: "triplays-y-procesados", orden: 1 } });
  await prisma.categoria.create({ data: { nombre: "Otra categoría", slug: "otra", orden: 2 } });
  await prisma.producto.create({
    data: {
      nombre: "SJT sintético", slug: "sjt-test",
      descripcion: '</script><script>window.__sjtJsonLdExecuted=true</script> "comillas" & ☃',
      imagenUrl: "/images/sjt-test-product.png", destacado: true, categoriaId: category.id,
      tipoMadera: 'Cachimbo </script><script>window.__sjtSpeciesInjected=true</script> Ñandú',
      densidad: "0.68 g/cm³",
      humedad: "12%–15%",
      espesorMm: 50.8,
      anchoMm: 203.2,
      largoMm: 3048,
      medidasDisplay: '2\" x 8\" x 10\'',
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
  await prisma.producto.create({ data: {
    nombre: "Triplay sintético", slug: "triplay-test", descripcion: "Descripción sintética de triplay",
    categoriaId: plywoodCategory.id, imagenUrl: "", tipoProducto: "TABLERO_PROCESADO",
    densidad: "0.55 g/cm³", humedad: "8%–12%", espesorMm: 18, anchoMm: 1220, largoMm: 2440,
    medidasDisplay: "1.22m x 2.44m x 18mm",
  } });
  await prisma.producto.create({ data: {
    nombre: "Producto sin descripción", slug: "vacio-test", descripcion: "   ",
    categoriaId: category.id, imagenUrl: "", tipoProducto: "MADERA_TABLON",
  } });
} finally {
  await prisma.$disconnect();
}
