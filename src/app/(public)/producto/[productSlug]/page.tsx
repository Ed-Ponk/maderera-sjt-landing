import { displayImage } from "@/admin/lib/image-reference";
import { notFound } from "next/navigation";
import Image from "next/image";
import { BranchLink as Link } from "@/shared/components/Commercial";
import { Suspense } from "react";
import { prisma } from "@/shared/lib/prisma";
import { SpecStrip } from "@/catalogo/components/SpecStrip";
import { ProductDetailCTA } from "@/catalogo/components/ProductDetailCTA";
import { SedeSelector } from "@/sedes/components/SedeSelector";
import { RelatedProducts } from "@/catalogo/components/RelatedProducts";
import { publicDirectory, inventorySelect } from "@/shared/lib/directory";
import { toAbsoluteUrl } from "@/shared/lib/site-url";
import { buildProductTitle } from "@/shared/lib/seo";
import { JsonLd } from "@/shared/components/JsonLd";
import { MeasureTape } from "@/shared/components/visual/MeasureTape";
import { ChevronRight, ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import { isExternalImage } from "@/admin/lib/image-reference";

export const revalidate = 300;
export const dynamicParams = true;

export async function generateStaticParams() {
  const productos = await prisma.producto.findMany({
    select: { slug: true },
  });
  return productos.map((p) => ({ productSlug: p.slug }));
}

interface ProductPageProps {
  params: Promise<{ productSlug: string }>;
  searchParams: Promise<{ sede?: string }>;
}

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const { productSlug } = await params;
  const producto = await prisma.producto.findUnique({
    where: { slug: productSlug },
    include: { categoria: true },
  });

  if (!producto) {
    return { title: "Producto no encontrado | Maderera San Judas Tadeo" };
  }

  const title = buildProductTitle(producto.nombre);

  return {
    title,
    description: `Consulta precio y disponibilidad de ${producto.nombre} (${producto.medidasDisplay || "Medidas personalizadas"}). Venta directa y despacho a Talara, Paita y Chiclayo.`,
    alternates: { canonical: `/producto/${producto.slug}` },
    openGraph: {
      title,
      description: `Consulta precio y disponibilidad de ${producto.nombre} (${producto.medidasDisplay || "Medidas personalizadas"}). Venta directa y despacho a Talara, Paita y Chiclayo.`,
      url: `/producto/${producto.slug}`,
      siteName: "Maderera San Judas Tadeo",
      locale: "es_PE",
      type: "website",
      images: displayImage(producto.imagenUrl, "productos") ? [{ url: toAbsoluteUrl(displayImage(producto.imagenUrl, "productos")), alt: producto.nombre }] : [],
    },
  };
}

