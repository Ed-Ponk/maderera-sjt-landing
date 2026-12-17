"use client";

import { BranchLink as Link } from "@/shared/components/Commercial";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import dynamic from "next/dynamic";
import { useCommercial } from "@/shared/components/Commercial";

import { cn } from "@/shared/lib/utils";
import logoImg from "@/../public/images/logo_maderera_san_judas_tadeo.png";

const QuotationCart = dynamic(() => import("@/cotizacion/components/QuotationCart").then(m => m.QuotationCart));

export function Header() {
  const { enabled } = useCommercial();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setMenuOpen(false);
      menuButtonRef.current?.focus();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [menuOpen]);

  const navLinks = [
    { href: "/", label: "Inicio", exact: true },
    { href: "/nosotros", label: "Nosotros", exact: false },
    { href: "/catalogo", label: "Productos", exact: false },
    { href: "/sedes", label: "Sedes", exact: false },
  ];

  const isActive = (href: string, exact: boolean) => {
    if (exact) return pathname === href;
    return pathname.startsWith(href);
  };

  return (
    <header className="sticky top-0 z-40 bg-surface-container-lowest border-b-2 border-outline-variant">
      <div className="max-w-container-max mx-auto px-gutter flex justify-between items-center h-20">
        <Link href="/" className="h-16 flex items-center gap-3 py-1" aria-label="Maderera San Judas Tadeo - Inicio">
          <Image
            src={logoImg}
            alt="Logo Maderera San Judas Tadeo"
            width={300}
            height={100}
            className="h-12 md:h-14 w-auto object-contain"
            priority
          />
        </Link>

        {/* Desktop Navigation Links */}
        <nav aria-label="Navegación principal" className="hidden lg:block">
          <ul className="flex gap-7 items-center h-full">
            {navLinks.map((link) => (
              <li key={link.href} className="h-full flex items-center">
                <Link
                  href={link.href}
                  aria-current={isActive(link.href, link.exact) ? "page" : undefined}
                  className={cn(
                    "font-display text-lg uppercase tracking-wide transition-colors",
                    isActive(link.href, link.exact)
                      ? "text-primary border-b-[3px] border-secondary pb-1"
                      : "text-on-surface-variant hover:text-primary"
                  )}
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        {/* Actions */}
        <div className="flex gap-3 items-center">
          {enabled && <QuotationCart />}
          <button
            ref={menuButtonRef}
            onClick={() => setMenuOpen((v) => !v)}
            className="lg:hidden min-h-11 min-w-11 p-3 rounded-lg border-2 border-outline-variant text-primary hover:border-secondary transition-colors"
            aria-label={menuOpen ? "Cerrar menú" : "Abrir menú"}
            aria-expanded={menuOpen}
          >
            {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Menu */}
      {menuOpen && (
        <nav aria-label="Navegación principal" className="lg:hidden border-t-2 border-outline-variant bg-surface-container-lowest">
          <ul className="max-w-container-max mx-auto px-gutter py-4 flex flex-col gap-1">
            {navLinks.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  onClick={() => setMenuOpen(false)}
                  className={cn(
                    "block font-display text-xl uppercase tracking-wide py-2.5 border-b border-outline-variant/60",
                    isActive(link.href, link.exact)
                      ? "text-accent-deep"
                      : "text-on-surface-variant hover:text-primary"
                  )}
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </header>
  );
}
