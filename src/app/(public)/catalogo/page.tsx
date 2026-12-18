import { redirect } from "next/navigation";
import Link from "next/link";
import { categories } from "@/shared/lib/directory";
import { DirectContact } from "@/shared/components/Commercial";
import type { Metadata } from "next";
import { pageMetadata } from "@/shared/lib/seo-metadata";

export async function generateMetadata(): Promise<Metadata> {
  const [first] = await categories();
  return pageMetadata({
    title: "Catálogo de madera y triplay | Maderera San Judas Tadeo",
    description: "Conoce los productos publicados y consulta sus características y disponibilidad declarativa por sede.",
    path: "/catalogo",
    index: !first,
  });
}

export default async function CatalogoIndexPage({ searchParams }: {
  searchParams: Promise<{ sede?: string | string[] }>;
}) {
  const [first] = await categories();
  if (!first) return (
    <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-container-max px-gutter py-12">
      <h1 className="font-display text-4xl uppercase tracking-wide text-primary">Catálogo en preparación</h1>
      <p className="mt-4 max-w-2xl leading-relaxed text-on-surface-variant">
        En este momento no hay categorías publicadas. Puedes consultar la atención disponible en nuestras sedes.
      </p>
      <div className="mt-6"><DirectContact /></div>
      <Link className="mt-4 inline-flex min-h-11 items-center underline" href="/sedes">Ver sedes</Link>
    </main>
  );
  const { sede } = await searchParams;
  const query = sede === undefined ? "" : "?sede=" + encodeURIComponent(typeof sede === "string" ? sede : "");
  redirect("/catalogo/" + first.slug + query);
}
