import { redirect } from "next/navigation";
import { categories } from "@/shared/lib/directory";

export default async function CatalogoIndexPage({ searchParams }: {
  searchParams: Promise<{ sede?: string | string[] }>;
}) {
  const [first] = await categories();
  if (!first) return <main>Sin categorías publicadas</main>;
  const { sede } = await searchParams;
  const query = sede === undefined ? "" : "?sede=" + encodeURIComponent(typeof sede === "string" ? sede : "");
  redirect("/catalogo/" + first.slug + query);
}
