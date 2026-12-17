import { displayImage } from "@/admin/lib/image-reference";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { prisma } from "@/shared/lib/prisma";
import { Prisma } from "@prisma/client";
import { ProductGrid } from "@/catalogo/components/ProductGrid";
import { CategoryNav } from "@/catalogo/components/CategoryNav";
import { ProductFilters } from "@/catalogo/components/ProductFilters";
import { SedeSelector } from "@/sedes/components/SedeSelector";
import { publicDirectory, inventorySelect } from "@/shared/lib/directory";
import { dimensions } from "@/shared/lib/commercial";
import { toAbsoluteUrl } from "@/shared/lib/site-url";
import { JsonLd } from "@/shared/components/JsonLd";
import { singleSearchValue, validWoodFilter } from "@/shared/lib/catalog-filters";
import { publicDisplayImage } from "@/shared/lib/public-image";
import type { Metadata } from "next";

export const revalidate = 300;
export const dynamicParams = true;

export async function generateStaticParams() {
  const categorias = await prisma.categoria.findMany({
    select: { slug: true },
  });
  return categorias.map((c) => ({ categorySlug: c.slug }));
}

interface PageProps {
  params: Promise<{ categorySlug: string }>;
  searchParams: Promise<{
    sede?: string | string[];
    madera?: string | string[];
    espesorMin?: string | string[];
    espesorMax?: string | string[];
    anchoMin?: string | string[];
    anchoMax?: string | string[];
    largoMin?: string | string[];
    largoMax?: string | string[];
  }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { categorySlug } = await params;
  const categoria = await prisma.categoria.findUnique({
    where: { slug: categorySlug },
  });

  if (!categoria) {
    return { title: "Categoría no encontrada | Maderera San Judas Tadeo" };
  }

  const primerProducto = await prisma.producto.findFirst({
    where: { categoriaId: categoria.id },
    select: { imagenUrl: true },
    orderBy: { nombre: "asc" },
  });

  return {
    title: `${categoria.nombre} | Maderera San Judas Tadeo`,
    description: categoria.descripcion || `Explora nuestro catálogo de ${categoria.nombre}. Envíos a Talara, Paita y Chiclayo.`,
    alternates: { canonical: `/catalogo/${categoria.slug}` },
    openGraph: {
      title: `${categoria.nombre} | Maderera San Judas Tadeo`,
      description: categoria.descripcion || `Explora nuestro catálogo de ${categoria.nombre}. Envíos a Talara, Paita y Chiclayo.`,
      url: `/catalogo/${categoria.slug}`,
      siteName: "Maderera San Judas Tadeo",
      locale: "es_PE",
      type: "website",
      images: primerProducto
        ? [{ url: toAbsoluteUrl(displayImage(primerProducto.imagenUrl, "productos")), alt: categoria.nombre }]
        : undefined,
    },
  };
}

