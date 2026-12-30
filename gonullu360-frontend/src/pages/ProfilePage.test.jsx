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
  addVolunteerEducation: vi.fn(),
  deleteVolunteerEducation: vi.fn(),
  getStoredUser: vi.fn(),
  getVolunteerProfile: vi.fn(),
  updateVolunteerProfile: vi.fn(),
}));
vi.mock('../components/Sidebar', () => ({ default: () => <div /> }));
vi.mock('../components/Navbar', () => ({ default: () => <div /> }));
vi.mock('../features/auth/AuthProvider', () => ({
  useAuth: () => ({ user: { role: 'IL_SORUMLUSU' }, status: 'authenticated' }),
}));

import { addVolunteerEducation, deleteVolunteerEducation, getStoredUser, getVolunteerProfile, updateVolunteerProfile } from '../services/api';
import { ThemeProvider } from '../features/theme/ThemeProvider';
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


describe('Profil – Gönüllü Yönetimi 5. aşama', () => {
  let confirmSpy;
  const richProfile = {
    ...baseProfile,
    provinceName: 'Ankara',
    birthDate: '2000-05-04T00:00:00.000Z',
    age: 26,
    department: 'Sosyoloji',
    education: 'Lisans',
    contact: { phone: '0555 111 00 01', email: 'ayse@example.com', address: 'Ankara' },
    interests: ['Eğitim', 'Sağlık'],
    languages: [{ language: 'İngilizce', level: 'B1' }],
    educations: [{ id: 11, level: 'Lisans', school: 'Ankara Üniversitesi', department: 'Psikoloji', startYear: 2019, current: true }],
    events: [{ id: 3, name: 'Ankara Etkinliği', date: '2026-04-01T00:00:00.000Z', completed: true, attendanceHours: 2.5 }],
    lastEvent: { id: 3, name: 'Ankara Etkinliği', date: '2026-04-01T00:00:00.000Z', completed: true },
    totalAttendanceHours: 3.75,
    summary: { eventCount: 1, totalAttendanceHours: 3.75, documentCount: 0, taskCount: 0 },
    managerNote: 'Saha notu',
  };

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.setItem('selectedVolunteerId', '5');
    window.history.replaceState(null, '', '#profile/5');
    getStoredUser.mockReturnValue({ role: 'IL_SORUMLUSU' });
    confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
    getVolunteerProfile.mockResolvedValue(richProfile);
    updateVolunteerProfile.mockImplementation(async (_id, patch) => ({ ...richProfile, ...patch }));
  });

  afterEach(() => {
    confirmSpy.mockRestore();
    localStorage.clear();
  });

  it('IL gerçek profil alanlarını, etkinlik geçmişini ve toplam katılım saatini görür; STK salt okunurdur', async () => {
    render(<ProfilePage />);

    expect(await screen.findByText('Teşkilat Başkanı')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'STK görev unvanını düzenle' })).not.toBeInTheDocument();
    expect(screen.getByText('0555 111 00 01')).toBeInTheDocument();
    expect(screen.getAllByText('ayse@example.com').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Sosyoloji').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('3.75 saat').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('04.05.2000 (26 yaşında)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Profili Düzenle' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Etkinlik Katılımı' }));
    expect(screen.getAllByText('Ankara Etkinliği').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('2.5 saat')).toBeInTheDocument();
    expect(screen.getAllByText('3.75 saat').length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole('button', { name: 'Eğitim Bilgileri' }));
    expect(screen.getByText('Ankara Üniversitesi')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Eğitim Ekle' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ankara Üniversitesi eğitimini sil' })).not.toBeInTheDocument();
  });

  it('IL profil düzenleme diyaloğunda ili kilitli görür ve yalnızca izin verilen alanları gönderir', async () => {
    render(<ProfilePage />);
    await screen.findByText('Profili Düzenle');

    fireEvent.click(screen.getByRole('button', { name: 'Profili Düzenle' }));
    const provinceInput = screen.getByLabelText('İl (kilitli)');
    expect(provinceInput).toBeDisabled();
    expect(provinceInput).toHaveValue('Ankara');

    fireEvent.change(screen.getByLabelText('Telefon'), { target: { value: '0555 999 88 77' } });
    fireEvent.change(screen.getByLabelText('Bölüm'), { target: { value: 'Saha' } });
    fireEvent.change(screen.getByLabelText('İlgi Alanları'), { target: { value: 'Eğitim, Sağlık' } });
    fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }));

    await waitFor(() => expect(updateVolunteerProfile).toHaveBeenCalledTimes(1));
    const [id, payload] = updateVolunteerProfile.mock.calls[0];
    expect(id).toBe('5');
    expect(payload).toMatchObject({
      birthDate: '2000-05-04',
      department: 'Saha',
      phone: '0555 999 88 77',
      email: 'ayse@example.com',
      address: 'Ankara',
      interests: ['Eğitim', 'Sağlık'],
      coverLetter: null,
    });
    expect(payload).not.toHaveProperty('isStkMember');
    expect(payload).not.toHaveProperty('stkTitle');
    expect(payload).not.toHaveProperty('provinceId');
    expect(payload).not.toHaveProperty('city');
  });

  it('ADMIN eğitim ekleyebilir ve eğitim kaydını silebilir', async () => {
    getStoredUser.mockReturnValue({ role: 'ADMIN' });
    addVolunteerEducation.mockResolvedValue({ id: 12 });
    deleteVolunteerEducation.mockResolvedValue({ message: 'Eğitim kaydı silindi' });
    render(<ProfilePage />);
    await screen.findByText('Ayşe Yılmaz');

    fireEvent.click(screen.getByRole('button', { name: 'Eğitim Bilgileri' }));
    fireEvent.change(screen.getByLabelText('Okul'), { target: { value: 'Yeni Okul' } });
    fireEvent.change(screen.getByLabelText('Bölüm'), { target: { value: 'Tarih' } });
    fireEvent.click(screen.getByRole('button', { name: 'Eğitim Ekle' }));

    await waitFor(() => expect(addVolunteerEducation).toHaveBeenCalledWith('5', expect.objectContaining({
      level: 'Lisans',
      school: 'Yeni Okul',
      department: 'Tarih',
      current: false,
    })));

    fireEvent.click(screen.getByRole('button', { name: 'Ankara Üniversitesi eğitimini sil' }));
    expect(confirmSpy).toHaveBeenCalled();
    await waitFor(() => expect(deleteVolunteerEducation).toHaveBeenCalledWith('5', 11));
  });
});

