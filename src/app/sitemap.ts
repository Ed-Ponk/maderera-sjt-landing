import type { MetadataRoute } from "next";
import { prisma } from "@/shared/lib/prisma";
import { getSiteUrl } from "@/shared/lib/site-url";

export const revalidate = 300;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = getSiteUrl();

  const categorias = await prisma.categoria.findMany({
    select: { slug: true },
    orderBy: { orden: "asc" },
  });

  const productos = await prisma.producto.findMany({
    select: { slug: true },
    orderBy: { nombre: "asc" },
  });

  const sedes = await prisma.sede.findMany({
    where: { activa: true, esProximamente: false },
    select: { slug: true },
    orderBy: [{ orden: "asc" }, { nombre: "asc" }],
  });

  const urls = [
    `${baseUrl}/`,
    `${baseUrl}/nosotros`,
    `${baseUrl}/sedes`,
    ...categorias.map((c) => `${baseUrl}/catalogo/${c.slug}`),
    ...productos.map((p) => `${baseUrl}/producto/${p.slug}`),
    ...sedes.map((s) => `${baseUrl}/sedes/${s.slug}`),
  ];
  return [...new Set(urls)].map((url) => ({ url }));
}
