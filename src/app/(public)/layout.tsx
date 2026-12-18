import { CommercialProvider } from "@/shared/components/Commercial";
import { cookies } from "next/headers";
import { preferenceKey, quotationsEnabled } from "@/shared/lib/commercial";
import { prisma } from "@/shared/lib/prisma";
import { publicDirectory, categories } from "@/shared/lib/directory";
import { Header } from "@/shared/components/layout/Header";
import { Footer } from "@/shared/components/layout/Footer";

export default async function PublicLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const { sedes, branches } = await publicDirectory();
  const lines = await categories();
  const preferred = (await cookies()).get(preferenceKey)?.value;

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

  return (
    <CommercialProvider preferred={branches.find(b => b.slug === preferred)?.slug} value={{ enabled, branches }}>
      <a
        href="#main-content"
        className="sr-only fixed left-3 top-3 z-50 bg-surface-container-lowest px-4 py-3 font-semibold text-on-surface focus:not-sr-only focus-visible:outline"
      >
        Saltar al contenido principal
      </a>
      <Header />
      <div className="flex-grow overflow-x-clip">{children}</div>
      <Footer categories={lines} sedes={sedes} redes={redes} />
    </CommercialProvider>
  );
}
