import { PROVINCES, REGIONS, findProvince as findStkProvince } from '../stk/turkey';

// İl listesi ve koordinatlar ortak kaynaktan gelir (features/stk/turkey.js); burada yalnızca haritaya özgü veriler kalır.
export const provinces = PROVINCES.map(({ name, region, lat, lon }) => ({ name, region: REGIONS[region].replace(' Bölgesi', ''), lat, lng: lon }));
export const regions = ['Marmara', 'Ege', 'Akdeniz', 'İç Anadolu', 'Karadeniz', 'Doğu Anadolu', 'Güneydoğu Anadolu'];
export const UNKNOWN_REGION = 'Tanımsız il';

// Şehir alanı serbest metin olduğundan "istanbul", "Istanbul", "İSTANBUL", "Urfa" gibi yazımlar aynı ile eşlenir.
const byName = new Map(provinces.map(item => [item.name, item]));
export const findProvince = city => byName.get(findStkProvince(city)?.name);

/** API'nin şehir satırlarını illere birleştirir; tanınmayan şehirler kaybolmaz. */
export function groupByProvince(cities = []) {
  const result = new Map();
  for (const row of cities) {
    const province = findProvince(row.city);
    const name = province?.name || row.city;
    const item = result.get(name) || { name, region: province?.region || UNKNOWN_REGION, province, total: 0, active: 0, participations: 0 };
    item.total += row.total; item.active += row.active; item.participations += row.participations;
    result.set(name, item);
  }
  return [...result.values()].sort((a, b) => b.total - a.total);
}

export function groupByRegion(items) {
  const result = new Map(regions.map(name => [name, { name, total: 0, active: 0, participations: 0 }]));
  for (const item of items) {
    if (!result.has(item.region)) result.set(item.region, { name: item.region, total: 0, active: 0, participations: 0 });
    const region = result.get(item.region);
    region.total += item.total; region.active += item.active; region.participations += item.participations;
  }
  return [...result.values()];
}
