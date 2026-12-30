import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./services/eventApi', () => ({
  createEvent: vi.fn(),
  createEventGroup: vi.fn(),
  getEventApiErrorMessage: vi.fn(() => 'Hata'),
  getEventOptions: vi.fn(),
  updateEvent: vi.fn(),
  uploadEventPoster: vi.fn(),
}));
vi.mock('../../services/api', () => ({
  getEventDetail: vi.fn(),
  getManagedEvents: vi.fn(),
  getStoredUser: vi.fn(),
  countApplications: vi.fn().mockResolvedValue(0),
  getNotifications: vi.fn().mockResolvedValue({ notifications: [], unreadCount: 0 }),
  markNotificationRead: vi.fn(),
  logout: vi.fn(),
}));

import { getEventApiErrorMessage, getEventOptions, createEvent, updateEvent } from './services/eventApi';
import { getEventDetail, getManagedEvents, getStoredUser } from '../../services/api';
import EventManagementFeature from './EventManagementFeature';

describe('etkinlik oluşturma yetkileri', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getEventApiErrorMessage.mockReturnValue('Hata');
    window.location.hash = '#events/new';
  });

  it('IL için grup, form, slug ve tür alanlarını gizler, kısıtlı gövde gönderir', async () => {
    getStoredUser.mockReturnValue({ role: 'IL_SORUMLUSU', provinceName: 'Ankara' });
    createEvent.mockResolvedValue({ id: 1, name: 'İl Etkinliği' });

    render(<EventManagementFeature />);

    expect(screen.queryByText('Gruplar *')).not.toBeInTheDocument();
    expect(screen.queryByText('Kısa URL *')).not.toBeInTheDocument();
    expect(screen.queryByText('Etkinlik Tipi *')).not.toBeInTheDocument();
    expect(screen.queryByText('Form Tipi Seç')).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Etkinlik Adı *'), { target: { value: 'İl Etkinliği' } });
    fireEvent.change(screen.getByLabelText('Etkinlik Adresi *'), { target: { value: 'Ankara Kızılay' } });
    fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }));

    await waitFor(() => expect(createEvent).toHaveBeenCalledTimes(1));
    const payload = createEvent.mock.calls[0][0];
    expect(payload).toMatchObject({ name: 'İl Etkinliği', address: 'Ankara Kızılay', timezone: 'Europe/Istanbul' });
    expect(payload).not.toHaveProperty('groupIds');
    expect(payload).not.toHaveProperty('slug');
    expect(payload).not.toHaveProperty('type');
    expect(payload).not.toHaveProperty('registrationFormId');
    expect(getEventOptions).not.toHaveBeenCalled();
  });

  it('IL mevcut etkinliği yalnızca izin verilen alanlarla günceller', async () => {
    getStoredUser.mockReturnValue({ role: 'IL_SORUMLUSU' });
    window.location.hash = '#events/5/edit';
    getEventDetail.mockResolvedValue({
      id: 5,
      name: 'Mevcut Etkinlik',
      slug: 'mevcut-etkinlik',
      type: 'IN_PERSON',
      startsAt: '2026-07-10T09:00:00+03:00',
      endsAt: '2026-07-10T12:00:00+03:00',
      timezone: 'Europe/Istanbul',
      address: 'Ankara Kızılay',
      capacity: 40,
      contactInfo: '0312 000 00 00',
      description: 'Mevcut açıklama',
    });
    updateEvent.mockResolvedValue({ id: 5, name: 'Güncel Etkinlik' });

    render(<EventManagementFeature />);

    const nameInput = await screen.findByDisplayValue('Mevcut Etkinlik');
    expect(screen.queryByText('Gruplar *')).not.toBeInTheDocument();
    expect(screen.queryByText('Kısa URL *')).not.toBeInTheDocument();
    fireEvent.change(nameInput, { target: { value: 'Güncel Etkinlik' } });
    fireEvent.change(screen.getByLabelText('Etkinlik Adresi *'), { target: { value: 'Ankara Çankaya' } });
    fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }));

    await waitFor(() => expect(updateEvent).toHaveBeenCalledTimes(1));
    const [id, payload] = updateEvent.mock.calls[0];
    expect(id).toBe(5);
    expect(payload).toMatchObject({ name: 'Güncel Etkinlik', address: 'Ankara Çankaya', timezone: 'Europe/Istanbul' });
    expect(payload).not.toHaveProperty('slug');
    expect(payload).not.toHaveProperty('type');
    expect(payload).not.toHaveProperty('provinceId');
    expect(payload).not.toHaveProperty('groupIds');
  });

  it('ADMIN için mevcut grup, slug ve tür akışı korunur', async () => {
    getStoredUser.mockReturnValue({ role: 'ADMIN' });
    getEventOptions.mockResolvedValue({ groups: [{ id: 'group-1', name: 'Genel Grup', color: '#00ad87', memberCount: 0 }], forms: [] });
    createEvent.mockResolvedValue({ id: 2, name: 'Yönetici Etkinliği' });

    render(<EventManagementFeature />);

    expect(await screen.findByText('Gruplar *')).toBeInTheDocument();
    expect(screen.getByText('Kısa URL *')).toBeInTheDocument();
    expect(screen.getByText('Etkinlik Tipi *')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Etkinlik Adı *'), { target: { value: 'Yönetici Etkinliği' } });
    fireEvent.change(screen.getByLabelText('Etkinlik Adresi *'), { target: { value: 'Ankara' } });
    fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }));

    await waitFor(() => expect(createEvent).toHaveBeenCalledTimes(1));
    const payload = createEvent.mock.calls[0][0];
    expect(payload).toMatchObject({ name: 'Yönetici Etkinliği', type: 'IN_PERSON', groupIds: ['group-1'] });
    expect(payload.slug.length).toBeGreaterThan(2);
  });

  it('ADMIN mevcut etkinliği tam yetkiyle günceller', async () => {
    getStoredUser.mockReturnValue({ role: 'ADMIN' });
    window.location.hash = '#events/5/edit';
    getEventOptions.mockResolvedValue({
      groups: [{ id: 'group-1', name: 'Genel Grup', color: '#00ad87', memberCount: 0 }],
      forms: [{ id: 9, title: 'Kayıt Formu' }],
    });
    getEventDetail.mockResolvedValue({
      id: 5,
      name: 'Mevcut Etkinlik',
      slug: 'mevcut-etkinlik',
      type: 'IN_PERSON',
      startsAt: '2026-07-10T09:00:00+03:00',
      endsAt: '2026-07-10T12:00:00+03:00',
      timezone: 'Europe/Istanbul',
      address: 'Ankara Kızılay',
      capacity: 40,
      contactInfo: '0312 000 00 00',
      description: 'Mevcut açıklama',
    });
    getManagedEvents.mockResolvedValue({
      items: [{
        id: 5,
        imageUrl: '/uploads/poster.png',
        posterStorageKey: 'poster-key',
        groups: [{ id: 'group-1', name: 'Genel Grup' }],
        registrationForm: { id: 9, title: 'Kayıt Formu' },
      }],
    });
    updateEvent.mockResolvedValue({ id: 5, name: 'Güncel Etkinlik' });

    render(<EventManagementFeature />);

    const nameInput = await screen.findByDisplayValue('Mevcut Etkinlik');
    expect(screen.getByText('Gruplar *')).toBeInTheDocument();
    expect(screen.getByText('Kısa URL *')).toBeInTheDocument();
    const groupCheckbox = screen.getByRole('checkbox');
    await waitFor(() => expect(groupCheckbox).toBeChecked());

    fireEvent.change(nameInput, { target: { value: 'Güncel Etkinlik' } });
    fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }));

    await waitFor(() => expect(updateEvent).toHaveBeenCalledTimes(1));
    const [id, payload] = updateEvent.mock.calls[0];
    expect(id).toBe(5);
    expect(payload).toMatchObject({
      name: 'Güncel Etkinlik',
      slug: 'guncel-etkinlik',
      type: 'IN_PERSON',
      groupIds: ['group-1'],
      registrationFormId: '9',
      posterUrl: '/uploads/poster.png',
      posterStorageKey: 'poster-key',
    });
  });

  it('VOLUNTEER etkinlik oluşturma ve düzenleme ekranını göremez', async () => {
    getStoredUser.mockReturnValue({ role: 'VOLUNTEER' });

    render(<EventManagementFeature />);

    expect(await screen.findByText(/yalnızca yönetici ve il sorumluları içindir/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Kaydet' })).not.toBeInTheDocument();
  });
});
