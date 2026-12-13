"use client";

import React from "react";
import { labels, availability, type Inventory } from "@/shared/lib/commercial";
import dynamic from "next/dynamic";
import { DirectContact, useCommercial } from "@/shared/components/Commercial";


const CartAction = dynamic(() => import("@/cotizacion/components/CartAction"));

interface ProductDetailCTAProps {
  compact?: boolean;
  producto: {
    id: string;
    nombre: string;
    medidasDisplay?: string | null;
  };
  inventory: Inventory;
}

export function ProductDetailCTA({ compact, producto, inventory }: ProductDetailCTAProps) {
  const { enabled, selected } = useCommercial();
  const state = availability(selected, inventory);
  return (
    <div className="w-full">
      {!compact && <p className="mb-2 font-semibold">{labels[state]}</p>}
      {enabled && selected && state !== "SIN_REGISTRO"
        ? <CartAction producto={producto} ctaState={state} className={compact ? undefined : "py-4 text-sm"} />
        : <div className="border-2 border-current px-3 py-1 text-center font-semibold text-primary">
            <DirectContact product={producto.nombre} inventory={inventory} />
          </div>}
    </div>
  );
}
