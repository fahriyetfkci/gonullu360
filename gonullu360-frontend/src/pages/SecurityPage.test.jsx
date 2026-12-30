import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../components/Sidebar', () => ({ default: () => <div /> }));
vi.mock('../components/Navbar', () => ({ default: () => <div /> }));
vi.mock('../utils/csv', () => ({ downloadCsv: vi.fn() }));
vi.mock('../services/api', () => ({
  disableMfa: vi.fn(),
  enableMfa: vi.fn(),
  getAccountActivity: vi.fn(),
  getApplications: vi.fn(),
  getManagedEvents: vi.fn(),
  getVolunteers: vi.fn(),
  getUser: vi.fn(),
  logoutAll: vi.fn(),
  requestPasswordReset: vi.fn(),
  setupMfa: vi.fn(),
}));

import {
  disableMfa,
  enableMfa,
  getAccountActivity,
  getApplications,
  getManagedEvents,
  getVolunteers,
  getUser,
  logoutAll,
  requestPasswordReset,
  setupMfa,
} from '../services/api';
import { downloadCsv } from '../utils/csv';
import SecurityPage from './SecurityPage';

const baseActivity = {
  logs: [
    { id: 1, action: 'LOGIN_SUCCESS', metadata: {}, ipAddress: '127.0.0.1', createdAt: '2026-12-22T09:15:00.000Z' },
    { id: 2, action: 'LOGIN_FAILED_PASSWORD', metadata: { locked: false }, ipAddress: '10.0.0.4', createdAt: '2026-12-21T20:00:00.000Z' },
    { id: 3, action: 'GROUP_CREATE', metadata: { name: 'Eğitim Gönüllüleri' }, ipAddress: '127.0.0.1', createdAt: '2026-12-20T11:00:00.000Z' },
  ],
  sessions: [
    { id: 's1', userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120', ipAddress: '127.0.0.1', createdAt: '2026-12-22T09:15:00.000Z' },
  ],
  lastLoginAt: '2026-12-22T09:15:00.000Z',
  isVerified: true,
  name: 'Demo İl Sorumlusu',
  email: 'demo.il@gonullu360.local',
  role: 'IL_SORUMLUSU',
  provinceName: 'İstanbul',
};

describe('Güvenlik ve Yedekleme sayfası', () => {
  let confirmSpy;

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    getUser.mockResolvedValue({
      user: { id: 'u1', name: 'Demo İl Sorumlusu', email: 'demo.il@gonullu360.local', role: 'IL_SORUMLUSU', mfaEnabled: false },
    });
    getAccountActivity.mockResolvedValue(baseActivity);
    logoutAll.mockResolvedValue({ message: 'ok' });
    requestPasswordReset.mockResolvedValue({ message: 'ok' });
    setupMfa.mockResolvedValue({ secret: 'JBSWY3DPEHPK3PXP', otpAuthUrl: 'otpauth://totp/G%C3%B6n%C3%BCll%C3%BC%20360:demo.il@gonullu360.local?secret=JBSWY3DPEHPK3PXP&issuer=G%C3%B6n%C3%BCll%C3%BC%20360' });
    enableMfa.mockResolvedValue({ backupCodes: ['AAAA1111', 'BBBB2222'] });
    disableMfa.mockResolvedValue({ message: 'ok' });
    getVolunteers.mockResolvedValue({
      volunteers: [{ id: 3, name: 'Ayşe Yılmaz', volunteerCode: '#00003', city: 'İstanbul', provinceName: 'İstanbul', gender: 'Kadın', age: 25, education: 'Lisans', phone: '0555', email: 'ayse@example.com', eventCount: 2, active: 1 }],
      pagination: { total: 1, page: 1, totalPages: 1 },
    });
    getApplications.mockResolvedValue({
      applications: [{ id: 4, name: 'Bora Demir', city: 'İstanbul', provinceName: 'İstanbul', gender: 'Erkek', age: 30, education: 'Lisans', phone: '0556', email: 'bora@example.com', status: 'İşlem Bekliyor', applicationDate: '2026-02-01T00:00:00.000Z' }],
      pagination: { total: 1, page: 1, totalPages: 1 },
    });
    getManagedEvents.mockResolvedValue({
      items: [{ id: 5, name: 'Ortaokul Buluşması', startsAt: '2026-12-23T06:00:00.000Z', endsAt: '2026-12-23T09:00:00.000Z', address: 'İstanbul', capacity: 40, participantCount: 5, status: 'SCHEDULED' }],
      pagination: { total: 1, page: 1, limit: 100 },
    });
    confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
  });

  it('STK referans başlığı, özet kartları, hareketler, oturumlar ve MFA bölümünü gösterir', async () => {
    render(<SecurityPage />);

    expect(screen.getByRole('heading', { name: 'Güvenlik ve Yedekleme' })).toBeInTheDocument();
    expect(await screen.findByText('Oturum açıldı')).toBeInTheDocument();
    expect(screen.getByText('Başarısız giriş denemesi')).toBeInTheDocument();
    expect(screen.getByText('Gönüllü grubu oluşturuldu')).toBeInTheDocument();
    expect(screen.getByText(/Eğitim Gönüllüleri/)).toBeInTheDocument();
    expect(screen.getByText('Chrome, Windows')).toBeInTheDocument();
    expect(screen.getAllByText('Doğrulandı').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Açık oturum')).toBeInTheDocument();
    expect(screen.getByText('İki Aşamalı Doğrulama')).toBeInTheDocument();
    expect(screen.getByText('Kurulumu Başlat')).toBeInTheDocument();
  });

  it('IL_SORUMLUSU için CSV dışa aktarma bölümünü ve butonlarını gizler, export tetiklemez', async () => {
    render(<SecurityPage />);
    await screen.findByText('Oturum açıldı');

    expect(screen.queryByRole('heading', { name: 'Kayıtların kopyası' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /kayıtlarını indir/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/Veritabanının tam yedeği sistem yöneticinizin sorumluluğundadır/)).not.toBeInTheDocument();
    expect(getVolunteers).not.toHaveBeenCalled();
    expect(getApplications).not.toHaveBeenCalled();
    expect(getManagedEvents).not.toHaveBeenCalled();
    expect(downloadCsv).not.toHaveBeenCalled();
    // Normal güvenlik özellikleri IL için görünür kalır.
    expect(screen.getByText('Açık oturum')).toBeInTheDocument();
    expect(screen.getByText('İki Aşamalı Doğrulama')).toBeInTheDocument();
    expect(screen.getByText('Şifre')).toBeInTheDocument();
  });

  it('hareket türü filtresine göre kayıtları süzer', async () => {
    render(<SecurityPage />);
    await screen.findByText('Oturum açıldı');

    fireEvent.click(screen.getByRole('button', { name: /Risk/ }));
    expect(screen.getByText('Başarısız giriş denemesi')).toBeInTheDocument();
    expect(screen.queryByText('Oturum açıldı')).not.toBeInTheDocument();
    expect(screen.queryByText('Gönüllü grubu oluşturuldu')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Veri/ }));
    expect(screen.getByText('Gönüllü grubu oluşturuldu')).toBeInTheDocument();
    expect(screen.queryByText('Başarısız giriş denemesi')).not.toBeInTheDocument();
  });

  it('tüm cihazlardan çıkış onay alarak oturumu kapatır', async () => {
    render(<SecurityPage />);
    await screen.findByText('Oturum açıldı');

    fireEvent.click(screen.getByRole('button', { name: 'Tüm cihazlardan çık' }));
    expect(confirmSpy).toHaveBeenCalledWith(expect.stringContaining('tüm cihazlardan çıkış'));
    await waitFor(() => expect(logoutAll).toHaveBeenCalledTimes(1));
  });

  it('şifre değiştirme bağlantısı gönderir ve sonucu bildirir', async () => {
    render(<SecurityPage />);
    await screen.findByText('Oturum açıldı');

    fireEvent.click(screen.getByRole('button', { name: 'Değiştirme bağlantısı gönder' }));
    await waitFor(() => expect(requestPasswordReset).toHaveBeenCalledWith('demo.il@gonullu360.local'));
    expect(await screen.findByRole('status')).toHaveTextContent('Şifre değiştirme bağlantısı demo.il@gonullu360.local adresine gönderildi.');
  });

  it('ADMIN gönüllü kayıtlarını CSV olarak indirir ve yalnızca izin verilen API verisini kullanır', async () => {
    getUser.mockResolvedValue({
      user: { id: 'u1', name: 'Demo Yönetici', email: 'demo.admin@gonullu360.local', role: 'ADMIN', mfaEnabled: false },
    });
    render(<SecurityPage />);
    await screen.findByText('Oturum açıldı');

    expect(screen.getByRole('heading', { name: 'Kayıtların kopyası' })).toBeInTheDocument();
    expect(screen.getByText(/Veritabanının tam yedeği sistem yöneticinizin sorumluluğundadır/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Gönüllüler kayıtlarını indir' }));
    await waitFor(() => expect(downloadCsv).toHaveBeenCalledWith('gonulluler', expect.any(Array)));
    const rows = downloadCsv.mock.calls[0][1];
    expect(rows[0]).toContain('Ad Soyad');
    expect(rows[1]).toContain('Ayşe Yılmaz');
    expect(getVolunteers).toHaveBeenCalledWith(expect.objectContaining({ page: 1, limit: 100 }));
    expect(getApplications).not.toHaveBeenCalled();
  });

  it('ADMIN başvuru ve etkinlik dışa aktarımlarını da üretir', async () => {
    getUser.mockResolvedValue({
      user: { id: 'u1', name: 'Demo Yönetici', email: 'demo.admin@gonullu360.local', role: 'ADMIN', mfaEnabled: false },
    });
    render(<SecurityPage />);
    await screen.findByText('Oturum açıldı');

    fireEvent.click(screen.getByRole('button', { name: 'Başvurular kayıtlarını indir' }));
    await waitFor(() => expect(downloadCsv).toHaveBeenCalledWith('basvurular', expect.any(Array)));
    expect(getApplications).toHaveBeenCalledWith(1, 100, '', 'tümü', '');

    fireEvent.click(screen.getByRole('button', { name: 'Etkinlikler kayıtlarını indir' }));
    await waitFor(() => expect(downloadCsv).toHaveBeenCalledWith('etkinlikler', expect.any(Array)));
    expect(getManagedEvents).toHaveBeenCalledWith(expect.objectContaining({ page: 1, limit: 100 }));
  });

  it('MFA kurulum ve etkinleştirme akışını korur', async () => {
    render(<SecurityPage />);
    await screen.findByText('Oturum açıldı');

    fireEvent.click(screen.getByRole('button', { name: 'Kurulumu Başlat' }));
    expect(await screen.findByText('JBSWY3DPEHPK3PXP')).toBeInTheDocument();
    const mfaCard = screen.getByRole('heading', { name: 'İki Aşamalı Doğrulama' }).closest('section');
    expect(within(mfaCard).getByRole('status')).toHaveTextContent('Doğrulayıcı uygulamanıza aşağıdaki anahtarı ekleyin.');
    expect(within(mfaCard).getByText(/otpauth:\/\/totp/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Doğrulama kodu'), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: 'Etkinleştir' }));

    await waitFor(() => expect(enableMfa).toHaveBeenCalledWith('123456'));
    expect(await screen.findByText('AAAA1111')).toBeInTheDocument();
  });

  it('MFA kurulumu başlatılırken yüklenme gösterir ve ikinci isteği engeller', async () => {
    let resolveSetup;
    setupMfa.mockReturnValueOnce(new Promise(resolve => { resolveSetup = resolve; }));
    render(<SecurityPage />);
    await screen.findByText('Oturum açıldı');

    const button = screen.getByRole('button', { name: 'Kurulumu Başlat' });
    fireEvent.click(button);
    const loadingButton = await screen.findByRole('button', { name: 'Kurulum başlatılıyor…' });
    expect(loadingButton).toBeDisabled();
    expect(loadingButton).toHaveAttribute('aria-busy', 'true');
    fireEvent.click(loadingButton);
    expect(setupMfa).toHaveBeenCalledTimes(1);

    resolveSetup({ secret: 'JBSWY3DPEHPK3PXP', otpAuthUrl: 'otpauth://totp/test' });
    expect(await screen.findByText('JBSWY3DPEHPK3PXP')).toBeInTheDocument();
  });

  it('MFA kurulum API hatasını MFA kartı içinde anlaşılır biçimde gösterir', async () => {
    setupMfa.mockRejectedValueOnce({ response: { data: { error: 'Bu işlem için yetkiniz yok' } } });
    render(<SecurityPage />);
    await screen.findByText('Oturum açıldı');

    fireEvent.click(screen.getByRole('button', { name: 'Kurulumu Başlat' }));

    const mfaCard = screen.getByRole('heading', { name: 'İki Aşamalı Doğrulama' }).closest('section');
    expect(await within(mfaCard).findByRole('alert')).toHaveTextContent('Bu işlem için yetkiniz yok');
    expect(within(mfaCard).getByRole('button', { name: 'Kurulumu Başlat' })).toBeEnabled();
    expect(screen.queryByText('JBSWY3DPEHPK3PXP')).not.toBeInTheDocument();
  });

  it('ağ hatası oluşursa MFA kurulumu için açıklayıcı mesaj gösterir', async () => {
    setupMfa.mockRejectedValueOnce(new Error('Network Error'));
    render(<SecurityPage />);
    await screen.findByText('Oturum açıldı');

    fireEvent.click(screen.getByRole('button', { name: 'Kurulumu Başlat' }));

    const mfaCard = screen.getByRole('heading', { name: 'İki Aşamalı Doğrulama' }).closest('section');
    expect(await within(mfaCard).findByRole('alert')).toHaveTextContent('MFA kurulumu başlatılamadı. Bağlantınızı kontrol edip tekrar deneyin.');
  });

  it('MFA kurulum iptalinde formu kapatır ve mesajları temizler', async () => {
    render(<SecurityPage />);
    await screen.findByText('Oturum açıldı');

    fireEvent.click(screen.getByRole('button', { name: 'Kurulumu Başlat' }));
    expect(await screen.findByText('JBSWY3DPEHPK3PXP')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'İptal' }));

    expect(screen.queryByText('JBSWY3DPEHPK3PXP')).not.toBeInTheDocument();
    expect(screen.queryByText('Doğrulayıcı uygulamanıza aşağıdaki anahtarı ekleyin.')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Kurulumu Başlat' })).toBeEnabled();
  });

  it('hareketler yüklenemezse hata gösterir ve tekrar dener', async () => {
    getAccountActivity
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce(baseActivity);
    render(<SecurityPage />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Hesap hareketleri yüklenemedi');
    fireEvent.click(screen.getByRole('button', { name: 'Tekrar Dene' }));
    expect(await screen.findByText('Oturum açıldı')).toBeInTheDocument();
  });
});
