import type { EstadoDisponibilidad } from "./types";

export function quotationsEnabled(value: string | undefined) {
  return value === "true";
}

export function normalizeMobile(raw: string) {
  const digits = raw.trim().replace(/[ -]/g, "");
  return /^(?:\+?51)?9\d{8}$/.test(digits) ? "51" + digits.slice(-9) : null;
}

export type Branch = { slug: string; nombre: string; esProximamente: boolean; mobile: string | null };
type Row = Omit<Branch, "mobile"> & {
  activa: boolean;
  contacto: { activo: boolean; whatsapp: string } | null;
};

export function directory(rows: Row[]): Branch[] {
  return rows.filter(row => row.activa).map(({ slug, nombre, esProximamente, contacto }) => ({
    slug, nombre, esProximamente,
    mobile: !esProximamente && contacto?.activo ? normalizeMobile(contacto.whatsapp) : null,
  }));
}

export const preferenceKey = "sjt-sede-v1";

export function resolveBranch(branches: Branch[], explicit: string[], preferred?: string) {
  if (explicit.length > 1) return undefined;
  return branches.find(b => b.slug === (explicit[0] ?? preferred) && (explicit.length || !b.esProximamente));
}

export type Availability = EstadoDisponibilidad | "SIN_REGISTRO" | "PROXIMAMENTE";
export type Inventory = { slug: string; estado: EstadoDisponibilidad }[];
export function availability(branch: Branch | undefined, rows: Inventory): Availability {
  if (branch?.esProximamente) return "PROXIMAMENTE";
  return rows.find(row => row.slug === branch?.slug)?.estado ?? "SIN_REGISTRO";
}

export const labels = {
  DISPONIBLE: "Disponible",
  A_PEDIDO: "Disponible bajo pedido",
  NO_DISPONIBLE: "No disponible en esta sede",
  SIN_REGISTRO: "Disponibilidad por confirmar",
  PROXIMAMENTE: "Próximamente",
};

export const intent = {
  DISPONIBLE: "Consultar precio y disponibilidad",
  A_PEDIDO: "Consultar condiciones de pedido",
  NO_DISPONIBLE: "Consultar alternativas",
  SIN_REGISTRO: "Consultar disponibilidad",
  PROXIMAMENTE: "Próximamente",
};

export function inquiry(branch?: Branch, product?: string, state: Availability = "SIN_REGISTRO") {
  if (!branch?.mobile || branch.esProximamente || state === "PROXIMAMENTE" || !branch.nombre.trim()) return null;
  const number = normalizeMobile(branch.mobile);
  if (!number) return null;
  const request = product
    ? `Estoy interesado en ${product}. Quisiera ${intent[state].toLowerCase()}`
    : "Quisiera recibir información sobre sus productos y atención comercial";
  const message = `Hola, Maderera San Judas Tadeo. ${request} en la sede ${branch.nombre}. Gracias.`;
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}

// Millimetres. Reject malformed ranges as a unit instead of querying with NaN.
export function dimensions(min: unknown, max: unknown) {
  function parse(v: unknown) {
    if (v === undefined || v === "") return undefined;
    if (typeof v !== "string" || !/^\d+(?:\.\d+)?$/.test(v)) return null;
    const mm = Number(v);
    return mm > 0 && mm <= 1_000_000 ? mm : null;
  }
  const gte = parse(min), lte = parse(max);
  if (gte === null || lte === null || (gte && lte && gte > lte)) return null;
  return gte || lte ? { gte, lte } : undefined;
}
