import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockAuthState = vi.hoisted(() => ({ role: 'IL_SORUMLUSU' }));

vi.mock('../services/api', () => ({
  getNotifications: vi.fn(),
  getStoredUser: vi.fn(),
  markAllNotificationsRead: vi.fn(),
  markNotificationRead: vi.fn(),
  logout: vi.fn(),
}));

vi.mock('../features/auth/AuthProvider', () => ({
  useAuth: () => ({ user: { role: mockAuthState.role } }),
}));

import { getNotifications, getStoredUser, markAllNotificationsRead, markNotificationRead } from '../services/api';
import { ThemeProvider } from '../features/theme/ThemeProvider';
import Navbar from './Navbar';

const mockNotifications = (items, unreadCount = items.filter(item => item.read === 0).length) => {
  getNotifications.mockResolvedValue({ notifications: items, unreadCount });
};

describe('Navbar – bildirimler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    mockAuthState.role = 'IL_SORUMLUSU';
    window.history.replaceState(null, '', '#');
    getStoredUser.mockReturnValue({ name: 'Yönetici', role: 'ADMIN', photo: null });
    markNotificationRead.mockResolvedValue({ message: 'ok' });
    markAllNotificationsRead.mockResolvedValue({ message: 'Tüm bildirimler okundu olarak işaretlendi' });
  });

  afterEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    window.history.replaceState(null, '', '#');
  });

  it('okunmamış bildirim sayısını gösterir', async () => {
    mockNotifications([
      { id: 1, message: 'Etkinlik yaklaşıyor', type: 'EVENT_APPROACHING', eventId: 9, read: 0 },
      { id: 2, message: 'Okunmuş', type: 'EVENT_COMPLETED', eventId: 8, read: 1 },
    ], 1);

    render(<Navbar />);

    expect(await screen.findByText('1')).toBeInTheDocument();
  });

  it('etkinlik bildirimine tıklayınca okundu yapar ve detaya gider', async () => {
    mockNotifications([
      { id: 1, message: 'Etkinlik yaklaşıyor', type: 'EVENT_APPROACHING', eventId: 9, read: 0 },
    ]);

    render(<Navbar />);
    fireEvent.click(await screen.findByText('🔔'));
    fireEvent.click(await screen.findByText('Etkinlik yaklaşıyor'));

    await waitFor(() => expect(markNotificationRead).toHaveBeenCalledWith(1));
    expect(window.location.hash).toBe('#events/9');
  });

  it('form gönderimi bildirimine tıklayınca form cevaplarına gider', async () => {
    mockNotifications([
      { id: 2, message: 'Yeni form yanıtı', type: 'FORM_SUBMISSION', formId: 4, read: 0 },
    ]);

    render(<Navbar />);
    fireEvent.click(await screen.findByText('🔔'));
    fireEvent.click(await screen.findByText('Yeni form yanıtı'));

    await waitFor(() => expect(markNotificationRead).toHaveBeenCalledWith(2));
    expect(window.location.hash).toBe('#forms/responses/4');
  });

  it('IL için STK profil alanını gösterir ve bildirimleri açar', async () => {
    getStoredUser.mockReturnValue({ name: 'Demo İl Sorumlusu', role: 'IL_SORUMLUSU', photo: null });
    mockNotifications([
      { id: 3, message: 'İstanbul etkinliği yaklaşıyor', type: 'EVENT_APPROACHING', eventId: 115, read: 0 },
    ], 1);

    render(<Navbar />);

    expect(await screen.findByRole('button', { name: 'Hesap menüsü, Demo İl Sorumlusu' })).toBeInTheDocument();
    expect(screen.getByText('Demo İl Sorumlusu')).toBeInTheDocument();
    expect(screen.queryByText('Dİ')).not.toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: /^Bildirimler/ }));
    expect(await screen.findByText('İstanbul etkinliği yaklaşıyor')).toBeInTheDocument();

    fireEvent.click(screen.getByText('İstanbul etkinliği yaklaşıyor'));
    await waitFor(() => expect(markNotificationRead).toHaveBeenCalledWith(3));
    expect(window.location.hash).toBe('#events/115');
  });

  it('IL profil menüsünde Profilim, Güvenlik ve Çıkış Yap seçeneklerini gösterir', async () => {
    getStoredUser.mockReturnValue({ name: 'Demo İl Sorumlusu', role: 'IL_SORUMLUSU', photo: null });
    mockNotifications([], 0);

    render(<Navbar />);

    fireEvent.click(await screen.findByText('Demo İl Sorumlusu'));
    expect(screen.getByText('Profilim')).toBeInTheDocument();
    expect(screen.getByText('Güvenlik')).toBeInTheDocument();
    expect(screen.getByText('Çıkış Yap')).toBeInTheDocument();
    expect(screen.queryByText('Ayarlar')).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('Güvenlik'));
    expect(window.location.hash).toBe('#security');
  });

  it('bildirim yüklemesi hata verirse hatayı gizlemez ve tekrar dener', async () => {
    getNotifications
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce({
        notifications: [{ id: 5, message: 'Tekrar deneme sonrası bildirim', type: 'EVENT_APPROACHING', eventId: 12, read: 0 }],
        unreadCount: 1,
      });

    render(<Navbar />);

    fireEvent.click(await screen.findByText('🔔'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Bildirimler yüklenemedi.');
    fireEvent.click(screen.getByText('Tekrar Dene'));

    expect(await screen.findByText('Tekrar deneme sonrası bildirim')).toBeInTheDocument();
  });

  it('bildirim paneli açılıp kapanır ve dışarı tıklanınca kapanır', async () => {
    mockNotifications([
      { id: 6, message: 'Panel açma testi', type: 'EVENT_APPROACHING', eventId: 20, read: 0 },
    ], 1);

    const { container } = render(<Navbar />);

    fireEvent.click(await screen.findByText('🔔'));
    expect(await screen.findByText('Panel açma testi')).toBeInTheDocument();

    fireEvent.click(screen.getByText('🔔'));
    expect(screen.queryByText('Panel açma testi')).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('🔔'));
    expect(await screen.findByText('Panel açma testi')).toBeInTheDocument();
    fireEvent.mouseDown(container.querySelector('.g360-theme-scope') || container);
    expect(screen.queryByText('Panel açma testi')).not.toBeInTheDocument();
  });

  it('Tümünü okundu say başarılı olunca tüm bildirimleri okundu yapar ve sayacı sıfırlar', async () => {
    mockNotifications([
      { id: 7, message: 'Birinci bildirim', type: 'EVENT_APPROACHING', eventId: 21, read: 0 },
      { id: 8, message: 'İkinci bildirim', type: 'EVENT_APPROACHING', eventId: 22, read: 0 },
    ], 5);

    render(<Navbar />);
    expect(await screen.findByText('5')).toBeInTheDocument();

    fireEvent.click(screen.getByText('🔔'));
    fireEvent.click(await screen.findByRole('button', { name: 'Tümünü okundu say' }));

    await waitFor(() => expect(markAllNotificationsRead).toHaveBeenCalledTimes(1));
    expect(screen.queryByText('5')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tümünü okundu say' })).toBeDisabled();
    expect(markNotificationRead).not.toHaveBeenCalled();
  });

  it('Tümünü okundu say hata verirse mesaj gösterir ve sayacı korur', async () => {
    markAllNotificationsRead.mockRejectedValueOnce({
      response: { data: { error: 'Yetkisiz işlem' } },
    });
    mockNotifications([
      { id: 9, message: 'Okunmamış bildirim', type: 'EVENT_APPROACHING', eventId: 23, read: 0 },
    ], 1);

    render(<Navbar />);
    expect(await screen.findByText('1')).toBeInTheDocument();

    fireEvent.click(screen.getByText('🔔'));
    fireEvent.click(await screen.findByRole('button', { name: 'Tümünü okundu say' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Yetkisiz işlem');
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tümünü okundu say' })).toBeEnabled();
  });

  it('Tümünü okundu say isteği sürerken ikinci kez istek göndermez', async () => {
    let resolveRequest;
    markAllNotificationsRead.mockReturnValueOnce(new Promise((resolve) => { resolveRequest = resolve; }));
    mockNotifications([
      { id: 10, message: 'Bekleyen bildirim', type: 'EVENT_APPROACHING', eventId: 24, read: 0 },
    ], 1);

    render(<Navbar />);
    expect(await screen.findByText('1')).toBeInTheDocument();

    fireEvent.click(screen.getByText('🔔'));
    const markAllButton = await screen.findByRole('button', { name: 'Tümünü okundu say' });
    fireEvent.click(markAllButton);
    await waitFor(() => expect(markAllButton).toBeDisabled());
    fireEvent.click(markAllButton);
    expect(markAllNotificationsRead).toHaveBeenCalledTimes(1);

    resolveRequest({ message: 'ok' });
    await waitFor(() => expect(screen.queryByText('1')).not.toBeInTheDocument());
  });
});

describe('Navbar – tema değiştirici', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    mockAuthState.role = 'IL_SORUMLUSU';
    window.history.replaceState(null, '', '#dashboard');
    getStoredUser.mockReturnValue({ name: 'Demo İl Sorumlusu', role: 'IL_SORUMLUSU', photo: null });
    mockNotifications([], 0);
  });

  afterEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    window.history.replaceState(null, '', '#');
  });

  it('üst bar yerleşimi: tema ay ikonu → bildirim zili → profil alanı (en sağda); tema seçimi profil menüsünde değil', () => {
    const { container } = render(<ThemeProvider><Navbar /></ThemeProvider>);
    const topbar = container.querySelector('.g360-theme-scope').firstElementChild;
    const profileButton = screen.getByRole('button', { name: 'Hesap menüsü, Demo İl Sorumlusu' });
    const themeButton = screen.getByRole('button', { name: 'Karanlık moda geç' });
    const bell = screen.getByRole('button', { name: /^Bildirimler/ });

    expect(topbar.lastElementChild).toBe(profileButton);
    expect(themeButton.compareDocumentPosition(bell) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(bell.compareDocumentPosition(profileButton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(profileButton).toHaveTextContent('Demo İl Sorumlusu');
    const bellSvg = bell.querySelector('svg');
    const bellPaths = Array.from(bell.querySelectorAll('svg path'));
    expect(bellPaths).toHaveLength(1);
    expect(bellPaths[0].getAttribute('d')).toBe('M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 1.500h-15zM10 20.500h4M12 5V3.500');
    expect(bellPaths[0].getAttribute('fill')).toBe('none');
    expect(bellPaths[0].getAttribute('stroke')).toBe('currentColor');
    expect(bellPaths[0].getAttribute('stroke-width')).toBe('1.700');
    expect(bellSvg.getAttribute('stroke-linecap')).toBe('round');
    expect(bellSvg.getAttribute('stroke-linejoin')).toBe('round');
    expect(bellSvg.getAttribute('width')).toBe('22');
    expect(themeButton.querySelector('svg path').getAttribute('fill')).toBe('#FFD43B');
    expect(themeButton.querySelector('svg').getAttribute('width')).toBe('26');

    fireEvent.click(profileButton);
    const menuItems = Array.from(screen.getByText('Profilim').closest('button').parentElement.querySelectorAll('button')).map((button) => button.textContent.trim());
    expect(menuItems).toEqual(['Profilim', 'Güvenlik', 'Çıkış Yap']);
    expect(screen.queryByText(/moda geç/i)).not.toBeInTheDocument();
  });

  it('dark ve light temada üst bar sırası korunur ve güneş ikonuyla açık moda geçilir', () => {
    localStorage.setItem('gonullu360.theme', 'dark');
    const { container } = render(<ThemeProvider><Navbar /></ThemeProvider>);
    const profileButton = screen.getByRole('button', { name: 'Hesap menüsü, Demo İl Sorumlusu' });
    const sunButton = screen.getByRole('button', { name: 'Açık moda geç' });
    const bell = screen.getByRole('button', { name: /^Bildirimler/ });

    expect(container.querySelector('.g360-theme-scope')).toHaveAttribute('data-theme', 'dark');
    expect(sunButton.compareDocumentPosition(bell) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(bell.compareDocumentPosition(profileButton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    fireEvent.click(sunButton);
    expect(container.querySelector('.g360-theme-scope')).toHaveAttribute('data-theme', 'light');
    expect(screen.getByRole('button', { name: 'Karanlık moda geç' })).toBeInTheDocument();
    expect(bell.compareDocumentPosition(profileButton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('dar ekranda da tema, bildirim ve profil kontrolleri erişilebilir ve sırasını korur', async () => {
    window.innerWidth = 375;
    window.dispatchEvent(new Event('resize'));
    mockNotifications([
      { id: 11, message: 'Mobil bildirim', type: 'EVENT_APPROACHING', eventId: 25, read: 0 },
    ], 1);

    const { container } = render(<ThemeProvider><Navbar /></ThemeProvider>);
    const topbar = container.querySelector('.g360-theme-scope').firstElementChild;
    const profileButton = screen.getByRole('button', { name: 'Hesap menüsü, Demo İl Sorumlusu' });
    const themeButton = screen.getByRole('button', { name: 'Karanlık moda geç' });
    const bellButton = screen.getByRole('button', { name: /^Bildirimler/ });

    expect(await screen.findByText('1')).toBeInTheDocument();
    expect(topbar.lastElementChild).toBe(profileButton);
    expect(themeButton.compareDocumentPosition(bellButton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(bellButton.compareDocumentPosition(profileButton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    fireEvent.click(profileButton);
    const menuItems = Array.from(screen.getByText('Profilim').closest('button').parentElement.querySelectorAll('button')).map((button) => button.textContent.trim());
    expect(menuItems).toEqual(['Profilim', 'Güvenlik', 'Çıkış Yap']);

    fireEvent.click(bellButton);
    expect(await screen.findByText('Mobil bildirim')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Tümünü okundu say' }));
    await waitFor(() => expect(markAllNotificationsRead).toHaveBeenCalledTimes(1));
  });

  it('IL desteklenen sayfada üst bardaki ay ikonuyla dark moda geçer ve tercihi saklar', () => {
    const { container } = render(<ThemeProvider><Navbar /></ThemeProvider>);

    const moonButton = screen.getByRole('button', { name: 'Karanlık moda geç' });
    fireEvent.click(moonButton);

    const sunButton = screen.getByRole('button', { name: 'Açık moda geç' });
    expect(localStorage.getItem('gonullu360.theme')).toBe('dark');
    expect(container.querySelector('.g360-theme-scope')).toHaveAttribute('data-theme', 'dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');

    fireEvent.click(sunButton);
    expect(screen.getByRole('button', { name: 'Karanlık moda geç' })).toBeInTheDocument();
    expect(localStorage.getItem('gonullu360.theme')).toBe('light');
  });

  it('ADMIN rolünde ve kapsam dışı sayfalarda tema seçeneği gösterilmez', () => {
    mockAuthState.role = 'ADMIN';
    const adminRender = render(<ThemeProvider><Navbar /></ThemeProvider>);
    const adminProfile = screen.queryByRole('button', { name: /Hesap menüsü/ });
    if (adminProfile) fireEvent.click(adminProfile);
    expect(screen.queryByRole('button', { name: /moda geç/ })).not.toBeInTheDocument();
    adminRender.unmount();

    mockAuthState.role = 'IL_SORUMLUSU';
    window.history.replaceState(null, '', '#forms');
    const outOfScopeRender = render(<ThemeProvider><Navbar /></ThemeProvider>);
    const outOfScopeProfile = screen.queryByRole('button', { name: /Hesap menüsü/ });
    if (outOfScopeProfile) fireEvent.click(outOfScopeProfile);
    expect(screen.queryByRole('button', { name: /moda geç/ })).not.toBeInTheDocument();
    expect(outOfScopeRender.container.querySelector('.g360-theme-scope')).toHaveAttribute('data-theme', 'light');
  });
});
