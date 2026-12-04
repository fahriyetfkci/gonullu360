import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../services/api', () => ({
  getNotifications: vi.fn(),
  getStoredUser: vi.fn(),
  markNotificationRead: vi.fn(),
  logout: vi.fn(),
}));

import { getNotifications, getStoredUser, markNotificationRead } from '../services/api';
import Navbar from './Navbar';

const mockNotifications = (items, unreadCount = items.filter(item => item.read === 0).length) => {
  getNotifications.mockResolvedValue({ notifications: items, unreadCount });
};

describe('Navbar – bildirimler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.history.replaceState(null, '', '#');
    getStoredUser.mockReturnValue({ name: 'Yönetici', role: 'ADMIN', photo: null });
    markNotificationRead.mockResolvedValue({ message: 'ok' });
  });

  afterEach(() => {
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
});
