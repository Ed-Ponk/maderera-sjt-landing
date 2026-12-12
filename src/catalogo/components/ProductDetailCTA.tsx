"use client";

import React from "react";
import { resolveCTAState } from "@/cotizacion/components/CTAButton";
import dynamic from "next/dynamic";
import { DirectContact, useCommercial } from "@/shared/components/Commercial";
import { EstadoDisponibilidad } from "@/shared/lib/types";

const CartAction = dynamic(() => import("@/cotizacion/components/CartAction"));

interface ProductDetailCTAProps {
  compact?: boolean;
  producto: {
    id: string;
    nombre: string;
    medidasDisplay?: string | null;
  };
  activeSede: {
    esProximamente: boolean;
  };
  productSedeRelation?: {
    estado: EstadoDisponibilidad;
  };
}

export function ProductDetailCTA({
  compact,
  producto,
  activeSede,
  productSedeRelation,
}: ProductDetailCTAProps) {
  const { enabled } = useCommercial();
  if (!enabled) return (
    <div className="w-full border-2 border-current px-3 py-1 text-center font-semibold text-primary">
      <DirectContact product={producto.nombre} />
    </div>
  );
  return <CartAction producto={producto} ctaState={resolveCTAState(activeSede, productSedeRelation)}
    className={compact ? undefined : "py-4 text-sm"} />;
}
