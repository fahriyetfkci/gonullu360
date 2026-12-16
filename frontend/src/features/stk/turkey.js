// Türkiye'nin 81 ili: [il adı, enlem, boylam, bölge kodu]
// Konumlar il merkezlerinin yaklaşık koordinatlarıdır. İl sınırları turkeyShapes.js dosyasındadır.
export const REGIONS = {
  MAR: 'Marmara Bölgesi',
  EGE: 'Ege Bölgesi',
  AKD: 'Akdeniz Bölgesi',
  IC: 'İç Anadolu Bölgesi',
  KAR: 'Karadeniz Bölgesi',
  DOG: 'Doğu Anadolu Bölgesi',
  GD: 'Güneydoğu Anadolu Bölgesi',
};

const RAW_PROVINCES = [
  ['Adana', 37.0, 35.32, 'AKD'], ['Adıyaman', 37.76, 38.28, 'GD'], ['Afyonkarahisar', 38.76, 30.54, 'EGE'],
  ['Ağrı', 39.72, 43.05, 'DOG'], ['Amasya', 40.65, 35.83, 'KAR'], ['Ankara', 39.93, 32.86, 'IC'],
  ['Antalya', 36.89, 30.71, 'AKD'], ['Artvin', 41.18, 41.82, 'KAR'], ['Aydın', 37.85, 27.84, 'EGE'],
  ['Balıkesir', 39.65, 27.88, 'MAR'], ['Bilecik', 40.14, 29.98, 'MAR'], ['Bingöl', 38.88, 40.5, 'DOG'],
  ['Bitlis', 38.4, 42.11, 'DOG'], ['Bolu', 40.74, 31.61, 'KAR'], ['Burdur', 37.72, 30.29, 'AKD'],
  ['Bursa', 40.19, 29.06, 'MAR'], ['Çanakkale', 40.15, 26.41, 'MAR'], ['Çankırı', 40.6, 33.62, 'IC'],
  ['Çorum', 40.55, 34.95, 'KAR'], ['Denizli', 37.78, 29.09, 'EGE'], ['Diyarbakır', 37.91, 40.23, 'GD'],
  ['Edirne', 41.68, 26.56, 'MAR'], ['Elazığ', 38.67, 39.22, 'DOG'], ['Erzincan', 39.75, 39.49, 'DOG'],
  ['Erzurum', 39.9, 41.27, 'DOG'], ['Eskişehir', 39.78, 30.52, 'IC'], ['Gaziantep', 37.07, 37.38, 'GD'],
  ['Giresun', 40.91, 38.39, 'KAR'], ['Gümüşhane', 40.46, 39.48, 'KAR'], ['Hakkari', 37.58, 43.74, 'DOG'],
  ['Hatay', 36.2, 36.16, 'AKD'], ['Isparta', 37.76, 30.55, 'AKD'], ['Mersin', 36.81, 34.64, 'AKD'],
  ['İstanbul', 41.01, 28.98, 'MAR'], ['İzmir', 38.42, 27.14, 'EGE'], ['Kars', 40.6, 43.1, 'DOG'],
  ['Kastamonu', 41.38, 33.78, 'KAR'], ['Kayseri', 38.72, 35.49, 'IC'], ['Kırklareli', 41.74, 27.22, 'MAR'],
  ['Kırşehir', 39.15, 34.16, 'IC'], ['Kocaeli', 40.77, 29.92, 'MAR'], ['Konya', 37.87, 32.48, 'IC'],
  ['Kütahya', 39.42, 29.98, 'EGE'], ['Malatya', 38.35, 38.31, 'DOG'], ['Manisa', 38.61, 27.43, 'EGE'],
  ['Kahramanmaraş', 37.58, 36.94, 'AKD'], ['Mardin', 37.31, 40.74, 'GD'], ['Muğla', 37.22, 28.36, 'EGE'],
  ['Muş', 38.75, 41.51, 'DOG'], ['Nevşehir', 38.62, 34.71, 'IC'], ['Niğde', 37.97, 34.68, 'IC'],
  ['Ordu', 40.98, 37.88, 'KAR'], ['Rize', 41.02, 40.52, 'KAR'], ['Sakarya', 40.69, 30.43, 'MAR'],
  ['Samsun', 41.29, 36.33, 'KAR'], ['Siirt', 37.93, 41.94, 'GD'], ['Sinop', 42.03, 35.15, 'KAR'],
  ['Sivas', 39.75, 37.02, 'IC'], ['Tekirdağ', 40.98, 27.51, 'MAR'], ['Tokat', 40.31, 36.55, 'KAR'],
  ['Trabzon', 41.0, 39.72, 'KAR'], ['Tunceli', 39.11, 39.55, 'DOG'], ['Şanlıurfa', 37.17, 38.79, 'GD'],
  ['Uşak', 38.68, 29.41, 'EGE'], ['Van', 38.49, 43.38, 'DOG'], ['Yozgat', 39.82, 34.81, 'IC'],
  ['Zonguldak', 41.45, 31.79, 'KAR'], ['Aksaray', 38.37, 34.03, 'IC'], ['Bayburt', 40.26, 40.23, 'KAR'],
  ['Karaman', 37.18, 33.22, 'IC'], ['Kırıkkale', 39.85, 33.51, 'IC'], ['Batman', 37.89, 41.13, 'GD'],
  ['Şırnak', 37.52, 42.46, 'GD'], ['Bartın', 41.63, 32.34, 'KAR'], ['Ardahan', 41.11, 42.7, 'DOG'],
  ['Iğdır', 39.92, 44.05, 'DOG'], ['Yalova', 40.65, 29.27, 'MAR'], ['Karabük', 41.2, 32.62, 'KAR'],
  ['Kilis', 36.72, 37.12, 'GD'], ['Osmaniye', 37.07, 36.25, 'AKD'], ['Düzce', 40.84, 31.16, 'KAR'],
];

// İl adlarını büyük/küçük harf ve Türkçe karakter farkı gözetmeden eşleştirmek için
export function normalizeCity(value = '') {
  return String(value)
    .trim()
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z]/g, '');
}

const ALIASES = { icel: 'mersin', maras: 'kahramanmaras', urfa: 'sanliurfa', antep: 'gaziantep', afyon: 'afyonkarahisar' };

export const PROVINCES = RAW_PROVINCES.map(([name, lat, lon, region]) => (
  { key: normalizeCity(name), name, region, regionName: REGIONS[region], lat, lon }
));

const BY_KEY = new Map(PROVINCES.map(item => [item.key, item]));

export function findProvince(city) {
  const key = normalizeCity(city);
  return BY_KEY.get(ALIASES[key] || key) || null;
}
