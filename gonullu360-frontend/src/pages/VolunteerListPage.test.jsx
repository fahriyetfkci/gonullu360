import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockAuthState = vi.hoisted(() => ({ role: 'IL_SORUMLUSU' }));

vi.mock('../features/auth/AuthProvider', () => ({
  useAuth: () => ({ user: { role: mockAuthState.role }, status: 'authenticated' }),
}));

vi.mock('../components/Sidebar', () => ({ default: () => <div /> }));
vi.mock('../components/Navbar', () => ({ default: () => <div /> }));
vi.mock('./VolunteerMapView', () => ({ default: () => <div>Harita</div> }));
vi.mock('../services/api', () => ({
  deleteVolunteer: vi.fn(),
  getStoredUser: vi.fn(),
  getVolunteer: vi.fn(),
  getVolunteerProfile: vi.fn(),
  getVolunteers: vi.fn(),
  addVolunteer: vi.fn(),
  updateVolunteer: vi.fn(),
  updateVolunteerProfile: vi.fn(),
  getVolunteerMapStats: vi.fn(),
  syncVolunteerMapStats: vi.fn(),
  getMessageTemplates: vi.fn(),
}));
vi.mock('../services/localStore', () => ({
  errorMessage: vi.fn((_error, fallback) => fallback),
  sendMessage: vi.fn(),
}));

import { deleteVolunteer, getStoredUser, getVolunteer, getVolunteerProfile, getVolunteers } from '../services/api';
import { ThemeProvider } from '../features/theme/ThemeProvider';
import VolunteerListPage from './VolunteerListPage';

const volunteerRows = [
  {
    id: 5,
    name: 'Ayşe Ankara',
    volunteerCode: '#00005',
    birthDate: '2000-05-04T00:00:00.000Z',
    age: 26,
    phone: '0555 111 00 01',
    email: 'ayse@example.com',
    provinceName: 'Ankara',
    city: 'Ankara',
    district: null,
    education: 'Lisans',
    date: '2026-01-10T10:00:00.000Z',
    eventCount: 2,
    totalAttendanceHours: 3.75,
    active: 1,
  },
  {
    id: 6,
    name: 'Bora Ankara',
    volunteerCode: '#00006',
    birthDate: null,
    age: 31,
    phone: '0555 111 00 02',
    email: 'bora@example.com',
    provinceName: 'Ankara',
    city: 'Ankara',
    district: null,
    education: 'Yüksek Lisans',
    date: '2026-02-15T10:00:00.000Z',
    eventCount: 0,
    totalAttendanceHours: 0,
    active: 0,
  },
];

const mockList = (overrides = {}) => {
  getVolunteers.mockResolvedValue({
    volunteers: volunteerRows,
    pagination: { total: volunteerRows.length, page: 1, totalPages: 1 },
    filterOptions: { cities: ['Ankara', 'Çankaya'] },
    scope: { provinceId: 6, provinceName: 'Ankara' },
    ...overrides,
  });
};

