import { CommercialProvider } from "@/shared/components/Commercial";
import { directory, quotationsEnabled } from "@/shared/lib/commercial";
import type { Metadata } from "next";
import { prisma } from "@/shared/lib/prisma";
import { getDefaultSede } from "@/sedes/lib/default-sede";
import { Header } from "@/shared/components/layout/Header";
import { Footer } from "@/shared/components/layout/Footer";

export const metadata: Metadata = {
  title: "Catálogo de Productos | Maderera San Judas Tadeo",
  description:
    "Catálogo oficial de maderas estructurales en tablones, triplays marinos y acabados. Sedes en Talara, Paita y Chiclayo.",
  openGraph: {
    title: "Maderera San Judas Tadeo - Catálogo Corporativo",
    description:
      "Venta de madera nacional e importada de alta calidad para construcción y carpintería en el Norte del Perú.",
    siteName: "Maderera San Judas Tadeo",
    locale: "es_PE",
    type: "website",
    images: [
      {
        url: "https://images.unsplash.com/photo-1472851294608-062f824d29cc?w=1200&q=80",
        alt: "Maderera San Judas Tadeo",
      },
    ],
  },
};

export default async function PublicLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const sedesBD = await prisma.sede.findMany({
    where: { activa: true },
    orderBy: [{ orden: "asc" }, { nombre: "asc" }],
  });

  const sedes = sedesBD.map((s) => ({
    id: s.id,
    nombre: s.nombre,
    slug: s.slug,
    esProximamente: s.esProximamente,
    direccion: s.direccion,
    telefono: s.telefono,
  }));

  const defaultSede = await getDefaultSede();
  const defaultSedeSlug = defaultSede?.slug ?? sedes[0]?.slug ?? "talara";

  const contactosBD = await prisma.contacto.findMany({
    where: { activo: true },
    orderBy: { nombre: "asc" },
  });

  const contactos = contactosBD.map((c) => ({
    nombre: c.nombre,
    whatsapp: c.whatsapp,
  }));

  const redesBD = await prisma.redSocial.findMany({
    where: { activo: true },
    orderBy: [{ orden: "asc" }, { nombre: "asc" }],
  });

  const redes = redesBD.map((r) => ({
    id: r.id,
    nombre: r.nombre,
    url: r.url,
    icono: r.icono,
  }));

  const enabled = quotationsEnabled(process.env.QUOTATIONS_ENABLED);
  const branches = directory(sedes, contactosBD, process.env.SJT_BRANCH_CONTACTS);
  return (
    <CommercialProvider value={{ enabled, branches }}>
      <Header sedes={sedes} contactos={enabled ? contactos : []} defaultSedeSlug={defaultSedeSlug} />
      <div className="flex-grow">{children}</div>
      <Footer sedes={sedes} redes={redes} />
    </CommercialProvider>
  );
}
