import { requirePanelAccess } from "@/admin/auth/current-user";
import { prisma } from "@/shared/lib/prisma";
import { SedeForm } from "./SedeForm";
import type { SedeFormValues } from "./schema";
import { effectiveImages } from "@/admin/lib/effective-images";


async function contacts() {
  await requirePanelAccess();
  return prisma.contacto.findMany({
    select: { id: true, nombre: true, whatsapp: true, activo: true },
    orderBy: { nombre: "asc" },
  });
}

export async function NewSedeContent() {
  return <SedeForm contacts={await contacts()} />;
}

export async function SedeEditContent({ id }: { id: string }) {
  const options = await contacts();
  const sede = await prisma.sede.findUnique({
    where: { id },
    include: { imagenes: { orderBy: { orden: "asc" } } },
  });

  if (!sede) return null;

  const initial: SedeFormValues = {
    nombre: sede.nombre,
    direccion: sede.direccion,
    horario: sede.horario,
    contactoId: sede.contactoId,
    telefono: sede.telefono,
    esProximamente: sede.esProximamente,
    activa: sede.activa,
    imagenes: effectiveImages(
      sede.imagenes.map((i) => i.url),
      sede.imagenUrl
    ),
  };

  return <SedeForm contacts={options} initial={initial} sedeId={sede.id} />;
}
