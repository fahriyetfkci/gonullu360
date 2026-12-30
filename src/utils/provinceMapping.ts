export type ProvinceLookup = { id: number; name: string };

export const normalizeProvinceName = (value: unknown) =>
  String(value ?? '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('tr-TR');

// Şehir adını yalnızca aktif iller listesindeki tekil ve tam eşleşmeyle eşleştirir.
export function resolveProvinceIdFromList(provinces: readonly ProvinceLookup[], city: unknown): number | null {
  const normalized = normalizeProvinceName(city);
  if (!normalized) return null;
  const matches = provinces.filter(province => normalizeProvinceName(province.name) === normalized);
  return matches.length === 1 ? matches[0].id : null;
}