describe('VolunteerListPage – STK yeşil başlık ve tablo tasarımı', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    window.location.hash = '#volunteers';
    getStoredUser.mockReturnValue({ role: 'IL_SORUMLUSU', provinceName: 'Ankara' });
    mockAuthState.role = 'IL_SORUMLUSU';
    document.documentElement.removeAttribute('data-theme');
    mockList();
  });

  it('STK yeşil başlık alanı, beyaz kart, 5 sütunlu tablo ve IL kapsamını gösterir', async () => {
    const { container } = render(<VolunteerListPage />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Gönüllü Listesi' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Gönüllü Gruplama' })).not.toBeInTheDocument();
    expect(screen.getByText(/Gönüllü başvurularını inceleyebilir, filtreleyebilir ve/)).toBeInTheDocument();
    expect(screen.getByText(/Kapsamınız: Ankara/)).toBeInTheDocument();
    expect(container.querySelector('.hero-card')).toBeInTheDocument();
    expect(container.querySelector('.volunteer-table-card')).toBeInTheDocument();

    expect(screen.getByRole('button', { name: 'Filtrele' })).toHaveClass('filter-button');
    expect(screen.getByLabelText('Gönüllü ara')).toHaveAttribute('placeholder', 'İsim, eğitim veya durum ara...');
    expect(screen.getAllByRole('button', { name: /Yeni Gönüllü/ })).toHaveLength(1);
    expect(screen.getByRole('button', { name: /Yeni Gönüllü/ })).toHaveClass('create-volunteer-button');
    expect(screen.getByRole('button', { name: /Yeni Gönüllü/ }).closest('.table-header-actions')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Filtreleri Temizle' })).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /Excel|CSV|İçe aktar/i })).not.toBeInTheDocument();

    expect(await screen.findByText('Ayşe Ankara')).toBeInTheDocument();
    const table = screen.getByRole('table');
    const headers = Array.from(container.querySelectorAll('.volunteer-table thead th')).map((th) => th.textContent);
    expect(headers).toEqual([
      expect.stringContaining('Adı Soyadı'),
      expect.stringContaining('Başvuru Tarihi'),
      'Eğitim Düzeyi',
      'Başvuru Durumu',
      'İşlemler',
    ]);
    expect(within(table).getByText('Ayşe Ankara')).toBeInTheDocument();
    expect(within(table).getByText('10.01.2026')).toBeInTheDocument();
    expect(within(table).getByText('Lisans')).toBeInTheDocument();
    expect(within(table).getByText('Aktif Gönüllü')).toBeInTheDocument();
    expect(within(table).getByText('Pasif Gönüllü')).toBeInTheDocument();
    expect(container.querySelectorAll('.volunteer-avatar')[0]).toHaveTextContent('AA');
    expect(within(table).queryByText('0555 111 00 01')).not.toBeInTheDocument();

    expect(getVolunteers).toHaveBeenCalledWith(expect.objectContaining({
      page: 1,
      limit: 10,
      search: '',
      city: '',
      gender: '',
      ageRange: '',
      status: '',
      education: '',
      sortField: 'applicationDate',
      sortDirection: 'desc',
    }));
  });

  it('IL adres çubuğunda harita adresini açsa bile listede kalır', async () => {
    window.location.hash = '#volunteers/map';
    render(<VolunteerListPage />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Gönüllü Listesi' })).toBeInTheDocument();
    expect(screen.queryByText('Harita')).not.toBeInTheDocument();
  });

  it('IL satır menüsünde yalnızca Detayları Gör ve Düzenle vardır; silme yoktur', async () => {
    render(<VolunteerListPage />);
    await screen.findByText('Ayşe Ankara');

    fireEvent.click(screen.getByRole('button', { name: 'Ayşe Ankara için işlemler' }));
    expect(screen.getByRole('button', { name: 'Detayları Gör' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Düzenle' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sil' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Detayları Gör' }));
    expect(localStorage.getItem('selectedVolunteerId')).toBe('5');
    expect(window.location.hash).toBe('#profile/5');
  });

  it('ADMIN satır menüsünde Sil işlemini korur ve kapsam etiketi göstermez', async () => {
    getStoredUser.mockReturnValue({ role: 'ADMIN' });
    render(<VolunteerListPage />);
    await screen.findByText('Ayşe Ankara');

    fireEvent.click(screen.getByRole('button', { name: 'Ayşe Ankara için işlemler' }));
    expect(screen.getByRole('button', { name: 'Sil' })).toBeInTheDocument();
    expect(screen.queryByText(/Kapsamınız:/)).not.toBeInTheDocument();
    expect(deleteVolunteer).not.toHaveBeenCalled();
  });

  it('Filtrele paneli STK filtrelerini ve IL ek filtrelerini açar; filtreleri API parametrelerine eşler', async () => {
    const { container } = render(<VolunteerListPage />);
    await screen.findByText('Ayşe Ankara');

    expect(screen.queryByLabelText('Durum')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Filtrele' }));
    expect(screen.getByRole('button', { name: 'Filtreyi Gizle' })).toBeInTheDocument();
    expect(container.querySelector('.filter-panel')).toBeInTheDocument();
    expect(screen.getByLabelText('Durum')).toBeInTheDocument();
    expect(screen.getByLabelText('Eğitim Düzeyi')).toBeInTheDocument();
    expect(screen.getByLabelText('Başlangıç Tarihi')).toBeInTheDocument();
    expect(screen.getByLabelText('Bitiş Tarihi')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Durum'), { target: { value: 'Pasif Gönüllü' } });
    await waitFor(() => expect(getVolunteers).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'Pasif Gönüllü' })));
    fireEvent.change(screen.getByLabelText('Eğitim Düzeyi'), { target: { value: 'Lisans' } });
    await waitFor(() => expect(getVolunteers).toHaveBeenLastCalledWith(expect.objectContaining({ education: 'Lisans' })));
    fireEvent.change(screen.getByLabelText('Başlangıç Tarihi'), { target: { value: '2026-01-01' } });
    await waitFor(() => expect(getVolunteers).toHaveBeenLastCalledWith(expect.objectContaining({ startDate: '2026-01-01' })));
    fireEvent.change(screen.getByLabelText('Bitiş Tarihi'), { target: { value: '2026-12-31' } });
    await waitFor(() => expect(getVolunteers).toHaveBeenLastCalledWith(expect.objectContaining({ endDate: '2026-12-31' })));

    fireEvent.change(screen.getByLabelText('İl'), { target: { value: 'Çankaya' } });
    await waitFor(() => expect(getVolunteers).toHaveBeenLastCalledWith(expect.objectContaining({ city: 'Çankaya' })));
    fireEvent.change(screen.getByLabelText('Cinsiyet'), { target: { value: 'Kadın' } });
    await waitFor(() => expect(getVolunteers).toHaveBeenLastCalledWith(expect.objectContaining({ gender: 'Kadın' })));
    fireEvent.change(screen.getByLabelText('Yaş aralığı'), { target: { value: '26-35' } });
    await waitFor(() => expect(getVolunteers).toHaveBeenLastCalledWith(expect.objectContaining({ ageRange: '26-35' })));

    fireEvent.click(screen.getByRole('button', { name: 'Filtreleri Uygula' }));
    expect(screen.queryByLabelText('Durum')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Filtreleri Temizle' }));
    await waitFor(() => expect(getVolunteers).toHaveBeenLastCalledWith(expect.objectContaining({
      search: '',
      city: '',
      gender: '',
      ageRange: '',
      status: '',
      education: '',
      startDate: '',
      endDate: '',
      sortField: 'applicationDate',
      sortDirection: 'desc',
    })));
  });

  it('tablo başlıklarından sıralama yapar; Sıralama seçimi de aynı parametreleri günceller', async () => {
    render(<VolunteerListPage />);
    await screen.findByText('Ayşe Ankara');

    fireEvent.click(screen.getByRole('button', { name: /Adı Soyadı/ }));
    await waitFor(() => expect(getVolunteers).toHaveBeenLastCalledWith(expect.objectContaining({ sortField: 'fullName', sortDirection: 'asc' })));

    fireEvent.click(screen.getByRole('button', { name: /Adı Soyadı/ }));
    await waitFor(() => expect(getVolunteers).toHaveBeenLastCalledWith(expect.objectContaining({ sortField: 'fullName', sortDirection: 'desc' })));

    fireEvent.click(screen.getByRole('button', { name: 'Filtrele' }));
    fireEvent.change(screen.getByLabelText('Sıralama'), { target: { value: '' } });
    await waitFor(() => expect(getVolunteers).toHaveBeenLastCalledWith(expect.objectContaining({ sortField: 'applicationDate', sortDirection: 'desc' })));
  });

  it('sayfalama STK numaralı sayfa düzeniyle çalışır ve sonraki sayfayı yükler', async () => {
    localStorage.setItem('gonullu360.theme', 'dark');
    mockList({ pagination: { total: 25, page: 1, totalPages: 3 } });
    const { container } = render(
      <ThemeProvider>
        <VolunteerListPage />
      </ThemeProvider>
    );

    await screen.findByText('Ayşe Ankara');
    const pagination = container.querySelector('.volunteer-pagination');
    expect(pagination).toBeInTheDocument();
    expect(container.querySelector('.volunteer-page').closest('.g360-theme-scope')).toHaveAttribute('data-theme', 'dark');
    expect(screen.getByText('1–10 / 25 kayıt')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '1' })).toHaveClass('active');

    fireEvent.click(screen.getByRole('button', { name: 'Sonraki ›' }));
    await waitFor(() => expect(getVolunteers).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2, limit: 10 })));
    expect(await screen.findByText('11–20 / 25 kayıt')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '2' })).toHaveClass('active');
    expect(screen.getByRole('button', { name: /Önceki/ })).toBeEnabled();
  });

  it('IL yalnızca kendi il kapsamını görür; dışa aktarma, toplu yükleme ve silme kontrolleri yoktur', async () => {
    render(<VolunteerListPage />);
    await screen.findByText('Ayşe Ankara');

    expect(screen.getByText(/Kapsamınız: Ankara/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Filtrele' }));
    const citySelect = screen.getByLabelText('İl');
    expect(Array.from(citySelect.options).map((option) => option.textContent)).toEqual(['Tüm iller', 'Ankara', 'Çankaya']);
    expect(screen.queryByRole('button', { name: /CSV|Excel|Dışa aktar|İçe aktar/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /CSV|Excel|Dışa aktar|İçe aktar/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /sil/i })).not.toBeInTheDocument();
    expect(getVolunteers.mock.calls[0][0]).not.toHaveProperty('provinceId');
  });

  it('boş durumda STK boş mesajı ve temizleme butonu gösterilir', async () => {
    mockList({ volunteers: [], pagination: { total: 0, page: 1, totalPages: 0 } });
    render(<VolunteerListPage />);

    expect(await screen.findByText('Gönüllü bulunamadı')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Filtreleri Temizle' })).toHaveLength(1);
    expect(screen.getByRole('table')).toBeInTheDocument();
  });

  it('yetkisiz rolde Yeni Gönüllü aksiyonu gizlenir', async () => {
    getStoredUser.mockReturnValue({ role: 'VOLUNTEER' });
    mockAuthState.role = 'VOLUNTEER';
    render(<VolunteerListPage />);

    expect(await screen.findByText('Bu sayfaya erişim yetkiniz bulunmuyor.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Yeni Gönüllü/ })).not.toBeInTheDocument();
    expect(getVolunteers).not.toHaveBeenCalled();
  });

  it('Yeni Gönüllü ve Düzenle mevcut modalları açar', async () => {
    getVolunteer.mockResolvedValue({
      id: 5,
      name: 'Ayşe Ankara',
      city: 'Ankara',
      gender: 'Kadın',
      age: 26,
      education: 'Lisans',
      phone: '0555 111 00 01',
      email: 'ayse@example.com',
    });
    getVolunteerProfile.mockResolvedValue({
      birthDate: '2000-05-04T00:00:00.000Z',
      department: 'Gönüllü',
      contact: { phone: '0555 111 00 01', email: 'ayse@example.com' },
    });
    render(<VolunteerListPage />);
    await screen.findByText('Ayşe Ankara');

    fireEvent.click(screen.getByRole('button', { name: /Yeni Gönüllü/ }));
    expect(await screen.findByRole('dialog', { name: 'Gönüllü Kaydı' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Kapat' }));

    fireEvent.click(screen.getByRole('button', { name: 'Ayşe Ankara için işlemler' }));
    fireEvent.click(screen.getByRole('button', { name: 'Düzenle' }));
    expect(await screen.findByRole('dialog', { name: 'Ayşe Ankara' })).toBeInTheDocument();
    expect(getVolunteer).toHaveBeenCalledWith(5);
    expect(getVolunteerProfile).toHaveBeenCalledWith(5);
  });
});