export default async function ProductDetailPage({ params }: ProductPageProps) {
  const { productSlug } = await params;


  const producto = await prisma.producto.findUnique({
    where: { slug: productSlug },
    include: {
      categoria: true,
      sedes: inventorySelect,
    },
  });

  if (!producto) {
    notFound();
  }

  const { sedes } = await publicDirectory();
  const relacionadosBD = await prisma.producto.findMany({
    where: {
      categoriaId: producto.categoriaId,
      NOT: { id: producto.id },
    },
    include: {
      sedes: inventorySelect,
    },
    orderBy: [{ destacado: "desc" }, { nombre: "asc" }],
    take: 8,
  });

  const relacionados = relacionadosBD.map((p) => ({
    id: p.id,
    nombre: p.nombre,
    slug: p.slug,
    descripcion: p.descripcion,
    imagenUrl: displayImage(p.imagenUrl, "productos"),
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

  const mmRows = [
    { label: "Espesor", value: producto.espesorMm },
    { label: "Ancho", value: producto.anchoMm },
    { label: "Largo", value: producto.largoMm },
  ].filter((r) => r.value);

  const productAbsUrl = toAbsoluteUrl(`/producto/${producto.slug}`);
  const productJsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: producto.nombre,
    description: producto.descripcion,
    image: displayImage(producto.imagenUrl, "productos") ? [toAbsoluteUrl(displayImage(producto.imagenUrl, "productos"))] : undefined,
    brand: { "@type": "Brand", name: "Maderera San Judas Tadeo" },
    category: producto.categoria.nombre,
    url: productAbsUrl,
  };
  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Inicio", item: toAbsoluteUrl("/") },
      {
        "@type": "ListItem",
        position: 2,
        name: producto.categoria.nombre,
        item: toAbsoluteUrl(`/catalogo/${producto.categoria.slug}`),
      },
      { "@type": "ListItem", position: 3, name: producto.nombre, item: productAbsUrl },
    ],
  };

  return (
    <main id="main-content" tabIndex={-1} className="max-w-container-max mx-auto px-gutter py-8 md:py-12 flex min-w-0 flex-col gap-8 w-full">
      <JsonLd data={productJsonLd} />
      <JsonLd data={breadcrumbJsonLd} />
      {/* Breadcrumb */}
      <nav className="flex min-w-0 flex-wrap items-center gap-2 font-mono text-xs text-on-surface-variant" aria-label="Ruta de navegación">
        <Link href="/" className="hover:text-secondary transition-colors">
          Inicio
        </Link>
        <ChevronRight className="w-3.5 h-3.5 text-outline" />
        <Link href={`/catalogo/${producto.categoria.slug}`} className="hover:text-secondary transition-colors">
          {producto.categoria.nombre}
        </Link>
        <ChevronRight className="w-3.5 h-3.5 text-outline" />
        <span className="font-semibold text-primary">{producto.nombre}</span>
      </nav>

      <div className="grid min-w-0 grid-cols-1 lg:grid-cols-2 gap-6 md:gap-10 bg-surface-container-lowest p-4 sm:p-6 md:p-10 border-2 border-outline-variant shadow-plate">
        {/* Despiece visual */}
        <div className="min-w-0">
          <div className="relative w-full aspect-square bg-surface-variant overflow-hidden border-2 border-outline-variant">
            <span className="absolute top-4 right-4 z-10 bg-secondary text-on-secondary font-sans font-bold uppercase text-sm tracking-wide px-3 py-1.5 shadow-plate">
              Ficha Técnica
            </span>
            {displayImage(producto.imagenUrl, "productos") ? <Image
              src={displayImage(producto.imagenUrl, "productos")}
              unoptimized={isExternalImage(displayImage(producto.imagenUrl, "productos"))}
              alt={isExternalImage(displayImage(producto.imagenUrl, "productos"))
                ? `Imagen referencial de ${producto.nombre}`
                : producto.nombre}
              fill
              sizes="(max-width: 1024px) 100vw, 50vw"
              priority
              className="object-cover"
            /> : <p className="grid h-full place-items-center">Imagen no disponible</p>}
            {isExternalImage(displayImage(producto.imagenUrl, "productos")) && (
              <span className="absolute bottom-3 left-3 z-10 bg-surface-container-lowest/95 px-3 py-2 text-xs font-semibold text-on-surface">
                Imagen referencial
              </span>
            )}
          </div>
          {producto.medidasDisplay && (
            <MeasureTape label={producto.medidasDisplay} className="w-full h-12 block mt-4" />
          )}
        </div>

        {/* Detalle y acciones */}
        <div className="min-w-0 flex flex-col justify-between gap-6">
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <span className="font-sans font-bold uppercase text-sm tracking-wide bg-primary text-on-primary px-3 py-1.5">
                {producto.categoria.nombre}
              </span>
              <Suspense
                fallback={
                  <span className="font-mono text-xs font-semibold text-on-surface-variant">
                    Elegir sede
                  </span>
                }
              >
                <SedeSelector sedes={sedes} />
              </Suspense>
            </div>

            <h1 className="font-display text-4xl md:text-5xl uppercase tracking-wide text-primary leading-tight">
              {producto.nombre}
            </h1>

            <p className="text-sm text-on-surface-variant leading-relaxed">
              {producto.descripcion}
            </p>

            <div className="border-2 border-outline-variant p-5">
              <h3 className="font-mono text-xs uppercase tracking-widest text-accent-deep mb-3">
                Ficha Técnica de Especificaciones
              </h3>
              <SpecStrip
                tipoProducto={producto.tipoProducto}
                tipoMadera={producto.tipoMadera}
                densidad={producto.densidad}
                humedad={producto.humedad}
                medidasDisplay={producto.medidasDisplay}
              />
            </div>

            {mmRows.length > 0 && (
              <div className="grid grid-cols-1 min-[360px]:grid-cols-3 gap-3 sm:gap-4">
                {mmRows.map((r) => (
                  <div key={r.label} className="border-2 border-outline-variant p-3 flex flex-col gap-1 bg-surface-container-lowest">
                    <span className="font-mono text-xs uppercase tracking-widest text-on-surface-variant">
                      {r.label}
                    </span>
                    <span className="font-mono text-lg font-bold text-primary">
                      {r.value} mm
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-col gap-3 pt-4 border-t-2 border-primary">
            <ProductDetailCTA
              producto={{
                id: producto.id,
                nombre: producto.nombre,
                medidasDisplay: producto.medidasDisplay,
              }}
              inventory={producto.sedes.map(s => ({ slug: s.sede.slug, estado: s.estado }))}
            />

            <Link
              href={`/catalogo/${producto.categoria.slug}`}
              className="font-mono text-xs text-on-surface-variant hover:text-secondary flex items-center justify-center gap-1 mt-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Volver a {producto.categoria.nombre}</span>
            </Link>
          </div>
        </div>
      </div>

      {relacionados.length > 0 && (
        <RelatedProducts
          productos={relacionados}
          categoriaNombre={producto.categoria.nombre}
        />
      )}
    </main>
  );
}
