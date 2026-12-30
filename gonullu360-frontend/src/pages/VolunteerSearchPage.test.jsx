import fs from 'node:fs';
import path from 'node:path';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../components/Sidebar', () => ({ default: () => <div /> }));
vi.mock('../components/Navbar', () => ({ default: () => <div /> }));
vi.mock('../services/api', () => ({
  getProvinceDashboard: vi.fn(),
  getStoredUser: vi.fn(),
  getVolunteers: vi.fn(),
}));

import { getProvinceDashboard, getStoredUser, getVolunteers } from '../services/api';
import VolunteerSearchPage from './VolunteerSearchPage';

const result = {
  id: 7,
  name: 'Ayşe Yılmaz',
  volunteerCode: '#00007',
  city: 'İstanbul',
  education: 'Lisans',
  age: 25,
  date: '2026-03-01T00:00:00.000Z',
  active: 1,
};

describe('Gönüllü Ara sayfası', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    getStoredUser.mockReturnValue({ role: 'IL_SORUMLUSU', provinceName: 'İstanbul' });
    getProvinceDashboard.mockResolvedValue({
      province: { id: 34, name: 'İstanbul' },
      volunteers: { total: 12, active: 10, passive: 2 },
    });
    getVolunteers.mockResolvedValue({
      volunteers: [result],
      pagination: { total: 1, page: 1, totalPages: 1 },
      scope: { provinceId: 34, provinceName: 'İstanbul' },
    });
  });

  it('IL kapsamını ve özet sayıları gösterir, 2 karakterden önce arama yapmaz', async () => {
    render(<VolunteerSearchPage />);

    expect(screen.getByRole('heading', { name: 'Gönüllü Ara' })).toBeInTheDocument();
    expect(screen.getByText(/İstanbul ilindeki gönüllülerde/)).toBeInTheDocument();
    expect(await screen.findByText('12')).toBeInTheDocument();
    expect(screen.getByText('10')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText(/En az 2 karakter girerek/)).toBeInTheDocument();
    expect(getVolunteers).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Gönüllü ara'), { target: { value: 'A' } });
    await new Promise(resolve => setTimeout(resolve, 350));
    expect(getVolunteers).not.toHaveBeenCalled();
  });

  it('kendi ilindeki gönüllülerde arar, sonuçları listeler ve profile yönlendirir', async () => {
    render(<VolunteerSearchPage />);
    fireEvent.change(screen.getByLabelText('Gönüllü ara'), { target: { value: 'Ayşe' } });

    await waitFor(() => expect(getVolunteers).toHaveBeenCalledWith({
      search: 'Ayşe',
      status: '',
      page: 1,
      limit: 20,
      sortField: 'fullName',
      sortDirection: 'asc',
    }), { timeout: 1500 });
    const requestParams = getVolunteers.mock.calls[0][0];
    expect(requestParams).not.toHaveProperty('provinceId');
    expect(requestParams).not.toHaveProperty('organizationId');

    expect(await screen.findByText('Ayşe Yılmaz')).toBeInTheDocument();
    expect(screen.getByText('#00007')).toBeInTheDocument();
    expect(screen.getAllByText('Aktif').length).toBeGreaterThanOrEqual(1);
    const nameLink = screen.getByRole('link', { name: 'Ayşe Yılmaz' });
    expect(nameLink).toHaveAttribute('href', '#profile/7');
    const profileLink = screen.getByRole('link', { name: 'Ayşe Yılmaz profilini aç' });
    expect(profileLink).toHaveAttribute('href', '#profile/7');
    expect(profileLink).toHaveTextContent('Profili Aç');

    nameLink.focus();
    expect(nameLink).toHaveFocus();
    fireEvent.click(nameLink);
    expect(localStorage.getItem('selectedVolunteerId')).toBe('7');
    localStorage.removeItem('selectedVolunteerId');
    profileLink.focus();
    expect(profileLink).toHaveFocus();
    fireEvent.click(profileLink);
    expect(localStorage.getItem('selectedVolunteerId')).toBe('7');
  });

  it('mobil kart görünümü için hücre etiketlerini ve bu sayfaya özel CSS kurallarını sağlar', async () => {
    const { container } = render(<VolunteerSearchPage />);
    fireEvent.change(screen.getByLabelText('Gönüllü ara'), { target: { value: 'Ayşe' } });
    await screen.findByText('Ayşe Yılmaz');

    const table = container.querySelector('table');
    expect(table).toHaveClass('vs-results-table');
    const cells = Array.from(container.querySelectorAll('.vs-results-table tbody tr:first-child td'));
    expect(cells.map((cell) => cell.getAttribute('data-label'))).toEqual([
      'Gönüllü', 'İl', 'Eğitim', 'Yaş', 'Kayıt Tarihi', 'Durum', '',
    ]);

    const css = fs.readFileSync(path.resolve(process.cwd(), 'src/pages/VolunteerSearchPage.css'), 'utf8');
    expect(css).toMatch(/@media \(max-width: 760px\)[\s\S]*\.vs-results-table thead/);
    expect(css).toMatch(/\.vs-results-table tbody td::before \{ content: attr\(data-label\)/);
    expect(css).toMatch(/\.vs-results-table tbody td\[data-label=""\] a \{ width: 100%/);
  });

  it('durum filtresi ve sayfalama sunucu parametrelerini günceller', async () => {
    getVolunteers
      .mockResolvedValueOnce({
        volunteers: [result],
        pagination: { total: 25, page: 1, totalPages: 2 },
        scope: { provinceName: 'İstanbul' },
      })
      .mockResolvedValue({
        volunteers: [result],
        pagination: { total: 25, page: 2, totalPages: 2 },
        scope: { provinceName: 'İstanbul' },
      });
    render(<VolunteerSearchPage />);
    fireEvent.change(screen.getByLabelText('Gönüllü ara'), { target: { value: 'Ayşe' } });
    expect(await screen.findByText('25 sonuç bulundu · “Ayşe”')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Pasif' }));
    await waitFor(() => expect(getVolunteers).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'Pasif Gönüllü', page: 1 })));

    fireEvent.click(screen.getByRole('button', { name: 'Sonraki ›' }));
    await waitFor(() => expect(getVolunteers).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 })));
  });

  it('arama hatasında uyarı gösterir ve tekrar dener', async () => {
    getVolunteers
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce({ volunteers: [result], pagination: { total: 1, page: 1, totalPages: 1 }, scope: { provinceName: 'İstanbul' } });
    render(<VolunteerSearchPage />);
    fireEvent.change(screen.getByLabelText('Gönüllü ara'), { target: { value: 'Ayşe' } });

    expect(await screen.findByRole('alert')).toHaveTextContent('Gönüllü arama sonuçları yüklenemedi');
    fireEvent.click(screen.getByRole('button', { name: 'Tekrar Dene' }));
    expect(await screen.findByText('Ayşe Yılmaz')).toBeInTheDocument();
    expect(getVolunteers).toHaveBeenCalledTimes(2);
  });

  it('sonuç yoksa boş durum mesajı gösterir', async () => {
    getVolunteers.mockResolvedValue({ volunteers: [], pagination: { total: 0, page: 1, totalPages: 1 }, scope: { provinceName: 'İstanbul' } });
    render(<VolunteerSearchPage />);
    fireEvent.change(screen.getByLabelText('Gönüllü ara'), { target: { value: 'Kimse' } });

    expect(await screen.findByText('Sonuç bulunamadı')).toBeInTheDocument();
    expect(screen.getByText(/İstanbul ilinde gönüllü bulunamadı/)).toBeInTheDocument();
  });
});
