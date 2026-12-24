import { render, screen } from '@testing-library/react';
import App from './App';

let mockUserRole = 'ADMIN';

const mockReport = {
  startDate: '2026-01-01T00:00:00.000Z', endDate: '2026-12-17T00:00:00.000Z',
  totals: { volunteers: 0, active: 0, newVolunteers: 0, completedEvents: 0, participations: 0, hours: 0 },
  monthly: [], cities: [], genders: [], educations: [], events: [], topVolunteers: [], atRisk: { total: 0, days: 120, volunteers: [] },
};

jest.mock('./services/client', () => {
  const client = { get: async path => ({ data: { data: path === '/coordination/report' ? mockReport : [] } }) };
  return { apiClient: client, createApiClient: () => client };
});

jest.mock('./features/auth/AuthProvider', () => ({
  useAuth: () => ({
    status: 'authenticated',
    user: { id: 'user-1', email: 'user@example.com', role: mockUserRole },
    logout: jest.fn(),
  }),
}));

jest.mock('./pages/Dashboard', () => () => <h1>Anasayfa paneli</h1>);

afterEach(() => { mockUserRole = 'ADMIN'; });

test.each(['VOLUNTEER', 'STK_PRESIDENT'])('opens settings without admin management for %s', async role => {
  mockUserRole = role;
  window.location.hash = '#dashboard';
  render(<App />);
  expect(await screen.findByText('Genel Ayarlar')).toBeInTheDocument();
  expect(window.location.hash).toBe('#settings');
  expect(screen.queryByText('Kullanıcı Yönetimi')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Form Yönetimi/ })).not.toBeInTheDocument();
});

test('coordinator uses its own panel: STK layout menu without Güvenlik ve Yedekleme and Raporlar', async () => {
  mockUserRole = 'COORDINATOR';
  window.location.hash = '#data-entry';
  render(<App />);
  expect(await screen.findByRole('heading', { name: 'Kişi' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Koyu temaya geç' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Menüyü daralt' })).not.toBeInTheDocument();
  for (const label of ['Anasayfa', 'Gönüllü Listesi', 'Gönüllü Haritası', 'Etkinlik Yönetimi', 'Form Yönetimi', 'Veri Girişi', 'Bildirim ve İletişim', 'Kullanıcılar ve Yetkiler', 'Ayarlar']) {
    expect(screen.getAllByRole('button', { name: new RegExp(label) }).length).toBeGreaterThan(0);
  }
  expect(screen.queryByRole('button', { name: /Güvenlik ve Yedekleme/ })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Raporlar/ })).not.toBeInTheDocument();
});

test.each(['#groups', '#reports', '#security'])('coordinator is sent to its home page from %s', async hash => {
  mockUserRole = 'COORDINATOR';
  window.location.hash = hash;
  render(<App />);
  expect(await screen.findByRole('heading', { name: 'Anasayfa paneli' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Koyu temaya geç' })).toBeInTheDocument();
});

test('STK genel başkanı sees the operation menu', async () => {
  mockUserRole = 'PRESIDENT';
  window.location.hash = '#groups';
  render(<App />);
  expect(await screen.findByRole('heading', { level: 1, name: 'Gönüllü Gruplama' })).toBeInTheDocument();
  expect(window.location.hash).toBe('#groups');
  for (const label of ['Anasayfa', 'Raporlar', 'Gönüllü Listesi', 'Etkinlik Yönetimi', 'Başvurular', 'Bildirim ve İletişim', 'Güvenlik ve Yedekleme', 'Ayarlar']) {
    expect(screen.getByRole('button', { name: new RegExp(label) })).toBeInTheDocument();
  }
});

test.each(['ADMIN', 'PRESIDENT'])('%s sees Raporlar in the menu and opens the reports page', async role => {
  mockUserRole = role;
  window.location.hash = '#reports';
  render(<App />);
  expect(await screen.findByRole('heading', { level: 1, name: 'Raporlar' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Raporlar/ })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Gönüllü takibi' })).toBeInTheDocument();
});

test.each(['#users', '#messages', '#groups', '#reports'])('volunteer cannot open %s', async hash => {
  mockUserRole = 'VOLUNTEER';
  window.location.hash = hash;
  render(<App />);
  expect(await screen.findByText('Genel Ayarlar')).toBeInTheDocument();
  expect(window.location.hash).toBe('#settings');
});

test('non-admin can open profile edit directly', async () => {
  mockUserRole = 'VOLUNTEER';
  window.location.hash = '#settings/profile-edit';
  render(<App />);
  expect(await screen.findByRole('heading', { name: 'Profili Düzenle' })).toBeInTheDocument();
  expect(window.location.hash).toBe('#settings/profile-edit');
});

jest.mock('./features/form-builder/services/formApi', () => ({
  getFormDraft: jest.fn().mockResolvedValue(null),
  getPublishedForm: jest.fn().mockResolvedValue(null),
  saveFormDraft: jest.fn(),
  publishFormDraft: jest.fn(),
  getFormApiErrorMessage: jest.fn(() => 'Form API hatası'),
}));

test('form yönetimi sayfasını açar', async () => {
  window.location.hash = '#forms';
  localStorage.clear();

  render(<App />);

  expect(await screen.findByRole('heading', { name: 'Form Oluştur' })).toBeInTheDocument();
});
