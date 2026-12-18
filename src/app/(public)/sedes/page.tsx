import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { publicDirectory } from "@/shared/lib/directory";
import { preferenceKey, resolveBranch } from "@/shared/lib/commercial";
import { pageMetadata } from "@/shared/lib/seo-metadata";

export const metadata = pageMetadata({
  title: "Nuestras sedes | Maderera San Judas Tadeo",
  description: "Consulta la información publicada de nuestras sedes y elige dónde recibir atención comercial.",
  path: "/sedes",
});

export default async function SedesIndexPage({ searchParams }: {
  searchParams: Promise<{ sede?: string | string[] }>;
}) {
  const { branches } = await publicDirectory();
  const { sede } = await searchParams;
  const selected = resolveBranch(branches, sede === undefined ? [] : [sede].flat(), (await cookies()).get(preferenceKey)?.value);
  if (selected) redirect("/sedes/" + selected.slug);
  return <main id="main-content" tabIndex={-1} className="mx-auto px-gutter py-12">
    <h1 className="font-display text-3xl">Elige una sede</h1>
    {!branches.length && <p>Sin sedes publicadas</p>}
    {branches.map(b => <Link className="block py-3 underline" key={b.slug} href={"/sedes/" + b.slug}>
      {b.nombre}{b.esProximamente ? " · Próximamente" : ""}
    </Link>)}
  </main>;
}
