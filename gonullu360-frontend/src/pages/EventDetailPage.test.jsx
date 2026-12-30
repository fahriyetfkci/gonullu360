import fs from 'node:fs';
import path from 'node:path';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../services/api', () => ({
  addEventParticipant: vi.fn(),
  createEventTask: vi.fn(),
  deleteEventTask: vi.fn(),
  getEventDetail: vi.fn(),
  getEventReport: vi.fn(),
  getForms: vi.fn(),
  getStoredUser: vi.fn(),
  getVolunteers: vi.fn(),
  removeEventParticipant: vi.fn(),
  saveEventNotes: vi.fn(),
  saveEventReport: vi.fn(),
  setEventParticipantAttendance: vi.fn(),
  setEventParticipantHours: vi.fn(),
  setEventParticipantsAttendance: vi.fn(),
  setEventTaskCompleted: vi.fn(),
  updateEventTask: vi.fn(),
  countApplications: vi.fn().mockResolvedValue(0),
  getNotifications: vi.fn().mockResolvedValue({ notifications: [], unreadCount: 0 }),
  markNotificationRead: vi.fn(),
  logout: vi.fn(),
}));

vi.mock('../services/localStore', () => ({
  STORE_CHANGE_EVENT: 'gonullu360:store-change',
  addEventExtra: vi.fn(),
  addEventPhotoFile: vi.fn(),
  errorMessage: vi.fn((_error, fallback) => fallback),
  getEventExtras: vi.fn(() => []),
  getEventPhotoUrl: vi.fn(),
  removeEventExtra: vi.fn(),
}));

import {
  addEventParticipant,
  createEventTask,
  getEventDetail,
  getStoredUser,
  getVolunteers,
  removeEventParticipant,
  saveEventNotes,
  setEventParticipantAttendance,
  setEventParticipantHours,
  setEventParticipantsAttendance,
  setEventTaskCompleted,
} from '../services/api';
import EventDetailPage from './EventDetailPage';

const event = {
  id: 5,
  name: 'Ankara Etkinliği',
  date: '2026-07-10',
  time: '09:00',
  endTime: '12:00',
  groupName: 'Genel',
  imageUrl: null,
  notes: '',
  description: 'Etkinlik açıklaması',
  completed: false,
  target: 0,
  activeApplications: 2,
  participantCount: 2,
  firstApplications: 1,
  capacity: 40,
  type: 'IN_PERSON',
  tasks: [
    { id: 1, title: 'Etkinlik alanı düzenlendi', completed: false },
    { id: 2, title: 'Gönüllü bilgilendirmesi yapıldı', completed: true },
  ],
  applications: [
    { id: 11, volunteerId: 3, volunteerCode: '#00003', name: 'Ankara Gönüllü', attended: null, attendanceHours: 2.5 },
    { id: 12, volunteerId: 4, volunteerCode: '#00004', name: 'Pasif Gönüllü', attended: false, attendanceHours: null },
  ],
};

