/**
 * Keep persisted text byte-for-byte (at the JS string level) when an edit
 * submits that same value. Any changed value must satisfy its new UTF-16 cap.
 */
export function resolveTextUpdate(
  raw: unknown,
  normalized: string | null,
  current: string | null,
  maxUnits: number,
): { ok: true; value: string | null } | { ok: false } {
  if (typeof raw === "string" && raw === current) {
    return { ok: true, value: current };
  }
  if (normalized !== null && normalized.length > maxUnits) return { ok: false };
  return { ok: true, value: normalized };
}