describe('Profil – dil yetkinlikleri ve tema', () => {
  const languageProfile = {
    ...baseProfile,
    provinceName: 'Ankara',
    contact: { phone: '0555 111 00 01', email: 'ayse@example.com', address: 'Ankara' },
    languages: [{ language: 'İngilizce', level: 'B1' }],
    educations: [{ id: 11, level: 'Lisans', school: 'Ankara Üniversitesi', department: 'Psikoloji', startYear: 2019, current: true }],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.setItem('selectedVolunteerId', '5');
    window.history.replaceState(null, '', '#profile/5');
    getStoredUser.mockReturnValue({ role: 'IL_SORUMLUSU' });
    getVolunteerProfile.mockResolvedValue(languageProfile);
    updateVolunteerProfile.mockImplementation(async (_id, patch) => ({ ...languageProfile, ...patch }));
  });

  afterEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
  });

  it('IL dil yetkinliklerini görüntüler, birden fazla dil ekler ve kaydeder', async () => {
    render(<ProfilePage />);
    await screen.findByText('Ayşe Yılmaz');

    fireEvent.click(screen.getByRole('button', { name: 'Dil Yetkinlikleri' }));
    expect(await screen.findByText('İngilizce')).toBeInTheDocument();
    expect(screen.getByText('B1')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Dilleri Düzenle' }));
    fireEvent.click(screen.getByRole('button', { name: '+ Dil Ekle' }));

    const languageInputs = screen.getAllByPlaceholderText('Dil ara...');
    expect(languageInputs).toHaveLength(2);
    fireEvent.focus(languageInputs[1]);
    fireEvent.change(languageInputs[1], { target: { value: 'Alm' } });
    fireEvent.mouseDown(screen.getByText('Almanca'));
    fireEvent.change(screen.getByLabelText('2. dil seviyesi'), { target: { value: 'B2' } });

    fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }));

    await waitFor(() => expect(updateVolunteerProfile).toHaveBeenCalledWith('5', {
      languages: [
        { language: 'İngilizce', level: 'B1' },
        { language: 'Almanca', level: 'B2' },
      ],
    }));
    expect(await screen.findByText('Almanca')).toBeInTheDocument();
    expect(screen.getByText('B2')).toBeInTheDocument();
  });

  it('dil seçilmeden kaydetmeye çalışınca kaydetmez ve uyarı gösterir', async () => {
    render(<ProfilePage />);
    await screen.findByText('Ayşe Yılmaz');

    fireEvent.click(screen.getByRole('button', { name: 'Dil Yetkinlikleri' }));
    fireEvent.click(screen.getByRole('button', { name: 'Dilleri Düzenle' }));
    fireEvent.click(screen.getByRole('button', { name: '+ Dil Ekle' }));
    fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Lütfen her satır için bir dil seçin.');
    expect(updateVolunteerProfile).not.toHaveBeenCalled();
  });

  it('aynı dili ikinci kez eklemeye izin vermez', async () => {
    render(<ProfilePage />);
    await screen.findByText('Ayşe Yılmaz');

    fireEvent.click(screen.getByRole('button', { name: 'Dil Yetkinlikleri' }));
    fireEvent.click(screen.getByRole('button', { name: 'Dilleri Düzenle' }));
    fireEvent.click(screen.getByRole('button', { name: '+ Dil Ekle' }));

    const languageInputs = screen.getAllByPlaceholderText('Dil ara...');
    fireEvent.focus(languageInputs[1]);
    fireEvent.change(languageInputs[1], { target: { value: 'İng' } });
    fireEvent.mouseDown(screen.getByText('İngilizce'));

    expect(await screen.findByRole('alert')).toHaveTextContent('Bu dili zaten eklediniz.');
  });

  it('profil dark tema kapsamında görüntülenir', async () => {
    localStorage.setItem('gonullu360.theme', 'dark');
    const { container } = render(<ThemeProvider><ProfilePage /></ThemeProvider>);

    expect(await screen.findByText('Ayşe Yılmaz')).toBeInTheDocument();
    expect(container.querySelector('.g360-theme-scope')).toHaveAttribute('data-theme', 'dark');
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
    expect(container.querySelector('.profile-layout')).toBeInTheDocument();
    expect(container.querySelector('.profile-photo-area')).toBeInTheDocument();
  });
});

