import fs from 'node:fs';
import path from 'node:path';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../components/Sidebar', () => ({ default: () => <div /> }));
vi.mock('../components/Navbar', () => ({ default: () => <div /> }));
vi.mock('../services/api', () => ({
  addVolunteerGroupMembers: vi.fn(),
  createVolunteerGroup: vi.fn(),
  deleteVolunteerGroup: vi.fn(),
  getStoredUser: vi.fn(),
  getVolunteerGroupMembers: vi.fn(),
  getVolunteerGroups: vi.fn(),
  getVolunteers: vi.fn(),
  removeVolunteerGroupMember: vi.fn(),
}));

import {
  addVolunteerGroupMembers,
  createVolunteerGroup,
  deleteVolunteerGroup,
  getStoredUser,
  getVolunteerGroupMembers,
  getVolunteerGroups,
  getVolunteers,
  removeVolunteerGroupMember,
} from '../services/api';
import VolunteerGroupsPage from './VolunteerGroupsPage';

const groups = [
  { id: 'group-1', name: 'Eğitim Gönüllüleri', color: '#1689ef', memberCount: 1 },
  { id: 'group-2', name: 'Saha Ekibi', color: '#00a99d', memberCount: 0 },
];
const members = [
  { id: 11, name: 'Ayşe Yılmaz', city: 'İstanbul', education: 'Lisans', age: 25, active: true, volunteerCode: '#00011' },
];

