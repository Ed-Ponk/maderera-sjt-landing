import { cache, Suspense } from "react";
import { notFound, permanentRedirect } from "next/navigation";
import type { Metadata } from "next";
import type { EstadoDisponibilidad, TipoProducto } from "@/shared/lib/types";
import { Prisma } from "@prisma/client";
import { prisma } from "@/shared/lib/prisma";
import { ProductGrid } from "@/catalogo/components/ProductGrid";
import { CatalogPagination } from "@/catalogo/components/CatalogPagination";
import { CategoryNav } from "@/catalogo/components/CategoryNav";
import { ProductFilters } from "@/catalogo/components/ProductFilters";
import { SedeSelector } from "@/sedes/components/SedeSelector";
import { publicDirectory } from "@/shared/lib/directory";
import { dimensions } from "@/shared/lib/commercial";
import { toAbsoluteUrl } from "@/shared/lib/site-url";
import { JsonLd } from "@/shared/components/JsonLd";
import { singleSearchValue, validWoodFilter } from "@/shared/lib/catalog-filters";
import { publicDisplayImage } from "@/shared/lib/public-image";
import { pageMetadata } from "@/shared/lib/seo-metadata";
import {
  CATALOG_PAGE_SIZE,
  catalogOffset,
  catalogCanonicalPath,
  catalogHref,
  hasCatalogFilters,
  parseCatalogPage,
  type CatalogSearchParams,
  storedSqliteBoolean,
} from "@/shared/lib/catalog-pagination";

// Request-specific branch cookies prevent ISR even when the build has no slugs.
export const revalidate = 0;
export const dynamicParams = true;

export async function generateStaticParams() {
  const categorias = await prisma.categoria.findMany({ select: { slug: true } });
  return categorias.map((categoria) => ({ categorySlug: categoria.slug }));
}

interface PageProps {
  params: Promise<{ categorySlug: string }>;
  searchParams: Promise<CatalogSearchParams>;
}

const getCategory = cache((slug: string) => prisma.categoria.findUnique({ where: { slug } }));

function readFilters(params: CatalogSearchParams) {
  const keys = ["sede", "madera", "espesorMin", "espesorMax", "anchoMin", "anchoMax", "largoMin", "largoMax"] as const;
  const parsed = Object.fromEntries(keys.map((key) => [key, singleSearchValue(params[key])])) as Record<
    typeof keys[number], ReturnType<typeof singleSearchValue>
  >;
  const validMultiplicity = Object.values(parsed).every((value) => value.valid);
  if (!validMultiplicity) return { valid: false as const };

  const value = (key: typeof keys[number]) => (parsed[key] as { valid: true; value: string | undefined }).value;
  const madera = value("madera");
  const espesorMin = value("espesorMin");
  const espesorMax = value("espesorMax");
  const anchoMin = value("anchoMin");
  const anchoMax = value("anchoMax");
  const largoMin = value("largoMin");
  const largoMax = value("largoMax");
  const espesorMm = dimensions(espesorMin, espesorMax);
  const anchoMm = dimensions(anchoMin, anchoMax);
  const largoMm = dimensions(largoMin, largoMax);

  if (espesorMm === null || anchoMm === null || largoMm === null || !validWoodFilter(madera)) {
    return { valid: false as const };
  }

  return {
    valid: true as const,
    madera,
    espesorMin,
    espesorMax,
    anchoMin,
    anchoMax,
    largoMin,
    largoMax,
  };
}

