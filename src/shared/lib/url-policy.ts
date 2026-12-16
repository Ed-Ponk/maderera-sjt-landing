const CONTROL = /[\u0000-\u001f\u007f]/u;
const WHITESPACE = /\s/u;
const INVALID_PERCENT = /%(?![\da-f]{2})/iu;
const ENCODED_CONTROL = /%(?:0[\da-f]|1[\da-f]|7f)/iu;

const REMOTE_IMAGE_HOSTS = new Set([
  "images.unsplash.com",
  "lh3.googleusercontent.com",
]);

function parsedHttpsUrl(value: unknown): URL | null {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.length > 2048 ||
    value !== value.trim() ||
    CONTROL.test(value) ||
    WHITESPACE.test(value) ||
    value.includes("\\") ||
    INVALID_PERCENT.test(value) ||
    ENCODED_CONTROL.test(value)
  ) return null;

  try {
    const url = new URL(value);
    const normalized = new URL(url.href);
    if (
      url.protocol !== "https:" ||
      !url.hostname ||
      url.username !== "" ||
      url.password !== "" ||
      url.port !== "" ||
      normalized.protocol !== "https:" ||
      normalized.username !== "" ||
      normalized.password !== "" ||
      normalized.port !== "" ||
      normalized.href.length > 2048
    ) return null;
    return url;
  } catch {
    return null;
  }
}

export function isSafeSocialUrl(value: unknown): value is string {
  return parsedHttpsUrl(value) !== null;
}

export function isApprovedRemoteImage(value: unknown): boolean {
  const url = parsedHttpsUrl(value);
  return url !== null && REMOTE_IMAGE_HOSTS.has(url.hostname.toLowerCase()) && url.pathname.startsWith("/");
}

/** Accepts only unambiguous same-origin paths inside the administrative route space. */
export function safeAdminRedirectPath(value: unknown): string | null {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.length > 2048 ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\") ||
    CONTROL.test(value)
  ) return null;

  const delimiter = value.search(/[?#]/u);
  const pathname = delimiter < 0 ? value : value.slice(0, delimiter);
  if (!pathname.startsWith("/admin") || pathname.includes("//") || pathname.includes("%")) return null;
  const segments = pathname.split("/").slice(1);
  if (segments[0] !== "admin" || segments.some(segment => segment === "." || segment === "..")) return null;

  try {
    const url = new URL(value, "https://sjt.invalid");
    if (url.origin !== "https://sjt.invalid" || !(url.pathname === "/admin" || url.pathname.startsWith("/admin/"))) {
      return null;
    }
    return url.pathname + url.search + url.hash;
  } catch {
    return null;
  }
}