describe('Profil – rol kontrolleri, mobil geçiş ve eksik alanlar', () => {
  const originalMatchMedia = window.matchMedia;
  const originalScrollTo = window.scrollTo;

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.setItem('selectedVolunteerId', '5');
    window.history.replaceState(null, '', '#profile/5');
    getVolunteerProfile.mockResolvedValue(baseProfile);
    updateVolunteerProfile.mockImplementation(async (_id, patch) => ({ ...baseProfile, ...patch }));
  });

  afterEach(() => {
    window.matchMedia = originalMatchMedia;
    window.scrollTo = originalScrollTo;
    localStorage.clear();
  });

  it('IL_SORUMLUSU ve ADMIN dil düzenleme ile yönetici notu düzenleme butonlarını görür', async () => {
    for (const role of ['IL_SORUMLUSU', 'ADMIN']) {
      getStoredUser.mockReturnValue({ role });
      const { unmount } = render(<ProfilePage />);
      expect(await screen.findByText('Ayşe Yılmaz')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Düzenle' })).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Dil Yetkinlikleri' }));
      expect(screen.getByRole('button', { name: 'Dilleri Düzenle' })).toBeInTheDocument();
      unmount();
    }
  });

  it('VOLUNTEER dil düzenleme ve yönetici notu düzenleme butonlarını görmez', async () => {
    getStoredUser.mockReturnValue({ role: 'VOLUNTEER' });
    render(<ProfilePage />);
    expect(await screen.findByText('Ayşe Yılmaz')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Düzenle' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Dil Yetkinlikleri' }));
    expect(screen.getByRole('heading', { name: 'Dil Yetkinlikleri' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Dilleri Düzenle' })).not.toBeInTheDocument();
  });

  it('mobilde bölüme tıklayınca detay açılır, sayfa başa kaydırılır ve aria-pressed güncellenir', async () => {
    getStoredUser.mockReturnValue({ role: 'IL_SORUMLUSU' });
    window.matchMedia = vi.fn(() => ({ matches: true, media: '(max-width: 760px)', addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    window.scrollTo = vi.fn();
    render(<ProfilePage />);
    expect(await screen.findByText('Ayşe Yılmaz')).toBeInTheDocument();

    const button = screen.getByRole('button', { name: 'Etkinlik Katılımı' });
    expect(button).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(button);
    expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });
    expect(screen.getByRole('heading', { name: 'Etkinlik Katılımı' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Etkinlik Katılımı panelini kapat' }));
    expect(screen.getByRole('heading', { name: 'Ayşe Yılmaz' })).toBeInTheDocument();
  });

  it('masaüstünde bölüme tıklayınca scroll çağrılmaz', async () => {
    getStoredUser.mockReturnValue({ role: 'IL_SORUMLUSU' });
    window.matchMedia = vi.fn(() => ({ matches: false, media: '(max-width: 760px)', addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    window.scrollTo = vi.fn();
    render(<ProfilePage />);
    expect(await screen.findByText('Ayşe Yılmaz')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Etkinlik Katılımı' }));
    expect(window.scrollTo).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: 'Etkinlik Katılımı' })).toBeInTheDocument();
  });

  it('eksik interests veya scores alanları sayfayı çökertmez', async () => {
    getStoredUser.mockReturnValue({ role: 'IL_SORUMLUSU' });
    getVolunteerProfile.mockResolvedValue({ ...baseProfile, interests: undefined, scores: undefined });
    render(<ProfilePage />);

    expect(await screen.findByText('Ayşe Yılmaz')).toBeInTheDocument();
    expect(screen.getByText('İlgi alanı eklenmemiş')).toBeInTheDocument();
    expect(screen.getAllByText('0%').length).toBeGreaterThanOrEqual(2);

    fireEvent.click(screen.getByRole('button', { name: 'Etkinlik Katılımı' }));
    expect(screen.getByText('%0')).toBeInTheDocument();
  });
});
