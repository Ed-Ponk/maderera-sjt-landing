import { DirectContact } from "@/shared/components/Commercial";
import type { Metadata } from "next";
import Image from "next/image";
import {
  Layers,
  Handshake,
  Ruler,
  Headset,
  Store,
} from "lucide-react";
import { getContentImages } from "@/admin/content/content";
import { isExternalImage } from "@/admin/lib/image-reference";
import { publicDisplayImage } from "@/shared/lib/public-image";
import { CorporateComposition } from "@/shared/components/visual/CorporateComposition";

export const metadata: Metadata = {
  title: "Nosotros y Servicios | Maderera San Judas Tadeo",
  description:
    "Conoce nuestra historia, valores y servicios de valor añadido. Somos el referente regional en maderas nacionales e importadas en el norte del Perú.",
  openGraph: {
    title: "Nosotros y Servicios | Maderera San Judas Tadeo",
    description:
      "Forjando calidad, construyendo confianza. Desde el corazón del bosque hasta su proyecto.",
    url: "/nosotros",
    siteName: "Maderera San Judas Tadeo",
    locale: "es_PE",
    type: "website",
    images: [
      {
        url: "https://images.unsplash.com/photo-1504307651254-35680f356dfd?w=1200&q=80",
        alt: "Aserradero Maderera San Judas Tadeo",
      },
    ],
  },
};

const VALUES = [
  {
    icon: Layers,
    title: "Madera y triplay",
    desc: "Comercializamos productos de madera y triplay para distintos proyectos.",
  },
  {
    icon: Ruler,
    title: "Características de producto",
    desc: "Consulta en el catálogo las medidas y características registradas para cada producto.",
  },
  {
    icon: Handshake,
    title: "Atención comercial",
    desc: "Elige una sede y comunícate por el canal de atención disponible.",
  },
];

const SERVICES = [
  {
    icon: Layers,
    title: "Catálogo",
    desc: "Explora los productos incluidos en el catálogo.",
  },
  {
    icon: Ruler,
    title: "Características",
    desc: "Revisa las medidas y los detalles publicados en cada ficha de producto.",
  },
  {
    icon: Store,
    title: "Disponibilidad por sede",
    desc: "Consulta el estado indicado para cada producto en cada sede.",
  },
  {
    icon: Headset,
    title: "Atención comercial",
    desc: "Elige una sede para iniciar una consulta por el canal comercial disponible.",
  },
];



