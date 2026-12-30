import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../services/api', () => ({
  getManagedEvents: vi.fn(),
  getStoredUser: vi.fn(),
  countApplications: vi.fn().mockResolvedValue(0),
  getNotifications: vi.fn().mockResolvedValue({ notifications: [], unreadCount: 0 }),
  markNotificationRead: vi.fn(),
  logout: vi.fn(),
}));

import { getManagedEvents, getStoredUser } from '../services/api';
import EventOverviewPage from './EventOverviewPage';

const upcomingEvent = {
  id: 1,
  name: 'Ankara Etkinliği',
  date: '2027-07-10',
  startsAt: '2027-07-10T09:00:00+03:00',
  endsAt: '2027-07-10T12:00:00+03:00',
  timezone: 'Europe/Istanbul',
  status: 'SCHEDULED',
  type: 'IN_PERSON',
  address: 'Ankara',
  capacity: 10,
  groups: [{ id: 1, name: 'Genel', color: '#00ad87' }],
};

const pastEvent = {
  id: 2,
  name: 'İzmir Geçmiş Etkinliği',
  date: '2025-03-05',
  startsAt: '2025-03-05T09:00:00+03:00',
  endsAt: '2025-03-05T12:00:00+03:00',
  timezone: 'Europe/Istanbul',
  status: 'COMPLETED',
  type: 'IN_PERSON',
  address: 'İzmir',
  capacity: 40,
  groups: [],
};

const totalsByStatus = { '': 2, SCHEDULED: 1, COMPLETED: 1, CANCELLED: 0 };

function mockEvents({ items = [upcomingEvent, pastEvent], total = items.length } = {}) {
  getManagedEvents.mockImplementation(async (params = {}) => {
    if (params.limit === 1) {
      return { items: [], pagination: { total: totalsByStatus[params.status || ''] ?? 0, page: 1, limit: 1 } };
    }
    return { items, pagination: { total, page: params.page || 1, limit: params.limit || 10 } };
  });
}

