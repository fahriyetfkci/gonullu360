import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const baseProfile = {
  id: 5,
  volunteerCode: '#00005',
  name: 'Ayşe Yılmaz',
  status: 'Aktif Gönüllü',
  active: true,
  city: 'Ankara',
  department: null,
  isStkMember: true,
  stkTitle: 'Teşkilat Başkanı',
  gender: 'Kadın',
  age: 24,
  birthDate: null,
  education: 'Lisans',
  joinedAt: '2026-01-10T00:00:00.000Z',
  photoUrl: null,
  contact: { phone: null, email: null, address: null },
  interests: [],
  languages: [],
  educations: [],
  lastEvent: null,
  managerNote: null,
  managerNoteMeta: null,
  coverLetter: null,
  summary: { eventCount: 0, documentCount: 0, taskCount: 0 },
  scores: { volunteering: 20, participation: 0 },
  targets: { volunteering: 80, participation: 70 },
};

vi.mock('../services/api', () => ({
  getStoredUser: vi.fn(),
  getVolunteerProfile: vi.fn(),
  updateVolunteerProfile: vi.fn(),
}));
vi.mock('../components/Sidebar', () => ({ default: () => <div /> }));
vi.mock('../components/Navbar', () => ({ default: () => <div /> }));

import { getStoredUser, getVolunteerProfile, updateVolunteerProfile } from '../services/api';
import ProfilePage from './ProfilePage';

const mockProfile = (overrides = {}) => {
  const current = { ...baseProfile, ...overrides };
  getVolunteerProfile.mockResolvedValue(current);
  updateVolunteerProfile.mockImplementation(async (_id, patch) => ({ ...current, ...patch }));
};

describe('Profil – STK üyeliği ve görev unvanı', () => {
  let confirmSpy;

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.setItem('selectedVolunteerId', '5');
    window.history.replaceState(null, '', '#profile/5');
    getStoredUser.mockReturnValue({ role: 'ADMIN' });
    confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
    mockProfile();
  });

  afterEach(() => {
    confirmSpy.mockRestore();
    localStorage.clear();
  });

  it('STK üyesinin görev unvanını rozet olarak gösterir ve admin düzenleyebilir', async () => {
    render(<ProfilePage />);

    expect(await screen.findByText('Teşkilat Başkanı')).toBeInTheDocument();
    expect(screen.getByText('🏛')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'STK görev unvanını düzenle' })).toBeInTheDocument();
  });

  it('üye olmayan profilde unvan görünmez, admin tanımlama bağlantısı görür', async () => {
    mockProfile({ isStkMember: false, stkTitle: 'Gizli Görev' });

    render(<ProfilePage />);

    expect(await screen.findByRole('button', { name: 'STK görevi tanımla' })).toBeInTheDocument();
    expect(screen.queryByText('Gizli Görev')).not.toBeInTheDocument();
    expect(screen.queryByText('🏛')).not.toBeInTheDocument();
  });

  it('görev unvanı alanı yalnızca üyelik işaretlendiğinde gösterilir', async () => {
    mockProfile({ isStkMember: false, stkTitle: null });

    render(<ProfilePage />);
    fireEvent.click(await screen.findByRole('button', { name: 'STK görevi tanımla' }));

    const checkbox = screen.getByRole('checkbox', { name: /STK bünyesinde görevli/ });
    expect(checkbox).not.toBeChecked();
    expect(screen.queryByLabelText('STK görev unvanı')).not.toBeInTheDocument();

    fireEvent.click(checkbox);
    const input = screen.getByLabelText('STK görev unvanı');
    expect(input).toBeEnabled();

    fireEvent.change(input, { target: { value: 'Genç İHH Kadın Sorumlusu' } });
    fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }));

    await waitFor(() => expect(updateVolunteerProfile).toHaveBeenCalledWith('5', {
      isStkMember: true,
      stkTitle: 'Genç İHH Kadın Sorumlusu',
    }));
    expect(await screen.findByText('Genç İHH Kadın Sorumlusu')).toBeInTheDocument();
  });

  it('mevcut görev unvanı düzenlenip kaydedilir', async () => {
    render(<ProfilePage />);

    fireEvent.click(await screen.findByRole('button', { name: 'STK görev unvanını düzenle' }));

    const input = screen.getByLabelText('STK görev unvanı');
    expect(input).toHaveValue('Teşkilat Başkanı');
    fireEvent.change(input, { target: { value: 'Genç İHH Kadın Sorumlusu' } });
    fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }));

    await waitFor(() => expect(updateVolunteerProfile).toHaveBeenCalledWith('5', {
      isStkMember: true,
      stkTitle: 'Genç İHH Kadın Sorumlusu',
    }));
  });

  it('görev unvanı onay alınarak silinir', async () => {
    render(<ProfilePage />);

    fireEvent.click(await screen.findByRole('button', { name: 'STK görev unvanını düzenle' }));
    fireEvent.click(screen.getByRole('button', { name: 'Görevi sil' }));

    expect(confirmSpy).toHaveBeenCalledWith(expect.stringContaining('görev unvanı silinecek'));
    await waitFor(() => expect(updateVolunteerProfile).toHaveBeenCalledWith('5', { stkTitle: null }));
  });

  it('üyelik kaldırılırken unvan null olarak kaydedilir ve onay istenir', async () => {
    render(<ProfilePage />);

    fireEvent.click(await screen.findByRole('button', { name: 'STK görev unvanını düzenle' }));
    fireEvent.click(screen.getByRole('checkbox', { name: /STK bünyesinde görevli/ }));
    expect(screen.getByText(/görev unvanı da silinir/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }));

    expect(confirmSpy).toHaveBeenCalledWith(expect.stringContaining('STK üyeliği kaldırılacak'));
    await waitFor(() => expect(updateVolunteerProfile).toHaveBeenCalledWith('5', {
      isStkMember: false,
      stkTitle: null,
    }));
  });

  it('VOLUNTEER kullanıcı düzenleme kontrolünü görmez', async () => {
    getStoredUser.mockReturnValue({ role: 'VOLUNTEER' });

    render(<ProfilePage />);

    expect(await screen.findByText('Teşkilat Başkanı')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'STK görev unvanını düzenle' })).not.toBeInTheDocument();
  });
});
