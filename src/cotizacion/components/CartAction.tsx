"use client";

import { useCartStore } from "../store/useCartStore";
import { CTAButton, type CTAState } from "./CTAButton";

export default function CartAction({ producto, ctaState, className }: {
  producto: { id: string; nombre: string; medidasDisplay?: string | null };
  ctaState: CTAState;
  className?: string;
}) {
  const addItem = useCartStore(state => state.addItem);
  return <CTAButton ctaState={ctaState} className={className} onAddToCart={() => addItem({
    productoId: producto.id,
    productoNombre: producto.nombre,
    medidasDisplay: producto.medidasDisplay,
  })} />;
}
