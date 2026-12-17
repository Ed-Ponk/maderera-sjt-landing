export type MaterialIllustrationKind = "timber" | "plywood" | "generic";

export function materialKindForCategorySlug(slug: string): MaterialIllustrationKind {
  if (slug === "maderas-en-tablones") return "timber";
  if (slug === "triplays-y-procesados") return "plywood";
  return "generic";
}

interface MaterialIllustrationProps {
  kind?: MaterialIllustrationKind;
  className?: string;
}

/** Geometric, decorative material motif; it does not represent a specific product or photograph. */
export function MaterialIllustration({
  kind = "generic",
  className,
}: MaterialIllustrationProps) {
  return (
    <svg
      viewBox="0 0 800 450"
      preserveAspectRatio="xMidYMid slice"
      data-material-illustration={kind}
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <rect width="800" height="450" fill="#efe1c3" />
      <path d="M0 350H800M0 382H800" stroke="#c8b794" strokeWidth="2" />
      <path d="M64 0V450M736 0V450" stroke="#c8b794" strokeWidth="2" strokeDasharray="8 12" />
      {kind === "timber" ? (
        <g stroke="#453928" strokeWidth="3" strokeLinejoin="round">
          <path d="M144 286l382-86 129 34-383 88z" fill="#d2be90" />
          <path d="M144 286v32l128 38v-34z" fill="#b69d6d" />
          <path d="M272 360l383-88v-38l-383 88z" fill="#e2cf9c" />
          <path d="M192 220l302-68 126 34-302 70z" fill="#e2cf9c" />
          <path d="M192 220v34l126 38v-36z" fill="#b69d6d" />
          <path d="M318 292l302-70v-36l-302 70z" fill="#d2be90" />
          <path d="M246 158l211-48 126 35-211 49z" fill="#d2be90" />
          <path d="M246 158v34l126 36v-34z" fill="#b69d6d" />
          <path d="M372 228l211-49v-34l-211 49z" fill="#e2cf9c" />
          <path d="M180 304l48-11M321 344l48-11M228 236l42-10M360 274l42-10" stroke="#7a5230" />
        </g>
      ) : kind === "plywood" ? (
        <g stroke="#453928" strokeWidth="3" strokeLinejoin="round">
          <path d="M172 300l330-116 160 42-331 121z" fill="#d2be90" />
          <path d="M172 300v28l159 46v-27z" fill="#b69d6d" />
          <path d="M331 374l331-121v-27l-331 120z" fill="#e2cf9c" />
          <path d="M218 240l284-101 160 42-284 103z" fill="#e2cf9c" />
          <path d="M218 240v27l160 45v-28z" fill="#b69d6d" />
          <path d="M378 312l284-103v-28L378 282z" fill="#d2be90" />
          <path d="M266 180l236-84 160 43-236 84z" fill="#d2be90" />
          <path d="M266 180v28l160 43v-28z" fill="#b69d6d" />
          <path d="M426 251l236-85v-27l-236 84z" fill="#e2cf9c" />
          <path d="M287 188l106-38M287 198l106-38M287 208l106-38" stroke="#7a5230" strokeWidth="2" />
        </g>
      ) : (
        <g stroke="#453928" strokeWidth="3" strokeLinejoin="round">
          <path d="M186 293l268-112 161 42-268 115z" fill="#d2be90" />
          <path d="M186 293v31l161 45v-31z" fill="#b69d6d" />
          <path d="M347 369l268-115v-31L347 338z" fill="#e2cf9c" />
          <path d="M249 231l205-86 161 42-205 88z" fill="#e2cf9c" />
          <path d="M249 231v31l161 44v-31z" fill="#b69d6d" />
          <path d="M410 306l205-88v-31l-205 87z" fill="#d2be90" />
          <circle cx="170" cy="115" r="7" fill="#e05e16" stroke="none" />
          <path d="M190 115h170M510 110h112M560 125h62" stroke="#8d7a5a" strokeWidth="4" />
        </g>
      )}
    </svg>
  );
}
