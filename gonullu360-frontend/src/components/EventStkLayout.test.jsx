import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const themeState = vi.hoisted(() => ({ toggleTheme: vi.fn(), effectiveTheme: 'light', scopeEnabled: true }));

vi.mock('../services/api', () => ({
  countApplications: vi.fn().mockResolvedValue(0),
  getNotifications: vi.fn(),
  getStoredUser: vi.fn(),
  markAllNotificationsRead: vi.fn(),
  markNotificationRead: vi.fn(),
  logout: vi.fn(),
}));
vi.mock('../features/theme/ThemeProvider', () => ({
  useTheme: () => ({
    theme: themeState.effectiveTheme,
    effectiveTheme: themeState.effectiveTheme,
    scopeEnabled: themeState.scopeEnabled,
    setTheme: vi.fn(),
    toggleTheme: themeState.toggleTheme,
  }),
}));

import { getNotifications, getStoredUser, logout, markNotificationRead } from '../services/api';
import EventStkLayout from './EventStkLayout';

describe('EventStkLayout – etkinlik sayfaları ortak IL_SORUMLUSU kabuğu', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.location.hash = '';
    themeState.effectiveTheme = 'light';
    themeState.scopeEnabled = true;
    getStoredUser.mockReturnValue({ name: 'Demo İl Sorumlusu', role: 'IL_SORUMLUSU', email: 'demo@example.com' });
    getNotifications.mockResolvedValue({ notifications: [{ id: 1, message: 'Etkinlik yaklaşıyor', eventId: 5, read: 0 }], unreadCount: 2 });
    markNotificationRead.mockResolvedValue({ message: 'ok' });
  });

  it('tek ortak Sidebar ve tek ortak Navbar kullanır; ikinci kabuk, org kartı ve ayrı menü kalmaz', async () => {
    window.location.hash = '#events/5';
    const { container } = render(<EventStkLayout><div>İçerik</div></EventStkLayout>);

    expect(screen.getAllByRole('complementary', { name: 'Ana menü' })).toHaveLength(1);
    expect(screen.getAllByRole('navigation', { name: 'Ana menü' })).toHaveLength(1);
    expect(container.querySelector('.stk-shell')).not.toBeInTheDocument();
    expect(container.querySelector('.stk-sidebar')).not.toBeInTheDocument();
    expect(container.querySelector('.stk-topbar')).not.toBeInTheDocument();
    expect(container.querySelector('.stk-org-card')).not.toBeInTheDocument();
    expect(container.querySelector('.stk-nav')).not.toBeInTheDocument();
    expect(container.querySelector('.event-stk-layout .stk-content')).toBeInTheDocument();

    const nav = screen.getByRole('navigation', { name: 'Ana menü' });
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
    expect(within(nav).getByRole('button', { name: 'Etkinlik Yönetimi' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('button', { name: 'Çıkış' }).closest('.sidebar-logout')).toBeInTheDocument();
    expect(screen.getByText('İçerik')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 1, name: 'Etkinlik Yönetimi' })).not.toBeInTheDocument();

    fireEvent.click(within(nav).getByRole('button', { name: 'Gönüllü Listesi' }));
    expect(window.location.hash).toBe('#volunteers');
  });

  it('ortak Navbar bildirim panelini açar, etkinlik detayına yönlendirir ve #notifications hash’i üretmez', async () => {
    window.location.hash = '#events';
    render(<EventStkLayout><div>İçerik</div></EventStkLayout>);

    const bell = await screen.findByRole('button', { name: 'Bildirimler, 2 okunmamış' });
    expect(bell).toHaveTextContent('2');
    fireEvent.click(bell);

    expect(window.location.hash).toBe('#events');
    const notification = await screen.findByText('Etkinlik yaklaşıyor');
    fireEvent.click(notification);

    await waitFor(() => expect(markNotificationRead).toHaveBeenCalledWith(1));
    expect(window.location.hash).toBe('#events/5');
  });

  it('üst bardaki tema düğmesi çalışır, koyu tema kapsamı korunur ve çıkış oturumu kapatır', async () => {
    themeState.effectiveTheme = 'dark';
    const { container } = render(<EventStkLayout><div>İçerik</div></EventStkLayout>);

    expect(container.querySelector('.event-stk-layout')).toHaveAttribute('data-theme', 'dark');

    const themeButton = screen.getByRole('button', { name: 'Açık moda geç' });
    fireEvent.click(themeButton);
    expect(themeState.toggleTheme).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Hesap menüsü, Demo İl Sorumlusu' }));
    expect(screen.queryByText(/moda geç/i)).not.toBeInTheDocument();

    const sidebar = screen.getByRole('complementary', { name: 'Ana menü' });
    fireEvent.click(within(sidebar).getByRole('button', { name: 'Çıkış' }));
    expect(logout).toHaveBeenCalledTimes(1);
  });
});
