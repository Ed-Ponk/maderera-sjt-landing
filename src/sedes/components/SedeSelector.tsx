"use client";

import { useCommercial } from "@/shared/components/Commercial";
import { useRouter, useSearchParams, usePathname } from "next/navigation";

import { MapPin, ChevronDown } from "lucide-react";
import { SedeOption } from "@/shared/lib/types";

interface SedeSelectorProps {
  sedes: SedeOption[];
  withLabel?: boolean;
  catalogContext?: boolean;
}

export function SedeSelector({ sedes, withLabel = false, catalogContext = false }: SedeSelectorProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { selected } = useCommercial();
  const handleChange = (newSlug: string) => {
    const params = catalogContext ? new URLSearchParams() : new URLSearchParams(searchParams.toString());
    if (catalogContext) {
      for (const key of ["madera", "espesorMin", "espesorMax", "anchoMin", "anchoMax", "largoMin", "largoMax"]) {
        const value = searchParams.get(key);
        if (value) params.set(key, value);
      }
    }
    if (catalogContext) params.delete("page");
    params.set("sede", newSlug);
    const query = params.toString();
    router.push(query ? `${pathname}?${query}` : pathname);
  };

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      {withLabel && (
        <span className="font-mono text-xs uppercase tracking-widest text-on-surface-variant">
          Filtrar por sede
        </span>
      )}
      <div className="flex min-w-0 items-center gap-2">
        <MapPin className="w-5 h-5 text-accent-deep shrink-0" />
        <div className="relative min-w-0 flex-1 sm:flex-none">
          <select
            value={selected?.slug ?? ""}
            onChange={(e) => handleChange(e.target.value)}
            className="min-h-11 w-full max-w-full appearance-none bg-surface-container-lowest border-2 border-outline-variant text-on-surface font-mono text-sm font-semibold py-2 pl-3 pr-9 focus:outline-none focus:border-secondary cursor-pointer transition-colors sm:w-auto"
            aria-label="Seleccionar Sede"
          >
            <option value="" disabled>Elegir sede</option>
            {sedes.map((sede) => (
              <option key={sede.id} value={sede.slug}>
                Sede {sede.nombre} {sede.esProximamente ? "(Próximamente)" : ""}
              </option>
            ))}
          </select>
          <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-on-surface-variant">
            <ChevronDown className="w-4 h-4" />
          </div>
        </div>
      </div>
    </div>
  );
}
