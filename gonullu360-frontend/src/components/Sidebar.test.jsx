import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../services/api', () => ({
  countApplications: vi.fn(),
  getStoredUser: vi.fn(),
  logout: vi.fn(),
}));

import { countApplications, getStoredUser, logout } from '../services/api';
import Sidebar from './Sidebar';

describe('Sidebar – çıkış konumu', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    window.location.hash = '';
    countApplications.mockResolvedValue(0);
    getStoredUser.mockReturnValue({ role: 'IL_SORUMLUSU' });
  });

  it('STK PRESIDENT/COORDINATOR menüsünde Çıkış ayrı bölümde en altta gösterilir', async () => {
    render(<Sidebar />);
    const nav = screen.getByRole('navigation', { name: 'Ana menü' });
    const logoutButton = await screen.findByRole('button', { name: 'Çıkış' });
    const navButtons = within(nav).getAllByRole('button');

    expect(navButtons.map((button) => button.textContent.trim())).toEqual([
      'Anasayfa',
      'Gönüllü Listesi',
      'Gönüllü Ara',
      'Gönüllü Gruplama',
      'Etkinlik Yönetimi',
      'Başvurular',
      'Veri Girişi',
      'Güvenlik ve Yedekleme',
      'Ayarlar',
    ]);
    expect(within(nav).queryByRole('button', { name: 'Çıkış' })).not.toBeInTheDocument();
    expect(navButtons).toHaveLength(new Set(navButtons.map((button) => button.textContent.trim())).size);
    expect(logoutButton.closest('aside.app-sidebar')).toBeInTheDocument();
    expect(logoutButton.closest('.sidebar-logout')).toBeInTheDocument();
    expect(logoutButton).toHaveStyle({ color: 'rgb(231, 76, 60)' });
  });

  it('IL menüsü STK PRESIDENT/COORDINATOR gruplanmış dış kabuğunda yalnızca yetkili sayfaları birer kez gösterir', async () => {
    render(<Sidebar />);
    await screen.findByRole('button', { name: 'Çıkış' });

    for (const section of ['GENEL', 'GÖNÜLLÜLER', 'OPERASYON', 'YÖNETİM']) {
      expect(screen.getAllByText(section)).toHaveLength(1);
    }
    expect(screen.queryByText('İLETİŞİM')).not.toBeInTheDocument();
    expect(screen.queryByText('Menü')).not.toBeInTheDocument();
    for (const label of ['Anasayfa', 'Gönüllü Listesi', 'Gönüllü Ara', 'Gönüllü Gruplama', 'Etkinlik Yönetimi', 'Başvurular', 'Veri Girişi', 'Güvenlik ve Yedekleme', 'Ayarlar', 'Çıkış']) {
      expect(screen.getAllByRole('button', { name: label })).toHaveLength(1);
    }
    for (const unauthorized of ['Raporlar', 'Gönüllü Haritası', 'Form Yönetimi', 'Bildirim ve İletişim', 'Kullanıcılar ve Yetkileri']) {
      expect(screen.queryByText(unauthorized)).not.toBeInTheDocument();
    }

    fireEvent.click(screen.getByRole('button', { name: 'Gönüllü Gruplama' }));
    expect(window.location.hash).toBe('#volunteer-groups');
  });

  it('IL menüsünde Veri Girişi tıklanınca dönemsel rapor ekranına yönlendirir', async () => {
    render(<Sidebar />);
    const dataEntryButton = await screen.findByRole('button', { name: 'Veri Girişi' });

    fireEvent.click(dataEntryButton);

    expect(window.location.hash).toBe('#data-entry/records');
  });

  it('dönemsel rapor rotasında Veri Girişi aktif menü olarak işaretlenir', async () => {
    window.location.hash = '#data-entry/records';
    render(<Sidebar />);

    const active = await screen.findByRole('button', { name: 'Veri Girişi' });
    expect(active).toHaveAttribute('aria-current', 'page');
  });

  it('etkinlik rotalarında Etkinlik Yönetimi aktif menü olarak işaretlenir', async () => {
    window.location.hash = '#events/12';
    render(<Sidebar />);
    const active = await screen.findByRole('button', { name: 'Etkinlik Yönetimi' });
    expect(active).toHaveAttribute('aria-current', 'page');
  });

  it('Çıkış butonuna tıklanınca oturumu kapatır', async () => {
    render(<Sidebar />);
    fireEvent.click(await screen.findByRole('button', { name: 'Çıkış' }));
    expect(logout).toHaveBeenCalledTimes(1);
  });
});

describe('Sidebar – mobil çekmece rol kapsamı', () => {
  const mockMatchMedia = (matches) => {
    window.matchMedia = vi.fn().mockImplementation((query) => ({
      matches,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
    }));
  };

  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    window.location.hash = '';
    countApplications.mockResolvedValue(0);
    mockMatchMedia(true);
  });

  it('IL_SORUMLUSU mobilde menü butonu ve çekmece davranışı alır', () => {
    getStoredUser.mockReturnValue({ role: 'IL_SORUMLUSU' });
    const { container } = render(<Sidebar />);

    expect(screen.getByRole('button', { name: 'Menüyü aç' })).toBeInTheDocument();
    expect(container.querySelector('.app-menu img')).toBeInTheDocument();
    // Kapalı çekmece visibility:hidden olduğu için erişilebilirlik ağacında görünmez; DOM üzerinden kontrol edilir.
    const aside = container.querySelector('aside[aria-label="Ana menü"]');
    expect(aside).toHaveClass('app-sidebar');
    expect(aside.style.transform).toBe('translateX(-100%)');
    expect(aside.style.visibility).toBe('hidden');

    fireEvent.click(screen.getByRole('button', { name: 'Menüyü aç' }));
    expect(aside.style.transform).toBe('none');
    expect(aside.style.visibility).toBe('visible');
    expect(aside).toHaveClass('is-open');
    expect(screen.getByRole('button', { name: 'Menüyü kapat' })).toBeInTheDocument();
  });

  it.each(['ADMIN', 'YÖNETİCİ', 'VOLUNTEER'])('%s rolünde mobil çekmece davranışı uygulanmaz', (role) => {
    getStoredUser.mockReturnValue({ role });
    const { container } = render(<Sidebar />);

    expect(screen.queryByRole('button', { name: 'Menüyü aç' })).not.toBeInTheDocument();
    const aside = container.querySelector('aside[aria-label="Ana menü"]');
    expect(aside).toBeInTheDocument();
    expect(aside.style.transform).toBe('');
    expect(aside.style.visibility).toBe('');
    expect(aside.style.width).toBe('220px');
  });
});
