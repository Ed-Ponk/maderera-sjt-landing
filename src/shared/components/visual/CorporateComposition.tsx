interface CorporateCompositionProps {
  className?: string;
  variant: "home" | "about" | "details";
}

/** Typographic brand composition; all lettering is decorative and duplicated by nearby content. */
export function CorporateComposition({ className = "", variant }: CorporateCompositionProps) {
  return (
    <div
      data-company-composition={variant}
      aria-hidden="true"
      className={`relative flex min-h-[24rem] flex-col justify-between overflow-hidden border-2 border-outline-variant bg-primary p-6 text-on-primary shadow-plate-lg sm:p-10 ${className}`}
    >
      <div className="flex items-center justify-between border-b border-on-primary/40 pb-3 font-mono text-xs uppercase tracking-[0.2em] text-on-primary-container">
        <span>Maderera San Judas Tadeo</span>
        <span>{variant === "details" ? "Características" : "Catálogo"}</span>
      </div>
      <div className="relative z-10 py-8 font-display uppercase leading-[0.78] tracking-wide">
        {variant === "details" ? (
          <>
            <span className="block text-5xl sm:text-6xl md:text-7xl">Medidas</span>
            <span className="my-3 block pl-8 text-3xl text-secondary sm:pl-14 sm:text-4xl">+</span>
            <span className="block text-5xl text-on-primary-container sm:text-6xl md:text-7xl">Disponibilidad</span>
          </>
        ) : (
          <>
            <span className="block text-5xl sm:text-6xl md:text-7xl">Madera</span>
            <span className="my-3 block pl-8 text-3xl text-secondary sm:pl-14 sm:text-4xl">+</span>
            <span className="block text-5xl text-on-primary-container sm:text-6xl md:text-7xl">Triplay</span>
          </>
        )}
      </div>
      <div className="grid grid-cols-6 gap-2 border-t border-on-primary/40 pt-4" aria-hidden="true">
        {["h-8", "h-12", "h-10", "h-16", "h-12", "h-8"].map((height, index) => (
          <span
            key={index}
            className={`${height} block border border-outline-variant/70 ${index % 2 ? "bg-primary-container" : "bg-primary-container/70"}`}
          />
        ))}
      </div>
      <span className="absolute -bottom-16 -right-12 h-56 w-56 rotate-12 border-[24px] border-secondary/20" />
    </div>
  );
}