describe('etkinlik detayı katılımcı işlemleri', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.location.hash = '#events/5';
    getEventDetail.mockResolvedValue(event);
    setEventParticipantAttendance.mockResolvedValue({ id: 11, attended: true });
    setEventParticipantHours.mockResolvedValue({ id: 11, attended: null, attendanceHours: 3.5 });
    setEventParticipantsAttendance.mockResolvedValue({ updated: 2 });
    setEventTaskCompleted.mockResolvedValue({ id: 1, completed: true });
    getVolunteers.mockResolvedValue({ volunteers: [] });
    addEventParticipant.mockResolvedValue({ id: 99 });
    createEventTask.mockResolvedValue({ id: 3, title: 'Yeni görev', completed: false });
    removeEventParticipant.mockResolvedValue({ message: 'ok' });
    saveEventNotes.mockResolvedValue({ notes: 'Güncel not' });
  });

  it('IL kendi ilinin katılımcılarını görür ve kişi bazlı yoklama yapar', async () => {
    getStoredUser.mockReturnValue({ role: 'IL_SORUMLUSU' });
    render(<EventDetailPage />);

    expect(await screen.findByText('2 kayıtlı gönüllü')).toBeInTheDocument();
    expect(screen.getAllByText('Ankara Gönüllü').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Pasif Gönüllü').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Etkinliği Düzenle')).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /Harcamalar/ })).not.toBeInTheDocument();
    expect(screen.queryByText('Etkinlik Raporu')).not.toBeInTheDocument();
    expect(screen.queryByText('Fotoğraflar')).not.toBeInTheDocument();
    expect(screen.queryByText('Görevliler')).not.toBeInTheDocument();
    expect(screen.queryByText('Formlar')).not.toBeInTheDocument();

    const attendance = screen.getByLabelText('Ankara Gönüllü yoklama durumu');
    fireEvent.change(attendance, { target: { value: 'true' } });
    await waitFor(() => expect(setEventParticipantAttendance).toHaveBeenCalledWith(5, 11, true));
  });

  it('IL toplu yoklama yapabilir', async () => {
    getStoredUser.mockReturnValue({ role: 'IL_SORUMLUSU' });
    render(<EventDetailPage />);
    await screen.findByText('2 kayıtlı gönüllü');

    fireEvent.click(screen.getByLabelText('Tüm katılımcıları seç'));
    expect(await screen.findByText('2 katılımcı seçildi')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Katıldı işaretle' }));

    await waitFor(() => expect(setEventParticipantsAttendance).toHaveBeenCalledWith(5, [11, 12], true));
  });

  it('IL katılım saatini kaydeder ve yoklama durumunu değiştirmez', async () => {
    getStoredUser.mockReturnValue({ role: 'IL_SORUMLUSU' });
    render(<EventDetailPage />);
    await screen.findByText('2 kayıtlı gönüllü');

    const hoursInput = screen.getByLabelText('Ankara Gönüllü katılım saati');
    expect(hoursInput).toHaveValue(2.5);
    fireEvent.change(hoursInput, { target: { value: '3.5' } });
    fireEvent.blur(hoursInput);

    await waitFor(() => expect(setEventParticipantHours).toHaveBeenCalledWith(5, 11, 3.5));
    expect(setEventParticipantAttendance).not.toHaveBeenCalled();
  });

  it('IL geçersiz katılım saatini kaydetmez', async () => {
    getStoredUser.mockReturnValue({ role: 'IL_SORUMLUSU' });
    render(<EventDetailPage />);
    await screen.findByText('2 kayıtlı gönüllü');

    const hoursInput = screen.getByLabelText('Ankara Gönüllü katılım saati');
    fireEvent.change(hoursInput, { target: { value: '25' } });
    fireEvent.blur(hoursInput);

    expect(setEventParticipantHours).not.toHaveBeenCalled();
    expect(await screen.findByText(/Katılım saati 0 ile 24 arasında/, {}, { timeout: 3000 })).toBeInTheDocument();
    expect(hoursInput).toHaveValue(2.5);
  });

  it('Tümü katıldı yalnızca yoklamayı günceller, saatleri otomatik doldurmaz', async () => {
    getStoredUser.mockReturnValue({ role: 'IL_SORUMLUSU' });
    render(<EventDetailPage />);
    await screen.findByText('2 kayıtlı gönüllü');

    fireEvent.click(screen.getByRole('button', { name: 'Tümü katıldı' }));

    await waitFor(() => expect(setEventParticipantsAttendance).toHaveBeenCalledWith(5, [11, 12], true));
    expect(setEventParticipantHours).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Pasif Gönüllü katılım saati')).toHaveValue(null);
  });

  it('IL yetkili olduğu gönüllüyü ekleyebilir', async () => {
    getStoredUser.mockReturnValue({ role: 'IL_SORUMLUSU' });
    getVolunteers.mockResolvedValue({ volunteers: [{ id: 101, name: 'Yeni Gönüllü', city: 'Ankara', active: 1 }] });
    render(<EventDetailPage />);
    await screen.findByText('2 kayıtlı gönüllü');

    fireEvent.click(screen.getByRole('button', { name: /Gönüllü Ekle/ }));
    expect(await screen.findByRole('dialog', { name: 'Ankara Etkinliği' })).toBeInTheDocument();
    expect(await screen.findByText('Yeni Gönüllü')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ekle' }));

    await waitFor(() => expect(addEventParticipant).toHaveBeenCalledWith(5, 101));
  });

  it('IL STK tarzı satır içi gönüllü arama alanıyla katılımcı ekleyebilir', async () => {
    getStoredUser.mockReturnValue({ role: 'IL_SORUMLUSU' });
    getVolunteers.mockResolvedValue({ volunteers: [{ id: 101, name: 'Yeni Gönüllü', city: 'Ankara', active: 1 }] });
    render(<EventDetailPage />);
    await screen.findByText('2 kayıtlı gönüllü');

    fireEvent.change(screen.getByLabelText('Eklenecek gönüllü'), { target: { value: 'Yeni' } });
    const results = await screen.findByRole('list', { name: 'Arama sonuçları' }, { timeout: 1500 });
    fireEvent.click(within(results).getByRole('button', { name: /Ekle/ }));

    await waitFor(() => expect(addEventParticipant).toHaveBeenCalledWith(5, 101));
  });

  it('IL görevleri yalnızca görüntüler, yazma kontrolü görmez', async () => {
    getStoredUser.mockReturnValue({ role: 'IL_SORUMLUSU' });
    render(<EventDetailPage />);
    await screen.findByText('2 kayıtlı gönüllü');

    fireEvent.click(screen.getByRole('tab', { name: /Görev Takibi/ }));
    expect(screen.getByText('1/2 görev tamamlandı')).toBeInTheDocument();
    expect(screen.getByText('Görevleri yalnızca görüntüleyebilirsiniz.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Görev Ekle/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Düzenle' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Etkinlik alanı düzenlendi tamamlandı')).toBeDisabled();
  });

  it('STK referansına uygun iki sütunlu düzen, hero ve yönetim kartını gösterir', async () => {
    getStoredUser.mockReturnValue({ role: 'IL_SORUMLUSU' });
    const { container } = render(<EventDetailPage />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Ankara Etkinliği' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Etkinliklere Dön/ })).toHaveAttribute('href', '#events');
    expect(container.querySelector('.event-detail-grid')).toBeInTheDocument();
    expect(container.querySelector('.event-detail-dialog .ev-details')).toBeInTheDocument();
    expect(container.querySelector('.event-detail-dialog .event-detail-facts')).toBeInTheDocument();
    expect(container.querySelector('.event-detail-dialog .event-action-grid')).not.toBeInTheDocument();
    const core = container.querySelector('.event-detail-core');
    expect([...core.children].map(child => child.className)).toEqual(expect.arrayContaining([
      expect.stringContaining('event-detail-dialog'),
      expect.stringContaining('event-detail-management'),
      expect.stringContaining('event-detail-actions'),
    ]));
    expect(core.children[0]).toHaveClass('event-detail-dialog');
    expect(core.children[1]).toHaveClass('event-detail-management');
    expect(core.children[2]).toHaveClass('event-detail-actions');
    expect(container.querySelector('.event-detail-actions .event-action-grid')).toBeInTheDocument();
    expect(screen.getByLabelText('Eklenecek gönüllü')).toHaveAttribute('placeholder', 'En az 2 harf yazın');
    expect(container.querySelector('.event-summary-column .event-poster')).toBeInTheDocument();
    expect(container.querySelector('.event-work-column .event-notes-card')).toBeInTheDocument();
    expect(container.querySelector('.event-work-column .event-kpi-card')).toBeInTheDocument();
    expect(container.querySelector('.event-applications-card')).toHaveTextContent('Son Yapılan Başvurular');
    expect(container.querySelector('.event-detail-management')).toBeInTheDocument();
    expect(screen.getByText('Aktif Başvuru')).toBeInTheDocument();
    expect(screen.getByText('İlk Başvuru')).toBeInTheDocument();
    expect(screen.getByText('Katılım Özeti')).toBeInTheDocument();

    const grid = container.querySelector('.event-detail-grid');
    expect(Array.from(grid.children).map(child => child.className)).toEqual([
      'event-summary-column stk-card',
      'event-work-column',
      'event-applications-card stk-card',
    ]);
    const css = fs.readFileSync(path.resolve(process.cwd(), 'src/pages/EventDetailPage.css'), 'utf8');
    expect(css).toMatch(/\.event-detail-grid\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)\s*minmax\(0,\s*1\.15fr\)/);
    expect(css).not.toMatch(/\.event-detail-grid\s*\{[^}]*max-width:\s*920px/);
    expect(css).not.toMatch(/\.event-detail-core\s*\{[^}]*max-width:\s*920px/);
    expect(css).toMatch(/\.event-applications-card\s*\{[^}]*grid-column:\s*1\s*\/\s*-1/);
    expect(css).toMatch(/@media \(max-width: 760px\)[\s\S]*\.event-detail-grid\s*\{\s*grid-template-columns:\s*minmax\(0,\s*1fr\)/);
  });

  it('IL etkinlik notlarını düzenleyip otomatik kaydeder', async () => {
    getStoredUser.mockReturnValue({ role: 'IL_SORUMLUSU' });
    render(<EventDetailPage />);
    await screen.findByText('2 kayıtlı gönüllü');

    fireEvent.change(screen.getByLabelText('Etkinlik notları'), { target: { value: 'Güncel not' } });
    await waitFor(() => expect(saveEventNotes).toHaveBeenCalledWith(5, 'Güncel not'), { timeout: 1500 });
    expect(await screen.findByText('Notlar kaydedildi')).toBeInTheDocument();
  });

  it('IL yetkili olduğu katılımcıyı etkinlikten çıkarabilir', async () => {
    getStoredUser.mockReturnValue({ role: 'IL_SORUMLUSU' });
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<EventDetailPage />);
    await screen.findByText('2 kayıtlı gönüllü');

    fireEvent.click(screen.getByRole('button', { name: 'Ankara Gönüllü katılımcısını çıkar' }));
    await waitFor(() => expect(removeEventParticipant).toHaveBeenCalledWith(5, 11));
    expect(getEventDetail).toHaveBeenCalledTimes(2);
    confirmSpy.mockRestore();
  });

  it('STK tasarım dili: sayfa başlığı, kartlar, arama ve katılımcı tablosu kullanılır', async () => {
    getStoredUser.mockReturnValue({ role: 'IL_SORUMLUSU' });
    const { container } = render(<EventDetailPage />);
    await screen.findByText('2 kayıtlı gönüllü');

    const head = container.querySelector('.event-detail-head');
    expect(head).toHaveClass('stk-page-head');
    expect(head.querySelector('h1')).toHaveTextContent('Ankara Etkinliği');
    const backLink = screen.getByRole('link', { name: /Etkinliklere Dön/ });
    expect(backLink).toHaveAttribute('href', '#events');
    expect(backLink).toHaveClass('stk-btn', 'stk-btn--ghost');

    expect(container.querySelector('.event-summary-column')).toHaveClass('stk-card');
    expect(container.querySelector('.event-notes-card')).toHaveClass('stk-card');
    expect(container.querySelector('.event-kpi-card')).toHaveClass('stk-card');
    expect(container.querySelector('.event-applications-card')).toHaveClass('stk-card');
    expect(container.querySelector('.event-detail-management')).toHaveClass('stk-card');

    const search = screen.getByRole('searchbox', { name: 'Gönüllü ara' });
    expect(search.closest('.ev-search')).toBeInTheDocument();
    const table = screen.getByRole('table');
    expect(table).toHaveClass('stk-table', 'event-participants-table');
    expect(screen.getByRole('columnheader', { name: 'Gönüllü No' })).toBeInTheDocument();
    expect(table.querySelector('td[data-label="Yoklama"]')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Etkinliği Düzenle/ })).toHaveClass('stk-btn');
    expect(screen.getByRole('button', { name: /Gönüllü Ekle/ })).toHaveClass('stk-btn');
  });

  it('IL için ADMIN işlemleri (rapor, harcama, ek modüller, görev ekleme) görünmez', async () => {
    getStoredUser.mockReturnValue({ role: 'IL_SORUMLUSU' });
    render(<EventDetailPage />);
    await screen.findByText('2 kayıtlı gönüllü');

    expect(screen.queryByRole('button', { name: /Etkinlik Raporu/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Harcamalar$/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Fotoğraflar$/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Görevliler$/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Formlar$/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /Harcamalar/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Görev Ekle/ })).not.toBeInTheDocument();
  });

  it('ADMIN rapor, harcama ve görev yönetimini görür', async () => {
    getStoredUser.mockReturnValue({ role: 'ADMIN' });
    render(<EventDetailPage />);
    await screen.findByText('2 kayıtlı gönüllü');

    expect(screen.getByText('Etkinlik Raporu')).toBeInTheDocument();
    expect(screen.getByText('Fotoğraflar')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Harcamalar' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Görev Takibi/ }));
    expect(screen.getByLabelText('Etkinlik alanı düzenlendi tamamlandı')).not.toBeDisabled();

    fireEvent.change(screen.getByLabelText('Yeni görev başlığı'), { target: { value: 'Yeni görev' } });
    fireEvent.click(screen.getByRole('button', { name: /Görev Ekle/ }));

    await waitFor(() => expect(createEventTask).toHaveBeenCalledWith(5, 'Yeni görev'));
    expect(await screen.findByText('Yeni görev')).toBeInTheDocument();
  });
});
