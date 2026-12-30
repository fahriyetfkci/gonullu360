import { render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import App, { canAccessPage, isProvinceManagerRole, resolvePageFromHash } from './App';
import { menuGroupsForRole } from './components/Sidebar';
import { AuthProvider } from './features/auth/AuthProvider';

const menuLabels = role => menuGroupsForRole(role).flatMap(group => group.items.map(item => item.label));

vi.mock('./services/api', async importOriginal => ({
  ...(await importOriginal()),
  refreshSession: vi.fn().mockRejectedValue(new Error('no session')),
  getStoredUser: vi.fn(() => null),
}));

beforeEach(() => localStorage.clear());

test('oturum yokken yönetici giriş ekranını gösterir', async () => {
  render(<AuthProvider><App /></AuthProvider>);
  expect(await screen.findByRole('heading', { name: /yönetici girişi/i })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /^giriş$/i })).toBeInTheDocument();
});

test('yalnızca IL_SORUMLUSU il paneline yönlendirilir', () => {
  expect(isProvinceManagerRole('IL_SORUMLUSU')).toBe(true);
  expect(isProvinceManagerRole('İL SORUMLUSU')).toBe(true);
  expect(isProvinceManagerRole('ADMIN')).toBe(false);
  expect(isProvinceManagerRole('VOLUNTEER')).toBe(false);
  expect(isProvinceManagerRole(null)).toBe(false);
});

test('IL yalnızca kendi menüsündeki sayfalara erişir', () => {
  expect(canAccessPage('IL_SORUMLUSU', 'dashboard')).toBe(true);
  expect(canAccessPage('IL_SORUMLUSU', 'volunteers')).toBe(true);
  expect(canAccessPage('IL_SORUMLUSU', 'volunteer-search')).toBe(true);
  expect(canAccessPage('IL_SORUMLUSU', 'volunteer-groups')).toBe(true);
  expect(canAccessPage('IL_SORUMLUSU', 'applications')).toBe(true);
  expect(canAccessPage('IL_SORUMLUSU', 'event-management')).toBe(true);
  expect(canAccessPage('IL_SORUMLUSU', 'forms')).toBe(false);
  expect(canAccessPage('IL_SORUMLUSU', 'data-entry')).toBe(true);
  expect(canAccessPage('IL_SORUMLUSU', 'data-entry-records')).toBe(true);
  expect(canAccessPage('IL_SORUMLUSU', 'users')).toBe(false);
  expect(canAccessPage('IL_SORUMLUSU', 'settings')).toBe(true);
  expect(canAccessPage('IL_SORUMLUSU', 'settings-profile-edit')).toBe(true);
  expect(canAccessPage('IL_SORUMLUSU', 'settings-notifications')).toBe(true);
  expect(canAccessPage('IL_SORUMLUSU', 'security')).toBe(true);
  expect(canAccessPage('IL_SORUMLUSU', 'volunteers-map')).toBe(false);
});

test('ADMIN menüsü ve erişimleri korunur', () => {
  expect(canAccessPage('ADMIN', 'users')).toBe(true);
  expect(canAccessPage('ADMIN', 'data-entry')).toBe(true);
  expect(canAccessPage('ADMIN', 'forms')).toBe(true);
  expect(canAccessPage('ADMIN', 'volunteers-map')).toBe(true);
});

test('VOLUNTEER yönetici sayfalarına erişemez', () => {
  expect(canAccessPage('VOLUNTEER', 'dashboard')).toBe(true);
  expect(canAccessPage('VOLUNTEER', 'volunteers')).toBe(true);
  expect(canAccessPage('VOLUNTEER', 'profile')).toBe(true);
  expect(canAccessPage('VOLUNTEER', 'applications')).toBe(false);
  expect(canAccessPage('VOLUNTEER', 'volunteer-search')).toBe(false);
  expect(canAccessPage('VOLUNTEER', 'volunteer-groups')).toBe(false);
  expect(canAccessPage('VOLUNTEER', 'users')).toBe(false);
  expect(canAccessPage('VOLUNTEER', 'settings')).toBe(false);
});

test('menüler üç rol için ayrıdır', () => {
  expect(menuLabels('IL_SORUMLUSU')).toEqual([
    'Anasayfa',
    'Gönüllü Listesi',
    'Gönüllü Ara',
    'Gönüllü Gruplama',
    'Etkinlik Yönetimi',
    'Veri Girişi',
    'Başvurular',
    'Güvenlik ve Yedekleme',
    'Ayarlar',
  ]);
  expect(menuLabels('VOLUNTEER')).toEqual([
    'Anasayfa',
    'Gönüllü Listesi',
    'Etkinlik Yönetimi',
  ]);
  const ilDataEntry = menuGroupsForRole('IL_SORUMLUSU')
    .flatMap(group => group.items)
    .find(item => item.label === 'Veri Girişi');
  expect(ilDataEntry).toMatchObject({ page: 'data-entry', hash: 'data-entry' });
  expect(menuLabels('ADMIN')).toEqual(expect.arrayContaining([
    'Anasayfa',
    'Raporlar',
    'Gönüllü Listesi',
    'Gönüllü Haritası',
    'Etkinlik Yönetimi',
    'Form Yönetimi',
    'Veri Girişi',
    'Başvurular',
    'Bildirim ve İletişim',
    'Kullanıcılar ve Yetkileri',
    'Güvenlik ve Yedekleme',
    'Ayarlar',
  ]));
});

test('hash yönlendirmeleri liste ve detay sayfalarını ayırır', () => {
  expect(resolvePageFromHash('#applications')).toBe('applications');
  expect(resolvePageFromHash('#application/42')).toBe('application');
  expect(resolvePageFromHash('#volunteers')).toBe('volunteers');
  expect(resolvePageFromHash('#volunteers/map')).toBe('volunteers');
  expect(resolvePageFromHash('#volunteer-search')).toBe('volunteer-search');
  expect(resolvePageFromHash('#volunteer-groups')).toBe('volunteer-groups');
  expect(resolvePageFromHash('#profile/7')).toBe('profile');
  expect(resolvePageFromHash('#events')).toBe('event-overview');
  expect(resolvePageFromHash('#events/new')).toBe('event-management');
  expect(resolvePageFromHash('#events/9/edit')).toBe('event-management');
  expect(resolvePageFromHash('#events/9')).toBe('event-detail');
  expect(resolvePageFromHash('#data-entry')).toBe('data-entry');
  expect(resolvePageFromHash('#data-entry/records')).toBe('data-entry-records');
  expect(resolvePageFromHash('#settings/profile-edit')).toBe('settings-profile-edit');
});
