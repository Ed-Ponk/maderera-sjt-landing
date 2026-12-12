export function quotationsEnabled(value: string | undefined) {
  return value === "true";
}

export function normalizeMobile(raw: string) {
  const digits = raw.trim().replace(/[ -]/g, "");
  return /^(?:\+?51)?9\d{8}$/.test(digits) ? "51" + digits.slice(-9) : null;
}

export type Branch = { slug: string; nombre: string; mobile: string | null };

// Only explicit active Sede.id / Contacto.id pairs. Never infer from phone or order.
export function directory(
  branches: { id: string; nombre: string; slug: string; esProximamente: boolean }[],
  contacts: { id: string; whatsapp: string }[],
  config?: string,
): Branch[] {
  const assignments = new Map<string, string>();
  try {
    const pairs: unknown = JSON.parse(config ?? "[]");
    if (!Array.isArray(pairs)) throw new Error();
    for (const pair of pairs) {
      if (!Array.isArray(pair) || pair.length !== 2 ||
          !pair.every(id => typeof id === "string" && id.trim()) ||
          assignments.has(pair[0])) throw new Error();
      assignments.set(pair[0], pair[1]);
    }
  } catch {
    assignments.clear();
  }
  return branches.map(({ id, slug, nombre, esProximamente }) => {
    const contact = contacts.find(c => c.id === assignments.get(id));
    return { slug, nombre, mobile: contact && !esProximamente ? normalizeMobile(contact.whatsapp) : null };
  });
}

export function inquiry(branch?: Branch, product?: string) {
  if (!branch?.mobile || !branch.nombre.trim()) return null;
  const number = normalizeMobile(branch.mobile);
  if (!number) return null;
  const request = product
    ? `Estoy interesado en ${product} y quisiera consultar su precio y disponibilidad`
    : "Quisiera recibir información sobre sus productos y atención comercial";
  const message = `Hola, Maderera San Judas Tadeo. ${request} en la sede ${branch.nombre}. Gracias.`;
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}
