import { useEffect, useState } from 'react';

// Kullanıcılar ve Yetkiler modülü için önizleme verisi.
// Backend'de kullanıcı listeleme / rol güncelleme endpoint'leri eklendiğinde
// bu dosyadaki fonksiyonlar API çağrılarıyla değiştirilecek.

export const ROLES = [
  { id: 'president', label: 'STK Genel Başkanı', scope: 'org', locked: true, description: 'Kurumun tüm modüllerinde tam yetki' },
  { id: 'coordinator', label: 'Gönüllü Koordinatörü', scope: 'org', description: 'Kurum genelinde gönüllü ve etkinlik süreçlerini yürütür' },
  { id: 'region', label: 'Bölge Başkanı', scope: 'region', description: 'Sorumlu olduğu bölgedeki illeri yönetir' },
  { id: 'city', label: 'İl Başkanı', scope: 'city', description: 'Sorumlu olduğu ildeki faaliyetleri yönetir' },
  { id: 'cityVolunteer', label: 'İl Gönüllü Sorumlusu', scope: 'city', description: 'İldeki gönüllülerin takibini yapar' },
];

export const MODULES = [
  { id: 'dashboard', label: 'Anasayfa' },
  { id: 'volunteers', label: 'Gönüllü Listesi' },
  { id: 'volunteer-map', label: 'Gönüllü Haritası' },
  { id: 'events', label: 'Etkinlik Yönetimi' },
  { id: 'forms', label: 'Form Yönetimi' },
  { id: 'data-entry', label: 'Veri Girişi' },
  { id: 'notifications', label: 'Bildirim ve İletişim' },
  { id: 'users-roles', label: 'Kullanıcılar ve Yetkiler' },
  { id: 'security-backup', label: 'Güvenlik ve Yedekleme' },
  { id: 'settings', label: 'Ayarlar' },
];

// none: erişim yok, view: görüntüleme, edit: görüntüleme + düzenleme
export const LEVELS = [
  { id: 'none', label: 'Yok' },
  { id: 'view', label: 'Görüntüle' },
  { id: 'edit', label: 'Düzenle' },
];

const row = (coordinator, region, city, cityVolunteer) => ({ coordinator, region, city, cityVolunteer });
export const DEFAULT_MATRIX = {
  dashboard: row('view', 'view', 'view', 'view'),
  volunteers: row('edit', 'edit', 'edit', 'edit'),
  'volunteer-map': row('view', 'view', 'view', 'view'),
  events: row('edit', 'edit', 'edit', 'view'),
  forms: row('edit', 'view', 'view', 'none'),
  'data-entry': row('edit', 'edit', 'edit', 'edit'),
  notifications: row('edit', 'edit', 'view', 'none'),
  'users-roles': row('view', 'none', 'none', 'none'),
  'security-backup': row('none', 'none', 'none', 'none'),
  settings: row('view', 'view', 'view', 'view'),
};

export const DEFAULT_USERS = [
  { id: 'demo-1', name: 'Merve Gürel', email: 'koordinator@ornek.org', role: 'coordinator', scope: '', active: true, lastLogin: '2026-12-12T15:04:00' },
  { id: 'demo-2', name: 'Hatice Demir', email: 'icanadolu@ornek.org', role: 'region', scope: 'IC', active: true, lastLogin: '2026-12-10T09:12:00' },
  { id: 'demo-3', name: 'Kazım Sorguç', email: 'marmara@ornek.org', role: 'region', scope: 'MAR', active: true, lastLogin: '2026-12-08T18:40:00' },
  { id: 'demo-4', name: 'Erkan Cihan', email: 'sivas@ornek.org', role: 'city', scope: 'sivas', active: true, lastLogin: '2026-12-05T11:20:00' },
  { id: 'demo-5', name: 'Onur Özbek', email: 'istanbul@ornek.org', role: 'city', scope: 'istanbul', active: true, lastLogin: '2026-12-11T20:02:00' },
  { id: 'demo-6', name: 'Yusuf Bali', email: 'ankara@ornek.org', role: 'city', scope: 'ankara', active: false, lastLogin: '2026-11-21T14:30:00' },
  { id: 'demo-7', name: 'Bilal Emci', email: 'sivas.sorumlu@ornek.org', role: 'cityVolunteer', scope: 'sivas', active: true, lastLogin: null },
  { id: 'demo-8', name: 'Rümeysa Hafsa Özdemir', email: 'istanbul.sorumlu@ornek.org', role: 'cityVolunteer', scope: 'istanbul', active: true, lastLogin: '2026-12-09T10:45:00' },
];

function read(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

// Değeri tarayıcı depolamasında tutan state; depolama kapalıysa yalnızca bellekte çalışır.
export function useStoredState(key, fallback) {
  const [value, setValue] = useState(() => read(key, fallback));
  useEffect(() => {
    try { window.localStorage.setItem(key, JSON.stringify(value)); } catch { /* depolama kapalı */ }
  }, [key, value]);
  return [value, setValue];
}

export const USERS_KEY = 'gonullu360.stk.users';
export const MATRIX_KEY = 'gonullu360.stk.permissions';

// Panelde yapılan işlemlerin kaydı (bu tarayıcıda tutulur, en fazla 200 kayıt).
export const ACTIVITY_KEY = 'gonullu360.stk.activity';
export const ACTIVITY_EVENT = 'gonullu360:activity';

export function readActivity() {
  return read(ACTIVITY_KEY, []);
}

export function logActivity(user, action, detail = '', category = 'Genel') {
  const entry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    at: new Date().toISOString(),
    user: user?.name || 'Yönetici',
    action,
    detail,
    category,
  };
  try {
    const next = [entry, ...readActivity()].slice(0, 200);
    window.localStorage.setItem(ACTIVITY_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(ACTIVITY_EVENT));
  } catch { /* depolama kapalı */ }
}
