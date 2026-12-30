import fs from 'node:fs';
import path from 'node:path';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../components/G360PageShell', () => ({
  default: ({ title, subtitle, actions, children }) => (
    <div>
      <h1>{title}</h1>
      {subtitle && <p>{subtitle}</p>}
      {actions}
      {children}
    </div>
  ),
}));
vi.mock('../services/api', () => ({
  countApplications: vi.fn(),
  getApplications: vi.fn(),
  getStoredUser: vi.fn(),
}));

import { countApplications, getApplications, getStoredUser } from '../services/api';
import ApplicationsPage from './ApplicationsPage';

const applications = [
  { id: 1, name: 'Ayşe Ankara', phone: '05380000001', city: 'Ankara', provinceId: 6, provinceName: 'Ankara', education: 'Lisans', applicationDate: '2026-12-01T10:30:00.000Z', status: 'İşlem Bekliyor' },
  { id: 2, name: 'Zeynep Ankara', phone: '05380000002', city: 'Ankara', provinceId: 6, provinceName: 'Ankara', education: 'Yüksek Lisans', applicationDate: '2026-12-02T10:30:00.000Z', status: 'Reddedildi' },
];

const formatDateTime = (value) => new Date(value).toLocaleString('tr-TR', {
  day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
});

describe('ApplicationsPage – STK referans başvuru listesi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.location.hash = '#applications';
    getStoredUser.mockReturnValue({ role: 'IL_SORUMLUSU' });
    countApplications.mockImplementation(async (status) => {
      if (status === '') return 2;
      if (status === 'İşlem Bekliyor') return 1;
      if (status === 'Reddedildi') return 1;
      return 2;
    });
    getApplications.mockResolvedValue({
      applications,
      pagination: { total: 2, page: 1, totalPages: 2 },
    });
  });

  it('referans tasarımda 3 istatistik kartı, zaman segmenti, durum chip’leri ve tablo kolonlarını gösterir', async () => {
    const { container } = render(<ApplicationsPage />);

    expect(await screen.findByText('Ayşe Ankara')).toBeInTheDocument();
    expect(screen.getByText('Zeynep Ankara')).toBeInTheDocument();
    expect(screen.getByText('#00001')).toBeInTheDocument();
    expect(screen.getByText('05380000001')).toBeInTheDocument();
    expect(screen.getByText('05380000002')).toBeInTheDocument();
    expect(screen.getAllByText('Ankara').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Lisans')).toBeInTheDocument();
    expect(screen.getAllByText('İşlem Bekliyor').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('Reddedildi').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(formatDateTime(applications[0].applicationDate))).toBeInTheDocument();
    expect(screen.getByText(formatDateTime(applications[1].applicationDate))).toBeInTheDocument();

    const stats = container.querySelectorAll('.g360-stat');
    expect(stats).toHaveLength(3);
    expect(stats[0]).toHaveTextContent('Toplam başvuru');
    expect(stats[0].querySelector('strong')).toHaveTextContent('2');
    expect(stats[1]).toHaveTextContent('İşlem Bekliyor');
    expect(stats[1].querySelector('strong')).toHaveTextContent('1');
    expect(stats[2]).toHaveTextContent('Reddedilen');
    expect(stats[2].querySelector('strong')).toHaveTextContent('1');
    expect(container).not.toHaveTextContent('İncelemede');

    const timeFilter = screen.getByRole('tablist', { name: 'Zaman filtresi' });
    expect(timeFilter).toHaveTextContent('Tümü');
    expect(timeFilter).toHaveTextContent('Son 7 gün');
    expect(timeFilter).toHaveTextContent('Son 30 gün');

    expect(timeFilter.querySelector('button.active')).toHaveTextContent('Tümü');
    expect(timeFilter.querySelectorAll('button')).toHaveLength(3);
    expect(screen.getAllByRole('button', { name: 'Tümü' })).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'İşlem Bekliyor' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reddedildi' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Aktif Gönüllü' })).not.toBeInTheDocument();
    expect(screen.queryByText('Aktif Gönüllü')).not.toBeInTheDocument();

    const headers = Array.from(container.querySelectorAll('.g360-table thead th')).map((th) => th.textContent);
    expect(headers).toEqual(['Başvuru No', 'Ad Soyad', 'Telefon', 'Şehir', 'Eğitim', 'Başvuru Tarihi', 'Durum', '']);
    expect(screen.getAllByRole('link', { name: /başvurusunu incele/ })).toHaveLength(2);
    expect(screen.queryByRole('button', { name: /Kabul Et|Onayla|Reddet|Yeniden Değerlendir/ })).not.toBeInTheDocument();
    expect(countApplications).toHaveBeenCalledWith('');
    expect(countApplications).toHaveBeenCalledWith('İşlem Bekliyor');
    expect(countApplications).toHaveBeenCalledWith('Reddedildi');
    expect(countApplications).not.toHaveBeenCalledWith('Aktif Gönüllü');
    expect(countApplications).not.toHaveBeenCalledWith('İncelemede');
    expect(getApplications).toHaveBeenCalledWith(1, 20, '', 'tümü', '');
  });

  it('durum chip’i, zaman filtresi, arama ve sayfalama sunucu parametrelerini günceller; istatistik kartları filtreden bağımsız kalır', async () => {
    const { container } = render(<ApplicationsPage />);
    await screen.findByText('Ayşe Ankara');
    const statValues = () => Array.from(container.querySelectorAll('.g360-stat strong')).map((el) => el.textContent);
    expect(statValues()).toEqual(['2', '1', '1']);

    fireEvent.click(screen.getByRole('button', { name: 'İşlem Bekliyor' }));
    await waitFor(() => expect(getApplications).toHaveBeenCalledWith(1, 20, '', 'tümü', 'İşlem Bekliyor'));
    expect(statValues()).toEqual(['2', '1', '1']);
    expect(container.querySelectorAll('.g360-stat')[0]).toHaveTextContent('Toplam başvuru');
    expect(container.querySelectorAll('.g360-stat')[1]).toHaveTextContent('İşlem Bekliyor');
    expect(container.querySelectorAll('.g360-stat')[2]).toHaveTextContent('Reddedilen');

    fireEvent.click(screen.getByRole('button', { name: 'Reddedildi' }));
    await waitFor(() => expect(getApplications).toHaveBeenCalledWith(1, 20, '', 'tümü', 'Reddedildi'));
    expect(statValues()).toEqual(['2', '1', '1']);

    fireEvent.click(within(container.querySelector('.g360-chips')).getByRole('button', { name: 'Tümü' }));
    await waitFor(() => expect(getApplications).toHaveBeenCalledWith(1, 20, '', 'tümü', ''));
    expect(statValues()).toEqual(['2', '1', '1']);
    expect(countApplications).toHaveBeenCalledTimes(3);

    fireEvent.click(screen.getByRole('button', { name: 'Son 7 gün' }));
    await waitFor(() => expect(getApplications).toHaveBeenCalledWith(1, 20, '', 'hafta', ''));
    expect(statValues()).toEqual(['2', '1', '1']);

    fireEvent.click(screen.getByRole('button', { name: 'Sonraki ›' }));
    await waitFor(() => expect(getApplications).toHaveBeenCalledWith(2, 20, '', 'hafta', ''));
    expect(statValues()).toEqual(['2', '1', '1']);

    fireEvent.change(screen.getByLabelText('Başvuru ara'), { target: { value: 'Zeynep' } });
    await waitFor(() => expect(getApplications).toHaveBeenCalledWith(1, 20, 'Zeynep', 'hafta', ''), { timeout: 1500 });
    expect(statValues()).toEqual(['2', '1', '1']);
  });

  it('satıra tıklayınca ve klavye ile bağlantıya odaklanınca başvuru detayına gider', async () => {
    render(<ApplicationsPage />);
    fireEvent.click(await screen.findByText('Ayşe Ankara'));
    expect(window.location.hash).toBe('#application/1');

    window.location.hash = '#applications';
    const link = screen.getByRole('link', { name: 'Zeynep Ankara' });
    expect(link).toHaveAttribute('href', '#application/2');
    link.focus();
    expect(link).toHaveFocus();
    fireEvent.click(link);
    expect(window.location.hash).toBe('#application/2');

    const reviewLink = screen.getByRole('link', { name: 'Zeynep Ankara başvurusunu incele' });
    expect(reviewLink).toHaveAttribute('href', '#application/2');
    expect(reviewLink).toHaveTextContent('İncele');
  });

  it('mobil kart görünümü için hücre etiketlerini ve kapsamlı CSS kurallarını sağlar', async () => {
    const { container } = render(<ApplicationsPage />);
    await screen.findByText('Ayşe Ankara');

    const table = container.querySelector('table');
    expect(table).toHaveClass('g360-app-table');
    const firstRowCells = Array.from(container.querySelectorAll('tbody tr:first-child td'));
    expect(firstRowCells.map((cell) => cell.getAttribute('data-label'))).toEqual([
      'Başvuru No', 'Ad Soyad', 'Telefon', 'Şehir', 'Eğitim', 'Başvuru Tarihi', 'Durum', '',
    ]);

    const css = fs.readFileSync(path.resolve(process.cwd(), 'src/pages/G360Common.css'), 'utf8');
    expect(css).toMatch(/@media \(max-width: 760px\)[\s\S]*\.g360-app-table thead/);
    expect(css).toMatch(/\.g360-app-table tbody td::before \{ content: attr\(data-label\)/);
    expect(css).toMatch(/\.g360-app-table a\.g360-btn/);
    expect(css).not.toMatch(/(^|\n)a\.g360-btn/);
  });

  it('Yeni Başvuru bağlantısı mevcut başvuru formunu açar', async () => {
    render(<ApplicationsPage />);
    await screen.findByText('Ayşe Ankara');

    const newApplicationLink = screen.getByRole('link', { name: 'Yeni Başvuru' });
    expect(newApplicationLink).toHaveAttribute('href', '#data-entry');
  });

  it('ADMIN için inceleme alt başlığını, IL için salt-okunur alt başlığı gösterir', async () => {
    getStoredUser.mockReturnValue({ role: 'ADMIN' });
    const adminRender = render(<ApplicationsPage />);
    expect(await screen.findByText(/onaylayın veya reddedin/)).toBeInTheDocument();
    adminRender.unmount();

    getStoredUser.mockReturnValue({ role: 'IL_SORUMLUSU' });
    render(<ApplicationsPage />);
    expect(await screen.findByText('İlinize yapılan başvuruları inceleyin')).toBeInTheDocument();
  });
});