describe('EventOverviewPage – STK referans Etkinlik Yönetimi listesi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.location.hash = '';
    getStoredUser.mockReturnValue({ role: 'IL_SORUMLUSU', name: 'Demo İl Sorumlusu' });
    mockEvents();
  });

  it('STK başlık alanı, dört istatistik kartı, arama/filtre ve tabloyu gösterir', async () => {
    render(<EventOverviewPage />);

    expect(await screen.findByRole('heading', { level: 2, name: 'Etkinlik Yönetimi' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 1, name: 'Etkinlik Yönetimi' })).not.toBeInTheDocument();
    expect(screen.getByText('Etkinlikleri planlayın, durumlarını ve katılımcılarını takip edin')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Yeni etkinlik/ })).toBeInTheDocument();

    const stats = screen.getByRole('region', { name: 'Etkinlik özeti' });
    expect(within(stats).getByText('Toplam etkinlik')).toBeInTheDocument();
    expect(within(stats).getByText('Planlanan')).toBeInTheDocument();
    expect(within(stats).getByText('Tamamlanan')).toBeInTheDocument();
    expect(within(stats).getByText('İptal edilen')).toBeInTheDocument();
    await waitFor(() => expect(within(stats).getAllByText('1').length).toBeGreaterThanOrEqual(2));
    expect(within(stats).getByText('2')).toBeInTheDocument();

    expect(screen.getByText('Kayıtlı Etkinlikler')).toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: 'Etkinlik ara' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Duruma göre filtrele' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Genel Etkinlik Görevleri' })).not.toBeInTheDocument();
    expect(document.querySelector('.event-tasks-card')).toBeNull();

    const table = screen.getByRole('table');
    expect(within(table).getByRole('columnheader', { name: 'Etkinlik' })).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: 'Tarih ve saat' })).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: 'Gruplar' })).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: 'Kontenjan' })).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: 'Durum' })).toBeInTheDocument();
    expect(within(table).getByRole('button', { name: 'Ankara Etkinliği' })).toBeInTheDocument();
    expect(within(table).getByText('Planlandı')).toBeInTheDocument();
    expect(within(table).getByText('Tamamlandı')).toBeInTheDocument();
    expect(within(table).getByText('10 kişi')).toBeInTheDocument();
    expect(within(table).queryByText('Sınırsız')).not.toBeInTheDocument();
    expect(within(table).getByText('40 kişi')).toBeInTheDocument();
  });

  it('Yeni etkinlik butonu events/new adresine gider', async () => {
    render(<EventOverviewPage />);
    fireEvent.click(await screen.findByRole('button', { name: /Yeni etkinlik/ }));
    expect(window.location.hash).toBe('#events/new');
  });

  it('Planlanan ve Tamamlanan istatistikleri STK ikonlarını kullanır; ilk mobil hücrede ek etiket yoktur', async () => {
    render(<EventOverviewPage />);
    await screen.findByRole('button', { name: 'Ankara Etkinliği' });

    const stats = screen.getByRole('region', { name: 'Etkinlik özeti' });
    const planned = within(stats).getByText('Planlanan').closest('.stk-stat');
    const completed = within(stats).getByText('Tamamlanan').closest('.stk-stat');
    expect(planned.innerHTML).toContain('M3 12h4l3 8 4-16 3 8h4');
    expect(completed.innerHTML).toContain('M9 11h6');

    const firstCell = screen.getByRole('table').querySelector('tbody tr td');
    expect(firstCell).not.toHaveAttribute('data-label');
  });

  it('etkinlik adına tıklayınca detaya gider', async () => {
    render(<EventOverviewPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Ankara Etkinliği' }));
    expect(window.location.hash).toBe('#events/1');
  });

  it('arama ve durum filtresi sunucu parametrelerini günceller', async () => {
    render(<EventOverviewPage />);
    await screen.findByRole('button', { name: 'Ankara Etkinliği' });

    fireEvent.change(screen.getByRole('searchbox', { name: 'Etkinlik ara' }), { target: { value: 'Ankara' } });
    await waitFor(() => expect(getManagedEvents).toHaveBeenCalledWith(expect.objectContaining({ search: 'Ankara', page: 1, limit: 10 })));

    fireEvent.click(screen.getByRole('button', { name: 'Tamamlanan' }));
    await waitFor(() => expect(getManagedEvents).toHaveBeenCalledWith(expect.objectContaining({ status: 'COMPLETED', page: 1, limit: 10 })));
  });

  it('sayfalama kontrolleri sonraki sayfayı yükler', async () => {
    mockEvents({ items: [upcomingEvent, pastEvent], total: 25 });
    render(<EventOverviewPage />);
    await screen.findByRole('button', { name: 'Ankara Etkinliği' });

    expect(screen.getByText('25 etkinlik, sayfa 1 / 3')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Sonraki' }));
    await waitFor(() => expect(getManagedEvents).toHaveBeenCalledWith(expect.objectContaining({ page: 2, limit: 10 })));
    expect(await screen.findByText('25 etkinlik, sayfa 2 / 3')).toBeInTheDocument();
  });

  it('VOLUNTEER için Yeni etkinlik butonunu gizler, listeyi gösterir', async () => {
    getStoredUser.mockReturnValue({ role: 'VOLUNTEER' });
    render(<EventOverviewPage />);

    expect(await screen.findByRole('heading', { level: 2, name: 'Etkinlik Yönetimi' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Yeni etkinlik/ })).not.toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Ankara Etkinliği' })).toBeInTheDocument();
  });

  it('ADMIN ve IL_SORUMLUSU için Yeni etkinlik butonunu gösterir', async () => {
    getStoredUser.mockReturnValue({ role: 'ADMIN' });
    const adminRender = render(<EventOverviewPage />);
    expect(await screen.findByRole('button', { name: /Yeni etkinlik/ })).toBeInTheDocument();
    adminRender.unmount();

    getStoredUser.mockReturnValue({ role: 'IL_SORUMLUSU' });
    render(<EventOverviewPage />);
    expect(await screen.findByRole('button', { name: /Yeni etkinlik/ })).toBeInTheDocument();
  });

  it('etkinlik yoksa boş durum mesajını gösterir', async () => {
    mockEvents({ items: [], total: 0 });
    render(<EventOverviewPage />);

    expect(await screen.findByText(/Henüz etkinlik yok/)).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('filtre sonucu boşsa arama/filtre mesajı gösterir', async () => {
    mockEvents({ items: [], total: 0 });
    render(<EventOverviewPage />);
    await screen.findByText(/Henüz etkinlik yok/);
    fireEvent.click(screen.getByRole('button', { name: 'İptal edilen' }));

    expect(await screen.findByText('Aramanızla eşleşen etkinlik yok.')).toBeInTheDocument();
  });

  it('yükleme hatasını rol=alert ile gösterir ve tekrar dener', async () => {
    getManagedEvents.mockImplementation(async (params = {}) => {
      if (params.limit === 1) return { items: [], pagination: { total: 0 } };
      throw { response: { data: { error: 'Sunucu hatası' } } };
    });
    render(<EventOverviewPage />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Sunucu hatası');
    fireEvent.click(screen.getByRole('button', { name: 'Tekrar dene' }));
    await waitFor(() => expect(getManagedEvents.mock.calls.filter(([params]) => params?.limit === 10).length).toBeGreaterThanOrEqual(2));
  });
});
