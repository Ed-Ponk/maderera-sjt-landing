"use client";

import { createContext, Suspense, useContext } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import Link from "next/link";
import { inquiry, type Branch } from "@/shared/lib/commercial";

const Commercial = createContext<{ enabled: boolean; branches: Branch[] }>({ enabled: false, branches: [] });
export function CommercialProvider({ value, children }: {
  value: { enabled: boolean; branches: Branch[] };
  children: React.ReactNode;
}) {
  return <Commercial.Provider value={value}>{children}</Commercial.Provider>;
}

export const useCommercial = () => useContext(Commercial);

function Destination({ branch, product, current }: { branch: Branch; product?: string; current?: boolean }) {
  const href = inquiry(branch, product);
  if (href) return (
    <a className="block py-2 underline" href={href} target="_blank" rel="noopener noreferrer">
      Consultar por WhatsApp · {branch.nombre}
    </a>
  );
  if (current) return <span>WhatsApp no disponible para {branch.nombre}</span>;
  return <Link className="block py-2 underline" href={`/sedes/${encodeURIComponent(branch.slug)}`}>
    Ver datos de {branch.nombre}
  </Link>;
}

function Options({ product }: { product?: string }) {
  const { branches } = useCommercial();
  const path = usePathname();
  const query = useSearchParams().getAll("sede");
  const current = path.startsWith("/sedes/");
  const selected = branches.find(b => current
    ? path === "/sedes/" + encodeURIComponent(b.slug)
    : query.length === 1 && query[0] === b.slug);
  if (selected) return <Destination branch={selected} product={product} current={current} />;
  if (!branches.length) return <span>Sin sedes disponibles</span>;
  return (
    <details>
      <summary className="cursor-pointer py-2">Elegir sede para consultar</summary>
      {branches.map(branch => <Destination key={branch.slug} branch={branch} product={product} />)}
    </details>
  );
}

export function DirectContact({ product }: { product?: string }) {
  return <Suspense fallback={<span>Consultando sedes…</span>}><Options product={product} /></Suspense>;
}