const getCategoryPage = cache(async (
  categoryId: string,
  madera: string | undefined,
  espesorMin: string | undefined,
  espesorMax: string | undefined,
  anchoMin: string | undefined,
  anchoMax: string | undefined,
  largoMin: string | undefined,
  largoMax: string | undefined,
  page: number,
) => {
  const skip = catalogOffset(page);
  if (skip === null) return null;
  const predicates: Prisma.Sql[] = [Prisma.sql`p.categoriaId = ${categoryId}`];
  if (madera) predicates.push(Prisma.sql`p.tipoMadera = ${madera}`);
  const espesor = dimensions(espesorMin, espesorMax);
  const ancho = dimensions(anchoMin, anchoMax);
  const largo = dimensions(largoMin, largoMax);
  if (espesor?.gte !== undefined) predicates.push(Prisma.sql`p.espesorMm >= ${espesor.gte}`);
  if (espesor?.lte !== undefined) predicates.push(Prisma.sql`p.espesorMm <= ${espesor.lte}`);
  if (ancho?.gte !== undefined) predicates.push(Prisma.sql`p.anchoMm >= ${ancho.gte}`);
  if (ancho?.lte !== undefined) predicates.push(Prisma.sql`p.anchoMm <= ${ancho.lte}`);
  if (largo?.gte !== undefined) predicates.push(Prisma.sql`p.largoMm >= ${largo.gte}`);
  if (largo?.lte !== undefined) predicates.push(Prisma.sql`p.largoMm <= ${largo.lte}`);

  const raw = await prisma.$queryRaw<unknown[]>(Prisma.sql`
    WITH filtered AS MATERIALIZED (
      SELECT p.id, p.nombre, p.slug, p.descripcion, p.imagenUrl, p.tipoProducto,
             typeof(p.destacado) AS destacado_storage_type,
             CAST(p.destacado AS INTEGER) AS destacado_value,
             p.tipoMadera, p.densidad, p.humedad, p.medidasDisplay,
             p.categoriaId
      FROM productos AS p
      WHERE ${Prisma.join(predicates, " AND ")}
    ),
    total AS MATERIALIZED (
      SELECT COUNT(*) AS total_items FROM filtered
    ),
    page_products AS MATERIALIZED (
      SELECT * FROM filtered
      ORDER BY nombre ASC, id ASC
      LIMIT ${CATALOG_PAGE_SIZE} OFFSET ${skip}
    ),
    inventory_ordered AS MATERIALIZED (
      SELECT ps.productoId, ps.estado, s.slug
      FROM producto_sedes AS ps
      INNER JOIN sedes AS s ON s.id = ps.sedeId
      INNER JOIN page_products AS pp ON pp.id = ps.productoId
      WHERE s.activa = 1 AND s.esProximamente = 0
      ORDER BY s.slug ASC, ps.sedeId ASC
    ),
    inventory AS MATERIALIZED (
      SELECT productoId,
             json_group_array(json_object('estado', estado, 'slug', slug)) AS rows_json
      FROM inventory_ordered
      GROUP BY productoId
    )
    SELECT total.total_items, pp.id, pp.nombre, pp.slug, pp.descripcion,
           pp.imagenUrl, pp.tipoProducto, pp.destacado_storage_type,
           pp.destacado_value, pp.tipoMadera, pp.densidad, pp.humedad,
           pp.medidasDisplay, pp.categoriaId,
           cat.id AS categoria_id, cat.nombre AS categoria_nombre,
           cat.slug AS categoria_slug, cat.descripcion AS categoria_descripcion,
           COALESCE(inventory.rows_json, '[]') AS sedes_json
    FROM total
    LEFT JOIN page_products AS pp ON 1 = 1
    LEFT JOIN inventory ON inventory.productoId = pp.id
    LEFT JOIN categorias AS cat ON cat.id = pp.categoriaId
    ORDER BY pp.nombre ASC, pp.id ASC
  `);

  if (!Array.isArray(raw) || raw.length === 0) throw new Error("Invalid catalog SQL result");
  const record = (value: unknown): Record<string, unknown> => {
    if (value === null || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid catalog SQL row");
    return value as Record<string, unknown>;
  };
  const first = record(raw[0]);
  const totalValue = first.total_items;
  const totalItems = typeof totalValue === "bigint" && totalValue >= BigInt(0) && totalValue <= BigInt(Number.MAX_SAFE_INTEGER)
    ? Number(totalValue)
    : typeof totalValue === "number" && Number.isSafeInteger(totalValue) && totalValue >= 0
      ? totalValue : null;
  if (totalItems === null) throw new Error("Invalid catalog total");
  const totalPages = Math.ceil(totalItems / CATALOG_PAGE_SIZE);
  if ((totalItems === 0 && page > 1) || page > Math.max(1, totalPages)) return { totalItems, rows: null };
  const validStates = new Set(["DISPONIBLE", "A_PEDIDO", "NO_DISPONIBLE"]);
  const validProductTypes = new Set(["MADERA_TABLON", "TABLERO_PROCESADO", "ACABADO"]);
  const asString = (row: Record<string, unknown>, key: string) => {
    const value = row[key];
    if (typeof value !== "string") throw new Error(`Invalid catalog field: ${key}`);
    return value;
  };
  const asOptionalString = (row: Record<string, unknown>, key: string) => {
    const value = row[key];
    if (value !== null && typeof value !== "string") throw new Error(`Invalid catalog field: ${key}`);
    return value as string | null;
  };
  const rows = raw.filter((value) => record(value).id !== null).map((value) => {
    const row = record(value);
    const json = row.sedes_json;
    if (typeof json !== "string") throw new Error("Invalid inventory JSON");
    const parsed: unknown = JSON.parse(json);
    if (!Array.isArray(parsed)) throw new Error("Invalid inventory rows");
    const tipoProducto = asString(row, "tipoProducto");
    if (!validProductTypes.has(tipoProducto)) throw new Error("Invalid product type");
    const sedes = parsed.map((item) => {
      const inventoryRow = record(item);
      const estado = asString(inventoryRow, "estado");
      const slug = asString(inventoryRow, "slug");
      if (!validStates.has(estado)) throw new Error("Invalid inventory state");
      return { estado: estado as EstadoDisponibilidad, sede: { slug } };
    });
    return {
      id: asString(row, "id"), nombre: asString(row, "nombre"), slug: asString(row, "slug"),
      descripcion: asString(row, "descripcion"), imagenUrl: asString(row, "imagenUrl"),
      tipoProducto: tipoProducto as TipoProducto, destacado: storedSqliteBoolean(row.destacado_storage_type, row.destacado_value),
      tipoMadera: asOptionalString(row, "tipoMadera"), densidad: asOptionalString(row, "densidad"),
      humedad: asOptionalString(row, "humedad"), medidasDisplay: asOptionalString(row, "medidasDisplay"),
      categoria: { id: asString(row, "categoria_id"), nombre: asString(row, "categoria_nombre"),
        slug: asString(row, "categoria_slug"), descripcion: asOptionalString(row, "categoria_descripcion") }, sedes,
    };
  });
  if (rows.length > CATALOG_PAGE_SIZE) throw new Error("Catalog SQL page exceeds fixed size");
  return { totalItems, rows };
});

export async function generateMetadata({ params, searchParams }: PageProps): Promise<Metadata> {
  const [{ categorySlug }, rawParams] = await Promise.all([params, searchParams]);
  const categoria = await getCategory(categorySlug);
  if (!categoria) {
    return { title: "Categoría no encontrada | Maderera San Judas Tadeo", robots: { index: false, follow: true } };
  }

  const parsedPage = parseCatalogPage(rawParams.page);
  const filters = readFilters(rawParams);
  if (!parsedPage.valid) notFound();

  const filtered = !filters.valid || hasCatalogFilters(rawParams);
  const page = parsedPage.page;
  let listing: Awaited<ReturnType<typeof getCategoryPage>> = null;
  if (filters.valid) {
    listing = await getCategoryPage(
      categoria.id, filters.madera, filters.espesorMin, filters.espesorMax,
      filters.anchoMin, filters.anchoMax, filters.largoMin, filters.largoMax, page,
    );
    if (!listing || !listing.rows) notFound();
  }

  const primerProducto = await prisma.producto.findFirst({
    where: { categoriaId: categoria.id },
    select: { imagenUrl: true },
    orderBy: [{ nombre: "asc" }, { id: "asc" }],
  });
  const basePath = `/catalogo/${categoria.slug}`;
  const canonicalPath = catalogCanonicalPath(basePath, rawParams, page);
  const pageTitle = page > 1 ? `${categoria.nombre} | Página ${page} | Maderera San Judas Tadeo` : `${categoria.nombre} | Maderera San Judas Tadeo`;
  return pageMetadata({
    title: pageTitle,
    description: `Explora los productos publicados en la categoría ${categoria.nombre} y consulta sus características disponibles.`,
    path: canonicalPath,
    image: publicDisplayImage(primerProducto?.imagenUrl, "productos") || undefined,
    index: !filtered,
  });
}

export default async function CategoryPage({ params, searchParams }: PageProps) {
  const [{ categorySlug }, rawFilters] = await Promise.all([params, searchParams]);
  const categoria = await getCategory(categorySlug);
  if (!categoria) notFound();

  const parsedPage = parseCatalogPage(rawFilters.page);
  if (!parsedPage.valid) notFound();
  const filters = readFilters(rawFilters);
  if (!filters.valid) {
    return <main id="main-content" tabIndex={-1} className="p-8">Filtros inválidos. <a href={`/catalogo/${categoria.slug}`}>Limpiar filtros</a></main>;
  }

  if (parsedPage.normalize) {
    permanentRedirect(catalogHref(`/catalogo/${categoria.slug}`, rawFilters, 1));
  }

  const page = parsedPage.page;
  const listing = await getCategoryPage(
    categoria.id, filters.madera, filters.espesorMin, filters.espesorMax,
    filters.anchoMin, filters.anchoMax, filters.largoMin, filters.largoMax, page,
  );
  if (!listing || !listing.rows) notFound();

  const { sedes } = await publicDirectory();
  const maderasRaw = await prisma.producto.findMany({
    where: { categoriaId: categoria.id, tipoMadera: { not: null } },
    select: { tipoMadera: true },
    distinct: ["tipoMadera"],
  });
  const maderasDisponibles = maderasRaw.map((producto) => producto.tipoMadera).filter((madera): madera is string => Boolean(madera));

  const productos = listing.rows.map((producto) => ({
    id: producto.id,
    nombre: producto.nombre,
    slug: producto.slug,
    descripcion: producto.descripcion,
    imagenUrl: publicDisplayImage(producto.imagenUrl, "productos"),
    tipoProducto: producto.tipoProducto,
    destacado: producto.destacado,
    tipoMadera: producto.tipoMadera,
    densidad: producto.densidad,
    humedad: producto.humedad,
    medidasDisplay: producto.medidasDisplay,
    sedes: producto.sedes.map((sede) => ({ slug: sede.sede.slug, estado: sede.estado })),
  }));
  const totalPages = Math.ceil(listing.totalItems / CATALOG_PAGE_SIZE);

  return (
    <main id="main-content" tabIndex={-1} className="max-w-container-max mx-auto px-gutter py-8 md:py-12 flex flex-col lg:flex-row gap-8 w-full min-w-0">
      <JsonLd data={{
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Inicio", item: toAbsoluteUrl("/") },
          { "@type": "ListItem", position: 2, name: categoria.nombre, item: toAbsoluteUrl(`/catalogo/${categoria.slug}`) },
        ],
      }} />
      <CategoryNav activeCategorySlug={categorySlug} />
      <section className="flex-grow min-w-0 flex flex-col gap-6 w-full">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4 border-b-2 border-primary pb-6">
          <div>
            <h1 className="font-display text-5xl md:text-6xl uppercase tracking-wide text-primary">{categoria.nombre}</h1>
            <p className="text-sm text-on-surface-variant mt-3 max-w-2xl leading-relaxed">{categoria.descripcion || `Mostrando ${listing.totalItems} resultados`}</p>
          </div>
          <span className="font-sans font-bold uppercase text-sm tracking-wide bg-primary text-on-primary px-4 py-2 shadow-plate shrink-0">Elegir sede</span>
        </div>
        <Suspense fallback={<div className="h-16 w-64 bg-surface-container rounded animate-pulse" />}>
          <SedeSelector sedes={sedes} withLabel catalogContext />
        </Suspense>
        <Suspense fallback={<div className="h-16 w-full bg-surface-container rounded-xl animate-pulse" />}>
          <ProductFilters maderasDisponibles={maderasDisponibles} />
        </Suspense>
        <ProductGrid productos={productos} />
        <CatalogPagination
          pathname={`/catalogo/${categoria.slug}`}
          params={rawFilters}
          page={page}
          totalPages={totalPages}
          totalItems={listing.totalItems}
          pageSize={CATALOG_PAGE_SIZE}
        />
      </section>
    </main>
  );
}