export default async function NosotrosPage() {
  const content = await getContentImages();
  const imagenPrincipal = publicDisplayImage(content["nosotros_imagen_1"], "contenido");
  const imagenHistoria = publicDisplayImage(content["nosotros_imagen_2"], "contenido");

  return (
    <main id="main-content" tabIndex={-1} className="min-w-0">
      {/* Hero */}
      <section className="max-w-container-max mx-auto px-gutter py-16 md:py-24">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          <div>
            <h1 className="font-display text-4xl sm:text-5xl md:text-7xl leading-[0.95] tracking-wide text-primary">
              Maderera San Judas Tadeo
            </h1>
            <p className="mt-8 text-lg text-on-surface-variant leading-relaxed max-w-xl">
              Maderera San Judas Tadeo es una empresa dedicada a la comercialización
              de madera y triplay, orientada a atender las necesidades de sus
              clientes en diferentes proyectos.
            </p>
          </div>
          {imagenPrincipal ? (
            <div className="relative min-w-0 h-[420px] lg:h-[560px] overflow-hidden border-2 border-outline-variant shadow-plate-lg">
              <Image src={imagenPrincipal} unoptimized={isExternalImage(imagenPrincipal)} alt="" aria-hidden="true" fill
                priority sizes="(max-width: 1024px) 100vw, 50vw" className="object-cover" />
            </div>
          ) : (
            <CorporateComposition variant="about" className="h-[420px] lg:h-[560px]" />
          )}
        </div>
      </section>

      {/* Historia */}
      <section className="bg-surface-container-low border-y-2 border-outline-variant">
        <div className="max-w-container-max mx-auto px-gutter py-16 md:py-24 grid grid-cols-1 md:grid-cols-12 gap-12 items-center">
          <div className="md:col-span-5">
            {imagenHistoria ? (
              <div className="relative h-[420px] md:h-[620px] border-2 border-outline-variant shadow-plate-lg overflow-hidden">
                <Image src={imagenHistoria} unoptimized={isExternalImage(imagenHistoria)} alt="" aria-hidden="true" fill
                  sizes="(max-width: 768px) 100vw, 50vw" className="object-cover" />
              </div>
            ) : (
              <CorporateComposition variant="details" className="h-[420px] md:h-[620px]" />
            )}
          </div>
          <div className="md:col-span-6 md:col-start-7">
            <h2 className="font-display text-4xl md:text-6xl uppercase tracking-wide text-primary leading-[0.95]">
              Información para tus proyectos
            </h2>
            <div className="mt-8 space-y-6 text-base text-on-surface-variant leading-relaxed">
              <p>
                Brindamos información sobre las características, medidas y
                disponibilidad de nuestros productos mediante nuestros canales
                de atención comercial.
              </p>
              <p>
                Nuestro propósito es facilitar la elección de materiales mediante
                una comunicación clara y una atención cercana.
              </p>
              <p>
                Te invitamos a conocer nuestro catálogo y contactar con la sede
                de tu preferencia.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Valores — Hoja de control */}
      <section className="max-w-container-max mx-auto px-gutter py-16 md:py-24">
        <h2 className="font-display text-4xl md:text-6xl uppercase tracking-wide text-primary">
          Qué puedes consultar
        </h2>
        <div className="mt-12 border-t-2 border-primary">
          {VALUES.map((v, i) => {
            const Icon = v.icon;
            return (
              <div
                key={v.title}
                className="grid grid-cols-1 md:grid-cols-12 gap-4 md:gap-8 items-start py-8 border-b border-outline-variant"
              >
                <div className="md:col-span-2 flex items-center gap-4">
                  <span className="w-12 h-12 shrink-0 bg-secondary flex items-center justify-center">
                    <Icon className="w-6 h-6 text-on-secondary" strokeWidth={1.75} />
                  </span>
                  <span className="font-mono text-accent-deep text-xs uppercase tracking-widest">
                    Control {["A", "B", "C"][i]}
                  </span>
                </div>
                <h3 className="md:col-span-4 font-display text-3xl uppercase tracking-wide text-primary">
                  {v.title}
                </h3>
                <p className="md:col-span-6 text-on-surface-variant leading-relaxed text-sm">
                  {v.desc}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Servicios — Plano de capacidades */}
      <section className="bg-primary text-on-primary">
        <div className="max-w-container-max mx-auto px-gutter py-16 md:py-24">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 border-b-2 border-primary-container pb-8">
            <div>
              <h2 className="font-display text-4xl md:text-6xl uppercase tracking-wide text-on-primary">
                Productos y atención comercial
              </h2>
            </div>
            <p className="text-on-primary-container text-sm max-w-md leading-relaxed">
              Explora el catálogo, revisa la información publicada y contacta
              con la sede de tu preferencia.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 md:grid-cols-2 gap-px bg-primary-container">
            {SERVICES.map((s) => {
              const Icon = s.icon;
              return (
                <div key={s.title} className="bg-primary p-8 flex flex-col gap-4">
                  <span className="w-14 h-14 bg-secondary flex items-center justify-center">
                    <Icon className="w-7 h-7 text-on-secondary" strokeWidth={1.75} />
                  </span>
                  <h3 className="font-display text-3xl uppercase tracking-wide text-on-primary">
                    {s.title}
                  </h3>
                  <p className="text-on-primary-container text-sm leading-relaxed">
                    {s.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Contacto */}
      <section aria-labelledby="atencion-comercial" className="max-w-container-max mx-auto px-gutter py-16 md:py-24">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 border-2 border-outline-variant bg-surface-container-lowest shadow-plate">
          <div className="min-w-0 p-6 sm:p-8 md:p-12 flex flex-col justify-center">
            <h2 id="atencion-comercial" className="font-display text-4xl md:text-6xl uppercase tracking-wide text-primary">
              Atención comercial
            </h2>
            <p className="mt-6 text-on-surface-variant leading-relaxed text-base">
              Elige una sede para consultar por WhatsApp. La consulta se abrirá para que la revises y la envíes; esta página no recopila tus datos.
            </p>
          </div>
          <div className="min-w-0 p-6 sm:p-8 md:p-12 bg-surface-container-low lg:border-l-2 border-outline-variant flex flex-col justify-center gap-4">
            <h3 className="font-display text-2xl uppercase tracking-wide text-primary">Consultar por sede</h3>
            <DirectContact />
          </div>
        </div>
      </section>
    </main>
  );
}
