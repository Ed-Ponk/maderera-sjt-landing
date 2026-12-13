import { cache } from "react";
import { prisma } from "./prisma";
import { directory } from "./commercial";

// Deduplicate within a server render. There is no shared cross-request cache.
export const publicDirectory = cache(async () => {
  const rows = await prisma.sede.findMany({
    where: { activa: true },
    orderBy: [{ orden: "asc" }, { nombre: "asc" }],
    select: { id: true, activa: true, nombre: true, slug: true, esProximamente: true,
      direccion: true, contacto: { select: { activo: true, whatsapp: true } } },
  });
  return {
    branches: directory(rows),
    sedes: rows.map(({ id, nombre, slug, esProximamente, direccion }) =>
      ({ id, nombre, slug, esProximamente, direccion })),
  };
});

export const categories = cache(() => prisma.categoria.findMany({
  select: { slug: true, nombre: true, descripcion: true },
  orderBy: [{ orden: "asc" }, { nombre: "asc" }],
}));

export const inventorySelect = {
  where: { sede: { activa: true, esProximamente: false } },
  select: { estado: true, sede: { select: { slug: true } } },
} as const;
