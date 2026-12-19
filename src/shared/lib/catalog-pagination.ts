export const CATALOG_PAGE_SIZE = 24;

export function storedSqliteBoolean(storageType: unknown, value: unknown): boolean {
  if (storageType !== "integer" || typeof value !== "bigint") {
    throw new Error("Invalid catalog boolean storage");
  }
  if (value === BigInt(1)) return true;
  if (value === BigInt(0)) return false;
  throw new Error("Invalid catalog boolean value");
}

export type CatalogSearchValue = string | string[] | undefined;

export interface CatalogSearchParams {
  page?: CatalogSearchValue;
  sede?: CatalogSearchValue;
  madera?: CatalogSearchValue;
  espesorMin?: CatalogSearchValue;
  espesorMax?: CatalogSearchValue;
  anchoMin?: CatalogSearchValue;
  anchoMax?: CatalogSearchValue;
  largoMin?: CatalogSearchValue;
  largoMax?: CatalogSearchValue;
}

export type ParsedPage =
  | { valid: true; page: number; normalize: boolean }
  | { valid: false };

export function catalogOffset(page: number): number | null {
  if (!Number.isSafeInteger(page) || page < 1) return null;
  const offset = (page - 1) * CATALOG_PAGE_SIZE;
  return Number.isSafeInteger(offset) ? offset : null;
}

export function parseCatalogPage(value: CatalogSearchValue): ParsedPage {
  if (value === undefined) return { valid: true, page: 1, normalize: false };
  if (typeof value !== "string" || !/^[1-9][0-9]*$/u.test(value)) return { valid: false };

  const page = Number(value);
  if (!Number.isSafeInteger(page)) return { valid: false };
  return { valid: true, page, normalize: page === 1 };
}

const FILTER_KEYS = ["madera", "espesorMin", "espesorMax", "anchoMin", "anchoMax", "largoMin", "largoMax"] as const;

export function hasCatalogFilters(params: CatalogSearchParams): boolean {
  return FILTER_KEYS.some((key) => {
    const value = params[key];
    return typeof value === "string" && value !== "";
  });
}

export function catalogQuery(params: CatalogSearchParams, page: number): string {
  const query = new URLSearchParams();
  for (const key of FILTER_KEYS) {
    const value = params[key];
    if (typeof value === "string" && value !== "") query.set(key, value);
  }
  const sede = params.sede;
  if (typeof sede === "string" && sede !== "") query.set("sede", sede);
  if (page > 1) query.set("page", String(page));
  return query.toString();
}

export function catalogHref(pathname: string, params: CatalogSearchParams, page: number): string {
  const query = catalogQuery(params, page);
  return query ? `${pathname}?${query}` : pathname;
}

export function catalogCanonicalPath(pathname: string, params: CatalogSearchParams, page: number): string {
  const query = new URLSearchParams();
  for (const key of FILTER_KEYS) {
    const value = params[key];
    if (typeof value === "string" && value !== "") query.set(key, value);
  }
  if (page > 1) query.set("page", String(page));
  const suffix = query.toString();
  return suffix ? `${pathname}?${suffix}` : pathname;
}

export function pageWindow(current: number, total: number): Array<number | "ellipsis"> {
  if (total <= 0) return [];
  if (total <= 7) return Array.from({ length: total }, (_, index) => index + 1);

  const nearby = new Set([1, total]);
  for (let page = Math.max(2, current - 1); page <= Math.min(total - 1, current + 1); page += 1) nearby.add(page);
  const pages = [...nearby].sort((a, b) => a - b);
  const result: Array<number | "ellipsis"> = [];
  for (const page of pages) {
    const previous = result[result.length - 1];
    if (typeof previous === "number" && page - previous > 1) result.push("ellipsis");
    result.push(page);
  }
  return result;
}