export default async function CategoryPage({ params, searchParams }: PageProps) {
  const { categorySlug } = await params;
  const rawFilters = await searchParams;

  // 1. Obtener la Categoría de la BD
  const categoria = await prisma.categoria.findUnique({
    where: { slug: categorySlug },
  });

  if (!categoria) {
    notFound();
  }

  const { sedes } = await publicDirectory();
  const parsed = Object.fromEntries(
    ["sede", "madera", "espesorMin", "espesorMax", "anchoMin", "anchoMax", "largoMin", "largoMax"]
      .map((key) => [key, singleSearchValue(rawFilters[key as keyof typeof rawFilters])])
  );
  if (Object.values(parsed).some((value) => !value.valid)) {
    return <main id="main-content" tabIndex={-1} className="p-8">Filtros inválidos. <a href={"/catalogo/" + categoria.slug}>Limpiar filtros</a></main>;
  }

  const filter = (key: string) => (parsed[key] as { valid: true; value: string | undefined }).value;
  const maderaValue = filter("madera");
  const espesorMm = dimensions(filter("espesorMin"), filter("espesorMax"));
  const anchoMm = dimensions(filter("anchoMin"), filter("anchoMax"));
  const largoMm = dimensions(filter("largoMin"), filter("largoMax"));

  if (espesorMm === null || anchoMm === null || largoMm === null || !validWoodFilter(maderaValue)) {
    return <main id="main-content" tabIndex={-1} className="p-8">Filtros inválidos. <a href={"/catalogo/" + categoria.slug}>Limpiar filtros</a></main>;
  }

  const maderasRaw = await prisma.producto.findMany({
    where: { categoriaId: categoria.id, tipoMadera: { not: null } },
    select: { tipoMadera: true },
    distinct: ["tipoMadera"],
  });
  const maderasDisponibles = maderasRaw.map((p) => p.tipoMadera).filter((m): m is string => Boolean(m));

  const where: Prisma.ProductoWhereInput = {
    categoriaId: categoria.id, tipoMadera: maderaValue || undefined, espesorMm, anchoMm, largoMm,
  };

  // 4. Ejecutar la consulta de productos con Prisma incluyendo sedes filtradas
  const productosBD = await prisma.producto.findMany({
    where,
    include: {
      categoria: true,
      sedes: inventorySelect,
    },
    orderBy: { nombre: "asc" },
  });

  // Mapear productos a formato plano
  const productos = productosBD.map((p) => ({
    id: p.id,
    nombre: p.nombre,
    slug: p.slug,
    descripcion: p.descripcion,
    imagenUrl: publicDisplayImage(p.imagenUrl, "productos"),
    tipoProducto: p.tipoProducto,
    destacado: p.destacado,
    tipoMadera: p.tipoMadera,
    densidad: p.densidad,
    humedad: p.humedad,
    medidasDisplay: p.medidasDisplay,
    sedes: p.sedes.map((s) => ({
      slug: s.sede.slug,
      estado: s.estado,
    })),
  }));

  return (
    <main id="main-content" tabIndex={-1} className="max-w-container-max mx-auto px-gutter py-8 md:py-12 flex flex-col lg:flex-row gap-8 w-full min-w-0">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Inicio", item: toAbsoluteUrl("/") },
            {
              "@type": "ListItem",
              position: 2,
              name: categoria.nombre,
              item: toAbsoluteUrl(`/catalogo/${categoria.slug}`),
            },
          ],
        }}
      />
      {/* Navegación por Categorías */}
      <CategoryNav activeCategorySlug={categorySlug} />

      {/* Área Principal de Productos */}
      <section className="flex-grow min-w-0 flex flex-col gap-6 w-full">
        {/* Cabecera de Categoría */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4 border-b-2 border-primary pb-6">
          <div>
            <h1 className="font-display text-5xl md:text-6xl uppercase tracking-wide text-primary">
              {categoria.nombre}
            </h1>
            <p className="text-sm text-on-surface-variant mt-3 max-w-2xl leading-relaxed">
              {categoria.descripcion || `Mostrando ${productos.length} resultados`}
            </p>
          </div>
          <span className="font-sans font-bold uppercase text-sm tracking-wide bg-primary text-on-primary px-4 py-2 shadow-plate shrink-0">
            Elegir sede
          </span>
        </div>

        {/* Filtro de sede propio del catálogo */}
        <Suspense fallback={<div className="h-16 w-64 bg-surface-container rounded animate-pulse" />}>
          <SedeSelector sedes={sedes} withLabel />
        </Suspense>

        {/* Bar de Filtros Dinámicos con Suspense Boundary */}
        <Suspense fallback={<div className="h-16 w-full bg-surface-container rounded-xl animate-pulse" />}>
          <ProductFilters maderasDisponibles={maderasDisponibles} />
        </Suspense>

        {/* Grid de Productos */}
        <ProductGrid productos={productos} />
      </section>
    </main>
  );
}