describe('Gönüllü Gruplama sayfası', () => {
  let confirmSpy;

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    getStoredUser.mockReturnValue({ role: 'IL_SORUMLUSU', provinceName: 'İstanbul' });
    getVolunteerGroups.mockResolvedValue(groups);
    getVolunteerGroupMembers.mockResolvedValue(members);
    getVolunteers.mockResolvedValue({ volunteers: [{ id: 12, name: 'Bora Demir', city: 'İstanbul', education: 'Yüksek Lisans', age: 31, active: 1 }], pagination: { total: 1 } });
    createVolunteerGroup.mockResolvedValue({ id: 'group-3', name: 'Yeni Grup', color: '#6c5ce7', memberCount: 0 });
    addVolunteerGroupMembers.mockResolvedValue({ added: 1 });
    removeVolunteerGroupMember.mockResolvedValue({ volunteerId: 11 });
    deleteVolunteerGroup.mockResolvedValue({ id: 'group-1' });
    confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
  });

  it('IL_SORUMLUSU grupları, üyeleri ve özetleri salt okunur görür; yazma aksiyonları gizlidir', async () => {
    render(<VolunteerGroupsPage />);

    expect(screen.getByRole('heading', { name: 'Gönüllü Gruplama' })).toBeInTheDocument();
    expect(screen.getByText(/İstanbul ilindeki gönüllü gruplarını ve üyelerini görüntüleyin/)).toBeInTheDocument();
    expect((await screen.findAllByText('Eğitim Gönüllüleri')).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Saha Ekibi')).toBeInTheDocument();
    expect(await screen.findByText('Ayşe Yılmaz')).toBeInTheDocument();
    expect(getVolunteerGroupMembers).toHaveBeenCalledWith('group-1');
    expect(screen.getByText('İlinize ait gönüllü grubu')).toBeInTheDocument();
    expect(screen.queryByText('Gönüllü grubu')).not.toBeInTheDocument();

    expect(screen.queryByRole('button', { name: 'Yeni grup' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Grubu sil' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ayşe Yılmaz gruptan çıkar' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Üye ekle' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Gruba eklenecek gönüllü')).not.toBeInTheDocument();
    expect(getVolunteers).not.toHaveBeenCalled();
  });

  it('mobil kart görünümü için hücre etiketlerini ve bu sayfaya özel CSS kurallarını sağlar', async () => {
    const { container, unmount } = render(<VolunteerGroupsPage />);
    await screen.findByText('Ayşe Yılmaz');

    const table = container.querySelector('table');
    expect(table).toHaveClass('vg-members-table');
    const readOnlyCells = Array.from(container.querySelectorAll('.vg-members-table tbody tr:first-child td'));
    expect(readOnlyCells.map((cell) => cell.getAttribute('data-label'))).toEqual([
      'Gönüllü', 'İl', 'Eğitim', 'Yaş', 'Durum',
    ]);
    unmount();

    getStoredUser.mockReturnValue({ role: 'ADMIN', provinceName: 'İstanbul' });
    const adminRender = render(<VolunteerGroupsPage />);
    await screen.findByText('Ayşe Yılmaz');
    const adminCells = Array.from(adminRender.container.querySelectorAll('.vg-members-table tbody tr:first-child td'));
    expect(adminCells.map((cell) => cell.getAttribute('data-label'))).toEqual([
      'Gönüllü', 'İl', 'Eğitim', 'Yaş', 'Durum', '',
    ]);
    expect(screen.getByText('Gönüllü grubu')).toBeInTheDocument();
    expect(screen.queryByText('İlinize ait gönüllü grubu')).not.toBeInTheDocument();

    const css = fs.readFileSync(path.resolve(process.cwd(), 'src/pages/VolunteerGroupsPage.css'), 'utf8');
    expect(css).toMatch(/@media \(max-width: 760px\)[\s\S]*\.vg-members-table thead/);
    expect(css).toMatch(/\.vg-members-table tbody td::before \{ content: attr\(data-label\)/);
    expect(css).toMatch(/\.vg-members-table tbody td\[data-label=""\] button \{ width: 100%/);
  });

  it('ADMIN yeni grup oluşturur; il bilgisini istemciden göndermez', async () => {
    getStoredUser.mockReturnValue({ role: 'ADMIN', provinceName: 'İstanbul' });
    render(<VolunteerGroupsPage />);
    await screen.findAllByText('Eğitim Gönüllüleri');

    fireEvent.click(screen.getByRole('button', { name: 'Yeni grup' }));
    fireEvent.change(screen.getByLabelText('Grup adı'), { target: { value: 'Yeni Grup' } });
    fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }));

    await waitFor(() => expect(createVolunteerGroup).toHaveBeenCalledWith({ name: 'Yeni Grup', color: '#00a99d' }));
    const payload = createVolunteerGroup.mock.calls[0][0];
    expect(payload).not.toHaveProperty('provinceId');
    expect(payload).not.toHaveProperty('organizationId');
  });

  it('ADMIN grup adı geçersizken istek göndermez', async () => {
    getStoredUser.mockReturnValue({ role: 'ADMIN', provinceName: 'İstanbul' });
    render(<VolunteerGroupsPage />);
    await screen.findAllByText('Eğitim Gönüllüleri');
    fireEvent.click(screen.getByRole('button', { name: 'Yeni grup' }));
    fireEvent.change(screen.getByLabelText('Grup adı'), { target: { value: 'A' } });
    fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Grup adı en az 2 karakter olmalıdır');
    expect(createVolunteerGroup).not.toHaveBeenCalled();
  });

  it('ADMIN grup araması yapıp üye ekler, üyeyi çıkarır ve grubu siler', async () => {
    getStoredUser.mockReturnValue({ role: 'ADMIN', provinceName: 'İstanbul' });
    render(<VolunteerGroupsPage />);
    await screen.findAllByText('Eğitim Gönüllüleri');
    await screen.findByText('Ayşe Yılmaz');

    fireEvent.change(screen.getByLabelText('Gruba eklenecek gönüllü'), { target: { value: 'Bora' } });
    await waitFor(() => expect(getVolunteers).toHaveBeenCalledWith(expect.objectContaining({ search: 'Bora', limit: 10 })), { timeout: 1500 });
    const addButton = await screen.findByRole('button', { name: 'Bora Demir gruba ekle' });
    fireEvent.click(addButton);
    await waitFor(() => expect(addVolunteerGroupMembers).toHaveBeenCalledWith('group-1', [12]));

    fireEvent.click(screen.getByRole('button', { name: 'Ayşe Yılmaz gruptan çıkar' }));
    await waitFor(() => expect(removeVolunteerGroupMember).toHaveBeenCalledWith('group-1', 11));

    fireEvent.click(screen.getByRole('button', { name: 'Grubu sil' }));
    expect(confirmSpy).toHaveBeenCalledWith(expect.stringContaining('grubu silinsin mi'));
    await waitFor(() => expect(deleteVolunteerGroup).toHaveBeenCalledWith('group-1'));
  });

  it('başka gruba geçince o grubun üyelerini yükler ve boş grupları gösterebilir', async () => {
    getVolunteerGroupMembers
      .mockResolvedValueOnce(members)
      .mockResolvedValueOnce([]);
    render(<VolunteerGroupsPage />);
    await screen.findByText('Ayşe Yılmaz');

    fireEvent.click(screen.getByRole('button', { name: /Saha Ekibi/ }));
    await waitFor(() => expect(getVolunteerGroupMembers).toHaveBeenLastCalledWith('group-2'));
    expect(await screen.findByText('Bu grupta henüz üye yok')).toBeInTheDocument();
  });

  it('gruplar yüklenemezse hata gösterir ve tekrar dener', async () => {
    getVolunteerGroups
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce(groups);
    render(<VolunteerGroupsPage />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Gruplar yüklenemedi');
    fireEvent.click(screen.getByRole('button', { name: 'Tekrar Dene' }));
    expect((await screen.findAllByText('Eğitim Gönüllüleri')).length).toBeGreaterThanOrEqual(1);
  });

  it('IL_SORUMLUSU için grup yoksa boş durum gösterir, yeni grup butonu olmaz', async () => {
    getVolunteerGroups.mockResolvedValue([]);
    render(<VolunteerGroupsPage />);

    expect(await screen.findByText('Henüz grup yok')).toBeInTheDocument();
    expect(screen.getByText(/İlinizde henüz gönüllü grubu bulunmuyor/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Yeni grup' })).not.toBeInTheDocument();
  });

  it('ADMIN için grup yoksa yeni grup yönlendirmesi gösterir', async () => {
    getStoredUser.mockReturnValue({ role: 'ADMIN', provinceName: 'İstanbul' });
    getVolunteerGroups.mockResolvedValue([]);
    render(<VolunteerGroupsPage />);

    expect(await screen.findByText('Henüz grup yok')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Yeni grup' })).toBeInTheDocument();
  });

  it('YÖNETİCİ rolünde yazma aksiyonları gizlidir; yalnızca ADMIN grup yönetebilir', async () => {
    getStoredUser.mockReturnValue({ role: 'YÖNETİCİ', provinceName: 'İstanbul' });
    render(<VolunteerGroupsPage />);

    expect((await screen.findAllByText('Eğitim Gönüllüleri')).length).toBeGreaterThanOrEqual(1);
    expect(await screen.findByText('Ayşe Yılmaz')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Yeni grup' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Grubu sil' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ayşe Yılmaz gruptan çıkar' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Üye ekle' })).not.toBeInTheDocument();
    expect(getVolunteers).not.toHaveBeenCalled();
  });
});
