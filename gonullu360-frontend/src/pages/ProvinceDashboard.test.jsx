import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../services/api', () => ({
  getProvinceDashboard: vi.fn(),
  getStoredUser: vi.fn(() => ({ name: 'Ayşe İl Sorumlusu', role: 'IL_SORUMLUSU', provinceName: 'Ankara' })),
  countApplications: vi.fn(),
  getReportTasksApi: vi.fn(),
  getNotifications: vi.fn().mockResolvedValue({ notifications: [], unreadCount: 0 }),
  markNotificationRead: vi.fn(),
  logout: vi.fn(),
}));

import {
  countApplications,
  getNotifications,
  getProvinceDashboard,
  getReportTasksApi,
} from '../services/api';
import ProvinceDashboard from './ProvinceDashboard';

const currentYear = new Date().getFullYear();
const targetYear = currentYear + 1;

const monthly = [
  'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
  'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık',
].map((month, index) => ({
  month,
  registrations: index === 2 ? 3 : 0,
  volunteers: index === 2 ? 3 : 0,
  attended: index === 2 ? 1 : 0,
  attendedVolunteers: index === 2 ? 1 : 0,
  totalAttendanceHours: index === 2 ? 3.75 : 0,
}));

const baseData = {
  province: { id: 6, name: 'Ankara' },
  year: targetYear,
  volunteers: { total: 3, active: 2, passive: 1 },
  events: {
    total: 3,
    completed: 1,
    upcoming: 2,
    upcomingList: [
      {
        id: 77,
        name: 'Ankara Gönüllü Buluşması',
        date: `${targetYear}-03-18`,
        startsAt: `${targetYear}-03-18T10:00:00.000Z`,
        address: 'Ankara',
        capacity: 50,
        participantCount: 3,
      },
    ],
  },
  calendarEvents: [
    { id: 77, name: 'Ankara Gönüllü Buluşması', date: `${targetYear}-03-18` },
  ],
  participation: {
    registrations: 3,
    volunteers: 3,
    events: 2,
    attended: 1,
    attendedVolunteers: 1,
    attendedEvents: 1,
    totalAttendanceHours: 3.75,
    attendanceRate: 33,
    averagePerEvent: 1,
  },
  monthlyParticipation: monthly,
  volunteerGrowth: [
    { month: 'Ocak', newVolunteers: 1, cumulative: 2 },
    { month: 'Şubat', newVolunteers: 1, cumulative: 3 },
  ],
  statusDistribution: [{ status: 'Aktif', count: 2 }, { status: 'Pasif', count: 1 }],
  educationDistribution: [{ education: 'Lisans', count: 2 }, { education: 'Lise', count: 1 }],
  genderDistribution: [{ gender: 'Kadın', count: 2 }, { gender: 'Erkek', count: 1 }],
  latestVolunteers: [
    {
      id: 1,
      name: 'Ankara Aktif',
      city: 'Ankara',
      gender: 'Kadın',
      age: 25,
      education: 'Lisans',
      active: true,
      createdAt: `${targetYear}-03-10T00:00:00.000Z`,
    },
  ],
};

