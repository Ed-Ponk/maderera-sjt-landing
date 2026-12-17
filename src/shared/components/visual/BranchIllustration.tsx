import { MapPin, Store } from "lucide-react";

interface BranchIllustrationProps {
  className?: string;
}

/** Informational location motif, with no invented map, coordinates, or photograph. */
export function BranchIllustration({ className = "" }: BranchIllustrationProps) {
  return (
    <div
      data-branch-illustration="true"
      aria-hidden="true"
      className={`relative grid place-items-center overflow-hidden bg-surface-container-low ${className}`}
    >
      <div className="absolute inset-0 opacity-70" aria-hidden="true">
        <span className="absolute left-1/4 top-0 h-full border-l border-dashed border-outline-variant" />
        <span className="absolute left-1/2 top-0 h-full border-l border-dashed border-outline-variant" />
        <span className="absolute left-3/4 top-0 h-full border-l border-dashed border-outline-variant" />
        <span className="absolute left-0 top-1/3 w-full border-t border-dashed border-outline-variant" />
        <span className="absolute left-0 top-2/3 w-full border-t border-dashed border-outline-variant" />
      </div>
      <div className="relative flex flex-col items-center gap-3 bg-surface-container-lowest px-5 py-4 text-center shadow-plate">
        <div className="flex items-center gap-3 text-primary">
          <Store className="h-7 w-7" strokeWidth={1.5} />
          <MapPin className="h-7 w-7 text-secondary" strokeWidth={1.75} />
        </div>
        <span className="font-mono text-xs font-bold uppercase tracking-[0.18em] text-on-surface">
          Información de sede
        </span>
      </div>
    </div>
  );
}
