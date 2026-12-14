export const MAX_VERSION = 2147483647;

export function validVersion(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value > 0 && value <= MAX_VERSION;
}

// Rechazar sustitutos aislados antes de que TextEncoder los convierta a U+FFFD.
export function fitsBcrypt(value: string) {
  return value.length > 0 && value.length <= 72 && !/[\uD800-\uDFFF]/u.test(value)
    && new TextEncoder().encode(value).length <= 72;
}

export function loginEmail(value: unknown) {
  return typeof value === "string" ? value.toLowerCase().trim() : "";
}