describe('IL dashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.history.replaceState(null, '', '#');
    getNotifications.mockResolvedValue({ notifications: [], unreadCount: 0 });
    countApplications.mockImplementation((status) => Promise.resolve(status ? 2 : 5));
    getReportTasksApi.mockResolvedValue([
      { id: 1, title: 'Gecikmiş rapor', status: 'todo', dueDate: '2000-01-01' },
      { id: 2, title: 'Girilecek rapor', status: 'todo', dueDate: `${targetYear}-12-31` },
      { id: 3, title: 'Onay bekleyen rapor', status: 'pending', dueDate: `${targetYear}-12-31` },
      { id: 4, title: 'İkinci onay bekleyen rapor', status: 'pending', dueDate: `${targetYear}-12-31` },
    ]);
  });

  it('kendi ilinin gerçek özet verilerini ve kullanıcıya özel karşılamayı gösterir', async () => {
    getProvinceDashboard.mockResolvedValue(baseData);
    render(<ProvinceDashboard />);

    expect(await screen.findByText('Ankara ili gönüllü özeti')).toBeInTheDocument();
    expect(screen.getByText('| Hoş geldin, Ayşe!')).toBeInTheDocument();
    expect(screen.getByText('Toplam Gönüllü')).toBeInTheDocument();
    expect(screen.getByText('Gönüllü Katılım İstatistikleri')).toBeInTheDocument();
    expect(screen.getByText('Aylık Gönüllü Katılımı')).toBeInTheDocument();
    expect(screen.getByText('Gönüllü Büyüme')).toBeInTheDocument();
    expect(screen.getByText('Eğitim Dağılımı')).toBeInTheDocument();
    expect(screen.getByText('Cinsiyet Dağılımı')).toBeInTheDocument();
    expect(screen.getByText('Aktif / Pasif Durumu')).toBeInTheDocument();
    expect(screen.getByText('Ankara Aktif')).toBeInTheDocument();
    const header = within(screen.getByRole('banner'));
    expect(header.getByText('Gönüllü Ekle')).toBeInTheDocument();
    expect(header.getByText('Etkinlik Oluştur')).toBeInTheDocument();
    expect(header.getByText('Veri Girişi')).toBeInTheDocument();
  });

  it('yıl seçicisi mevcut yılla başlar ve seçilen yıl için istek atar', async () => {
    getProvinceDashboard.mockResolvedValue(baseData);
    render(<ProvinceDashboard />);
    await screen.findByText('Ankara ili gönüllü özeti');

    expect(getProvinceDashboard).toHaveBeenCalledWith(currentYear);
    const select = screen.getByLabelText('Yıl Seç');
    expect(select.value).toBe(String(currentYear));

    fireEvent.change(select, { target: { value: String(currentYear - 1) } });
    await waitFor(() => expect(getProvinceDashboard).toHaveBeenLastCalledWith(currentYear - 1));
  });

  it('bekleyen işler, yaklaşan etkinlik, takvim ve gerçek katılım verilerini gösterir', async () => {
    getProvinceDashboard.mockResolvedValue(baseData);
    render(<ProvinceDashboard />);
    await screen.findByText('Ankara ili gönüllü özeti');

    expect(await screen.findByText(/2 onay bekliyor/)).toBeInTheDocument();
    expect(screen.getAllByText(/1 gecikmiş/).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /2 yaklaşan etkinlik/ })).toBeInTheDocument();
    expect(screen.getByText('Ankara Gönüllü Buluşması')).toBeInTheDocument();
    expect(screen.getByText('Gerçek katılan (yoklama)')).toBeInTheDocument();
    expect(screen.getByText('%33')).toBeInTheDocument();
    expect(screen.getByText('3.75 saat')).toBeInTheDocument();
    expect(screen.getByText('Etkinlik Takvimi')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Sonraki ay'));
    fireEvent.click(screen.getByLabelText('Sonraki ay'));
    expect(screen.getByLabelText('18: Ankara Gönüllü Buluşması')).toBeInTheDocument();
  });

  it('kısayol butonları ilgili sayfalara yönlendirir', async () => {
    getProvinceDashboard.mockResolvedValue(baseData);
    render(<ProvinceDashboard />);
    await screen.findByText('Ankara ili gönüllü özeti');

    const header = within(screen.getByRole('banner'));
    fireEvent.click(header.getByText('Gönüllü Ekle'));
    expect(window.location.hash).toBe('#volunteers');

    fireEvent.click(header.getByText('Etkinlik Oluştur'));
    expect(window.location.hash).toBe('#events/new');

    fireEvent.click(header.getByText('Veri Girişi'));
    expect(window.location.hash).toBe('#data-entry/records');
  });

  it('veri olmayan alanlarda sıfır yerine boş durum mesajı gösterir', async () => {
    getProvinceDashboard.mockResolvedValue({
      ...baseData,
      volunteers: { total: 0, active: 0, passive: 0 },
      events: { total: 0, completed: 0, upcoming: 0, upcomingList: [] },
      calendarEvents: [],
      participation: {
        registrations: 0, volunteers: 0, events: 0, attended: 0,
        attendedVolunteers: 0, attendedEvents: 0, totalAttendanceHours: 0,
        attendanceRate: null, averagePerEvent: null,
      },
      monthlyParticipation: baseData.monthlyParticipation.map((item) => ({
        ...item, registrations: 0, volunteers: 0, attended: 0, attendedVolunteers: 0, totalAttendanceHours: 0,
      })),
      volunteerGrowth: baseData.volunteerGrowth.map((item) => ({ ...item, newVolunteers: 0, cumulative: 0 })),
      statusDistribution: [],
      educationDistribution: [],
      genderDistribution: [],
      latestVolunteers: [],
    });
    render(<ProvinceDashboard />);

    expect(await screen.findByText('Ankara ili gönüllü özeti')).toBeInTheDocument();
    expect(screen.getAllByText('Henüz gönüllü kaydı yok').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Henüz etkinlik kaydı yok').length).toBeGreaterThan(0);
    expect(screen.getByText('Henüz katılım verisi yok')).toBeInTheDocument();
    expect(screen.getByText('Henüz katılım istatistiği yok')).toBeInTheDocument();
    expect(screen.getByText('Henüz gönüllü büyüme verisi yok')).toBeInTheDocument();
    expect(screen.getByText('Henüz eğitim verisi yok')).toBeInTheDocument();
    expect(screen.getByText('Henüz cinsiyet verisi yok')).toBeInTheDocument();
    expect(screen.getByText('Henüz durum verisi yok')).toBeInTheDocument();
    expect(screen.getByText('Yaklaşan etkinlik yok')).toBeInTheDocument();
  });

  it('dashboard yüklenemezse hata gösterir ve tekrar dener', async () => {
    getProvinceDashboard.mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce(baseData);
    render(<ProvinceDashboard />);

    expect(await screen.findByRole('alert')).toHaveTextContent('İl paneli verileri alınamadı');
    fireEvent.click(screen.getByText('Tekrar Dene'));
    expect(await screen.findByText('Ankara ili gönüllü özeti')).toBeInTheDocument();
    expect(getProvinceDashboard).toHaveBeenCalledTimes(2);
  });

  it('başvuru ve rapor görevi servisleri hata verirse dashboard çökmeden uyarı gösterir', async () => {
    getProvinceDashboard.mockResolvedValue(baseData);
    countApplications.mockRejectedValue(new Error('applications down'));
    getReportTasksApi.mockRejectedValue(new Error('tasks down'));
    render(<ProvinceDashboard />);

    expect(await screen.findByText('Ankara ili gönüllü özeti')).toBeInTheDocument();
    expect(await screen.findByText('Başvuru sayıları yüklenemedi.')).toBeInTheDocument();
    expect(await screen.findByText('Rapor görevleri yüklenemedi.')).toBeInTheDocument();
    expect(screen.getByText('Ankara Aktif')).toBeInTheDocument();
  });

  it('bölümleri dengeli grid satırlarına yerleştirir: 3 sütun KPI, büyüme+istatistik, 3 dağılım, takvim+yaklaşan etkinlikler', async () => {
    getProvinceDashboard.mockResolvedValue(baseData);
    const { container } = render(<ProvinceDashboard />);
    await screen.findByText('Ankara ili gönüllü özeti');

    const kpiGrid = container.querySelector('.pd-kpi-grid');
    expect(kpiGrid).toBeTruthy();
    expect(kpiGrid.querySelectorAll('.pd-kpi')).toHaveLength(6);

    const mainRow = container.querySelector('.pd-grid-main');
    expect(mainRow).toBeTruthy();
    const mainHeadings = Array.from(mainRow.querySelectorAll('.pd-card-head h2')).map((h) => h.textContent);
    expect(mainHeadings).toEqual(['Aylık Gönüllü Katılımı', 'Bekleyen İşler']);

    const growthRow = container.querySelector('.pd-grid-growth');
    expect(growthRow).toBeTruthy();
    expect(Array.from(growthRow.children).map((el) => el.getAttribute('class'))).toEqual([
      'pd-card pd-growth-card',
      'pd-card pd-summary-card',
    ]);
    expect(Array.from(growthRow.querySelectorAll('.pd-card-head h2')).map((h) => h.textContent)).toEqual([
      'Gönüllü Büyüme',
      'Gönüllü Katılım İstatistikleri',
    ]);

    const distributionRow = container.querySelector('.pd-grid-three');
    expect(distributionRow).toBeTruthy();
    expect(distributionRow.querySelectorAll(':scope > .pd-card')).toHaveLength(3);
    expect(Array.from(distributionRow.querySelectorAll('.pd-card-head h2')).map((h) => h.textContent)).toEqual([
      'Eğitim Dağılımı',
      'Cinsiyet Dağılımı',
      'Aktif / Pasif Durumu',
    ]);

    const calendarRow = container.querySelector('.pd-grid-calendar');
    expect(calendarRow).toBeTruthy();
    expect(calendarRow.querySelector('.pd-calendar-card')).toBeTruthy();
    expect(calendarRow.querySelector('.pd-upcoming-card')).toBeTruthy();
    expect(Array.from(calendarRow.querySelectorAll('.pd-card-head h2')).map((h) => h.textContent)).toEqual([
      'Etkinlik Takvimi',
      'Yaklaşan Etkinlikler',
    ]);

    const latestSection = Array.from(container.querySelectorAll('.province-dashboard-main > .pd-card'))
      .find((section) => section.querySelector('h2')?.textContent === 'Son Eklenen Gönüllüler');
    expect(latestSection).toBeTruthy();
    expect(latestSection.querySelector('.pd-table')).toBeTruthy();
  });
});
