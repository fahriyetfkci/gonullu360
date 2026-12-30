import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../components/Sidebar', () => ({ default: () => <div data-testid="sidebar" /> }));
vi.mock('../components/Navbar', () => ({ default: () => <div data-testid="navbar" /> }));
vi.mock('../services/api', () => ({
  getApplication: vi.fn(),
  getStoredUser: vi.fn(),
  updateApplicationStatus: vi.fn(),
}));

import { getApplication, getStoredUser, updateApplicationStatus } from '../services/api';
import ApplicationDetailPage from './ApplicationDetailPage';

const application = {
  id: 5,
  name: 'Ankara Başvuru',
  status: 'İşlem Bekliyor',
  applicationDate: '2026-12-01',
  education: 'Üniversite',
  city: 'Ankara',
  gender: 'Kadın',
  age: 24,
  phone: '0555 000 00 00',
  email: 'basvuru@example.com',
  address: 'Ankara',
  interests: ['Eğitim'],
  coverLetter: 'Merhaba',
  evaluationNote: null,
};

describe('başvuru detayı rol yetkileri ve referans düzeni', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.location.hash = '#application/5';
    getApplication.mockResolvedValue(application);
  });

  it('IL_SORUMLUSU tek kart düzeninde başvuruyu görüntüler ama onay/red butonlarını görmez', async () => {
    getStoredUser.mockReturnValue({ role: 'IL_SORUMLUSU' });

    render(<ApplicationDetailPage />);

    expect(await screen.findByRole('heading', { name: 'Başvuru Detayı' })).toBeInTheDocument();
    expect(screen.getByTestId('sidebar')).toBeInTheDocument();
    expect(screen.getByTestId('navbar')).toBeInTheDocument();
    expect(await screen.findByText('Ankara Başvuru')).toBeInTheDocument();
    expect(screen.getByText('#00005')).toBeInTheDocument();
    expect(screen.getByText('Başvuru bilgilerini salt okunur olarak inceleyebilirsiniz.')).toBeInTheDocument();

    for (const label of ['Başvuru Tarihi', 'Eğitim Düzeyi', 'Şehir', 'Cinsiyet', 'Yaş', 'Başvuru Durumu', 'Telefon', 'E-posta', 'Adres']) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    expect(screen.getByText('01.12.2026')).toBeInTheDocument();
    expect(screen.getByText('Üniversite')).toBeInTheDocument();
    expect(screen.getByText('24 yaşında')).toBeInTheDocument();
    expect(screen.getByText('0555 000 00 00')).toBeInTheDocument();
    expect(screen.getByText('basvuru@example.com')).toBeInTheDocument();
    expect(screen.getByText('İlgi Alanları')).toBeInTheDocument();
    expect(screen.getByText('Eğitim')).toBeInTheDocument();
    expect(screen.getByText('Ön Yazı')).toBeInTheDocument();
    expect(screen.getByText('Merhaba')).toBeInTheDocument();
    expect(screen.getAllByText('Ankara').length).toBeGreaterThanOrEqual(2);

    expect(screen.queryByRole('button', { name: 'Kabul Et' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reddet' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Yeniden Değerlendir' })).not.toBeInTheDocument();
    expect(updateApplicationStatus).not.toHaveBeenCalled();
  });

  it('ADMIN onay/red butonlarını görür ve durum güncelleyebilir', async () => {
    getStoredUser.mockReturnValue({ role: 'ADMIN' });
    updateApplicationStatus.mockResolvedValue({ status: 'Reddedildi' });

    render(<ApplicationDetailPage />);

    expect(await screen.findByText('Ankara Başvuru')).toBeInTheDocument();
    expect(screen.getByText('Başvuru bilgilerini ve mevcut durumunu inceleyebilirsiniz.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Kabul Et' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reddet' }));
    expect(updateApplicationStatus).toHaveBeenCalledWith('5', 'Reddedildi');
  });

  it('Reddedilen başvuruda Yeniden Değerlendir yalnızca ADMIN için görünür', async () => {
    getApplication.mockResolvedValue({ ...application, status: 'Reddedildi' });

    getStoredUser.mockReturnValue({ role: 'IL_SORUMLUSU' });
    const { unmount } = render(<ApplicationDetailPage />);
    expect(await screen.findByText('Ankara Başvuru')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Yeniden Değerlendir' })).not.toBeInTheDocument();
    expect(screen.queryByText('Bu başvuru reddedilmiş.')).not.toBeInTheDocument();
    unmount();

    getStoredUser.mockReturnValue({ role: 'ADMIN' });
    render(<ApplicationDetailPage />);
    expect(await screen.findByText('Ankara Başvuru')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Yeniden Değerlendir' })).toBeInTheDocument();
    expect(screen.getByText('Bu başvuru reddedilmiş.')).toBeInTheDocument();
  });

  it('değerlendirme notu varsa gösterir; yoksa göstermez', async () => {
    getStoredUser.mockReturnValue({ role: 'IL_SORUMLUSU' });
    const { unmount } = render(<ApplicationDetailPage />);
    expect(await screen.findByText('Ankara Başvuru')).toBeInTheDocument();
    expect(screen.queryByText('Değerlendirme Notu')).not.toBeInTheDocument();
    unmount();

    getApplication.mockResolvedValue({ ...application, evaluationNote: 'Uygun bulundu.' });
    render(<ApplicationDetailPage />);
    expect(await screen.findByText('Değerlendirme Notu')).toBeInTheDocument();
    expect(screen.getByText('Uygun bulundu.')).toBeInTheDocument();
  });

  it('mobil ve masaüstü için responsive padding, grid ve başlık sarmalama stilleri kullanır', async () => {
    getStoredUser.mockReturnValue({ role: 'IL_SORUMLUSU' });
    const { container } = render(<ApplicationDetailPage />);
    expect(await screen.findByText('Ankara Başvuru')).toBeInTheDocument();

    const main = container.querySelector('main');
    expect(main.style.padding).toContain('clamp(');
    const card = main.children[1];
    expect(card.style.padding).toContain('clamp(');

    const header = screen.getByRole('heading', { name: 'Ankara Başvuru' }).parentElement.parentElement;
    expect(header.style.flexWrap).toBe('wrap');

    const grid = screen.getByText('Başvuru Tarihi').parentElement.parentElement;
    expect(grid.style.gridTemplateColumns).toContain('minmax(min(100%,150px),1fr)');
    expect(main.textContent).not.toMatch(/Kabul Et|Reddet|Yeniden Değerlendir/);
  });
});
