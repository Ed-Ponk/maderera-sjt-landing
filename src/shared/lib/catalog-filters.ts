export type SearchValue = string | string[] | undefined;

export function singleSearchValue(value: SearchValue): { valid: true; value: string | undefined } | { valid: false } {
  if (Array.isArray(value)) return { valid: false };
  return { valid: true, value };
}

export function validWoodFilter(value: string | undefined, maxUnits = 150) {
  if (value === undefined || value === "") return true;
  return value.length <= maxUnits && !/[\u0000-\u001f\u007f]/u.test(value);
}
