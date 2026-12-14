import { requirePanelAccess } from "@/admin/auth/current-user";
import { prisma } from "@/shared/lib/prisma";
import { ContactoForm } from "./ContactoForm";
import type { ContactoFormValues } from "./schema";

export async function ContactoEditContent({ id }: { id: string }) {
  await requirePanelAccess();
  const contacto = await prisma.contacto.findUnique({ where: { id }, include: { sedes: { select: { nombre: true } } } });

  if (!contacto) return null;

  const initial: ContactoFormValues = {
    nombre: contacto.nombre,
    whatsapp: contacto.whatsapp,
    cargo: contacto.cargo ?? null,
    activo: contacto.activo,
  };

  return <><p>Sedes afectadas por los cambios: {contacto.sedes.map(s => s.nombre).join(", ") || "Ninguna"}</p><ContactoForm initial={initial} contactoId={contacto.id} /></>;
}
