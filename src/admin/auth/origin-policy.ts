const CONTROL_OR_SPACE = /[\u0000-\u0020\u007f\\]/u;

/** Checks one serialized browser Origin against one configured application origin. */
export function isAllowedRequestOrigin(value: string | null, allowedOrigin: string): boolean {
  if (!value || value === "null" || value.includes(",") || value.includes("%") || CONTROL_OR_SPACE.test(value)) return false;
  if (/[^!-~]|@|:$/u.test(value) || !/^https?:\/\/[^/?#]+$/iu.test(value)) return false;

  try {
    const candidate = new URL(value);
    const allowed = new URL(allowedOrigin);
    const port = /:(\d+)$/u.exec(value.slice(value.indexOf("://") + 3))?.[1];
    if (
      !["http:", "https:"].includes(candidate.protocol) ||
      candidate.username ||
      candidate.password ||
      candidate.pathname !== "/" ||
      candidate.search ||
      candidate.hash ||
      !["http:", "https:"].includes(allowed.protocol) ||
      allowed.username ||
      allowed.password ||
      allowed.pathname !== "/" ||
      allowed.search ||
      allowed.hash
    ) return false;
    if (port !== undefined && String(Number(port)) !== port) return false;

    // URL.origin canonicalizes host case and the standard port; non-standard
    // ports remain part of origin and therefore cannot match.
    const serialized = value.toLowerCase();
    return candidate.origin === allowed.origin && (
      serialized === allowed.origin ||
      (!allowed.port && serialized === allowed.origin + (allowed.protocol === "https:" ? ":443" : ":80"))
    );
  } catch {
    return false;
  }
}
