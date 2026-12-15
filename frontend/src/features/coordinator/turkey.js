// [il, bölge, enlem, boylam]
const rows = [
  ['Adana', 'Akdeniz', 37, 35.32], ['Adıyaman', 'Güneydoğu Anadolu', 37.76, 38.28], ['Afyonkarahisar', 'Ege', 38.76, 30.54],
  ['Ağrı', 'Doğu Anadolu', 39.72, 43.05], ['Amasya', 'Karadeniz', 40.65, 35.83], ['Ankara', 'İç Anadolu', 39.93, 32.86],
  ['Antalya', 'Akdeniz', 36.89, 30.71], ['Artvin', 'Karadeniz', 41.18, 41.82], ['Aydın', 'Ege', 37.84, 27.85],
  ['Balıkesir', 'Marmara', 39.65, 27.88], ['Bilecik', 'Marmara', 40.14, 29.98], ['Bingöl', 'Doğu Anadolu', 38.88, 40.5],
  ['Bitlis', 'Doğu Anadolu', 38.4, 42.11], ['Bolu', 'Karadeniz', 40.74, 31.61], ['Burdur', 'Akdeniz', 37.72, 30.29],
  ['Bursa', 'Marmara', 40.19, 29.06], ['Çanakkale', 'Marmara', 40.15, 26.41], ['Çankırı', 'İç Anadolu', 40.6, 33.62],
  ['Çorum', 'Karadeniz', 40.55, 34.95], ['Denizli', 'Ege', 37.78, 29.09], ['Diyarbakır', 'Güneydoğu Anadolu', 37.91, 40.24],
  ['Edirne', 'Marmara', 41.68, 26.56], ['Elazığ', 'Doğu Anadolu', 38.67, 39.22], ['Erzincan', 'Doğu Anadolu', 39.75, 39.49],
  ['Erzurum', 'Doğu Anadolu', 39.9, 41.27], ['Eskişehir', 'İç Anadolu', 39.78, 30.52], ['Gaziantep', 'Güneydoğu Anadolu', 37.07, 37.38],
  ['Giresun', 'Karadeniz', 40.91, 38.39], ['Gümüşhane', 'Karadeniz', 40.46, 39.48], ['Hakkari', 'Doğu Anadolu', 37.58, 43.74],
  ['Hatay', 'Akdeniz', 36.2, 36.16], ['Isparta', 'Akdeniz', 37.76, 30.55], ['Mersin', 'Akdeniz', 36.81, 34.64],
  ['İstanbul', 'Marmara', 41.01, 28.98], ['İzmir', 'Ege', 38.42, 27.14], ['Kars', 'Doğu Anadolu', 40.6, 43.1],
  ['Kastamonu', 'Karadeniz', 41.38, 33.78], ['Kayseri', 'İç Anadolu', 38.73, 35.49], ['Kırklareli', 'Marmara', 41.73, 27.22],
  ['Kırşehir', 'İç Anadolu', 39.15, 34.16], ['Kocaeli', 'Marmara', 40.77, 29.92], ['Konya', 'İç Anadolu', 37.87, 32.48],
  ['Kütahya', 'Ege', 39.42, 29.98], ['Malatya', 'Doğu Anadolu', 38.35, 38.31], ['Manisa', 'Ege', 38.61, 27.43],
  ['Kahramanmaraş', 'Akdeniz', 37.58, 36.94], ['Mardin', 'Güneydoğu Anadolu', 37.31, 40.74], ['Muğla', 'Ege', 37.22, 28.36],
  ['Muş', 'Doğu Anadolu', 38.74, 41.49], ['Nevşehir', 'İç Anadolu', 38.62, 34.71], ['Niğde', 'İç Anadolu', 37.97, 34.68],
  ['Ordu', 'Karadeniz', 40.98, 37.88], ['Rize', 'Karadeniz', 41.02, 40.52], ['Sakarya', 'Marmara', 40.69, 30.44],
  ['Samsun', 'Karadeniz', 41.29, 36.33], ['Siirt', 'Güneydoğu Anadolu', 37.93, 41.94], ['Sinop', 'Karadeniz', 42.03, 35.15],
  ['Sivas', 'İç Anadolu', 39.75, 37.02], ['Tekirdağ', 'Marmara', 40.98, 27.51], ['Tokat', 'Karadeniz', 40.31, 36.55],
  ['Trabzon', 'Karadeniz', 41, 39.72], ['Tunceli', 'Doğu Anadolu', 39.11, 39.55], ['Şanlıurfa', 'Güneydoğu Anadolu', 37.16, 38.79],
  ['Uşak', 'Ege', 38.68, 29.41], ['Van', 'Doğu Anadolu', 38.49, 43.38], ['Yozgat', 'İç Anadolu', 39.82, 34.81],
  ['Zonguldak', 'Karadeniz', 41.45, 31.79], ['Aksaray', 'İç Anadolu', 38.37, 34.03], ['Bayburt', 'Karadeniz', 40.26, 40.23],
  ['Karaman', 'İç Anadolu', 37.18, 33.22], ['Kırıkkale', 'İç Anadolu', 39.85, 33.51], ['Batman', 'Güneydoğu Anadolu', 37.88, 41.13],
  ['Şırnak', 'Güneydoğu Anadolu', 37.52, 42.46], ['Bartın', 'Karadeniz', 41.63, 32.34], ['Ardahan', 'Doğu Anadolu', 41.11, 42.7],
  ['Iğdır', 'Doğu Anadolu', 39.92, 44.04], ['Yalova', 'Marmara', 40.65, 29.27], ['Karabük', 'Karadeniz', 41.2, 32.62],
  ['Kilis', 'Güneydoğu Anadolu', 36.72, 37.12], ['Osmaniye', 'Akdeniz', 37.07, 36.25], ['Düzce', 'Karadeniz', 40.84, 31.16],
];

