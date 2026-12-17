"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import Link from "next/link";
import { availability, inquiry, intent, preferenceKey, resolveBranch, type Branch, type Inventory } from "@/shared/lib/commercial";

type Directory = { enabled: boolean; branches: Branch[] };
const Commercial = createContext<Directory & { selected?: Branch; invalid: boolean }>({
  enabled: false, branches: [], invalid: false,
});

export function CommercialProvider({ value, preferred, children }: {
  value: Directory;
  preferred?: string;
  children: React.ReactNode;
}) {
  const path = usePathname();
  const params = useSearchParams();
  const [preference, setPreference] = useState(preferred);
  const explicit = path.startsWith("/sedes/") ? [path.split("/")[2]] : params.getAll("sede");
  const selected = resolveBranch(value.branches, explicit, preference);
  const invalid = !!explicit.length && !selected;
  const slug = selected?.slug;
  useEffect(() => {
    if (slug && !selected?.esProximamente) {
      setPreference(slug);
      document.cookie = `${preferenceKey}=${encodeURIComponent(slug)}; Path=/; SameSite=Lax; Max-Age=2592000${location.protocol === "https:" ? "; Secure" : ""}`;
    }
  }, [slug, selected?.esProximamente]);
  return <Commercial.Provider value={{ ...value, selected, invalid }}>{children}</Commercial.Provider>;
}

export const useCommercial = () => useContext(Commercial);

export function BranchLink({ href, ...props }: Omit<React.ComponentProps<typeof Link>, "href"> & { href: string }) {
  const { selected, invalid } = useCommercial();
  const suffix = selected ? "?sede=" + encodeURIComponent(selected.slug) : invalid ? "?sede=" : "";
  return <Link {...props} href={href + suffix} />;
}

export function DirectContact({ product, inventory = [] }: { product?: string; inventory?: Inventory }) {
  const { branches, selected, invalid } = useCommercial();
  const path = usePathname();
  const params = useSearchParams();
  const current = path.startsWith("/sedes/");
  if (!selected) return (
    <details>
      <summary className="min-h-11 cursor-pointer py-3">{invalid ? "Sede no válida. " : ""}Elegir sede para consultar</summary>
      {!branches.length && <span>Sin sedes disponibles</span>}
      {branches.map(branch => {
        const query = new URLSearchParams(params.toString());
        query.set("sede", branch.slug);
        return <Link className="flex min-h-11 items-center py-2 underline" key={branch.slug}
          href={current ? "/sedes/" + branch.slug : path + "?" + query.toString()}>
          {branch.nombre}{branch.esProximamente ? " · Próximamente" : ""}
        </Link>;
      })}
    </details>
  );
  const state = availability(selected, inventory);
  const href = inquiry(selected, product, state);
  if (href) return (
    <a className="inline-flex min-h-11 items-center py-2 underline" href={href} target="_blank" rel="noopener noreferrer">
      {product ? intent[state] : "Consultar por WhatsApp"} · {selected.nombre}
    </a>
  );
  if (current) return <span>WhatsApp no disponible para {selected.nombre}</span>;
  return <Link className="inline-flex min-h-11 items-center py-2 underline" href={`/sedes/${encodeURIComponent(selected.slug)}`}>
    Ver datos de {selected.nombre}
  </Link>;
}