export const provinces = rows.map(([name, region, lat, lng]) => ({ name, region, lat, lng }));
export const regions = ['Marmara', 'Ege', 'Akdeniz', 'İç Anadolu', 'Karadeniz', 'Doğu Anadolu', 'Güneydoğu Anadolu'];
export const UNKNOWN_REGION = 'Tanımsız il';

// Yaklaşık ülke sınırı ve Marmara Denizi [enlem, boylam]
export const landOutline = [[41.98, 28], [41.6, 28.1], [41.25, 29.1], [41.15, 30.2], [41.2, 31.4], [41.6, 32.2], [41.95, 33.5], [42.05, 35], [41.7, 35.9], [41.35, 36.4], [41.15, 37.5], [41, 38.5], [40.98, 39.6], [41.05, 40.6], [41.5, 41.5], [41.25, 42.5], [41.3, 43.4], [40.9, 43.7], [40.1, 44.6], [39.7, 44.8], [39.4, 44.4], [38.4, 44.3], [37.7, 44.6], [37.2, 44.3], [37.1, 43], [37.3, 42.3], [37.1, 41], [36.75, 40], [36.8, 38.5], [36.7, 37.3], [36.8, 36.7], [36, 36.4], [35.85, 35.9], [36.3, 35.8], [36.6, 35.4], [36.8, 34.7], [36.2, 33.6], [36.1, 32.6], [36.5, 32], [36.85, 31], [36.4, 30.5], [36.2, 29.6], [36.6, 28.6], [37, 27.4], [37.6, 27], [38.1, 26.3], [38.6, 26.4], [38.95, 26.8], [39.5, 26.1], [40, 26.2], [40.35, 26.25], [40.6, 26], [40.85, 26.1], [41.3, 26.3], [41.7, 26.4], [42, 27]];
export const seaOutline = [[40.97, 27.5], [40.98, 28.9], [40.75, 29.9], [40.42, 29.1], [40.38, 27.8], [40.6, 27.1]];

// Şehir alanı serbest metin olduğundan "istanbul", "Istanbul", "İSTANBUL" aynı ile eşlenir.
const fold = value => String(value || '').trim().toLocaleLowerCase('tr-TR')
  .replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c');
const byName = new Map(provinces.map(item => [fold(item.name), item]));
export const findProvince = city => byName.get(fold(city));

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
