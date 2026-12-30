import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('xlsx', () => ({
  read: vi.fn(),
  utils: { sheet_to_json: vi.fn() },
}));
vi.mock('../services/api', () => ({
  createApplication: vi.fn(),
  getStoredUser: vi.fn(() => null),
  importVolunteers: vi.fn(),
  undoVolunteerImport: vi.fn(),
}));
vi.mock('../components/Sidebar', () => ({ default: () => <div /> }));
vi.mock('../components/Navbar', () => ({ default: () => <div /> }));

import * as XLSX from 'xlsx';
import { createApplication, getStoredUser, importVolunteers, undoVolunteerImport } from '../services/api';
import DataEntryPage from './DataEntryPage';

const makeFile = (name = 'gonulluler.csv') => ({
  name,
  arrayBuffer: async () => new ArrayBuffer(8),
});

const setSheetRows = (rows) => {
  XLSX.read.mockReturnValue({ SheetNames: ['Sheet1'], Sheets: { Sheet1: {} } });
  XLSX.utils.sheet_to_json.mockReturnValue(rows);
};

const selectFile = (file = makeFile()) => {
  const input = document.querySelector('input[type="file"]');
  fireEvent.change(input, { target: { files: [file] } });
};

describe('Veri Girişi – ön izleme ve kaydetme', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    window.location.hash = '';
    getStoredUser.mockReturnValue(null);
    createApplication.mockResolvedValue({ id: 42, name: 'Yeni Başvuru' });
    setSheetRows([
      { 'İsim': 'Ayşe Yılmaz', 'Şehir': 'Ankara', 'Cinsiyet': 'Kadın', 'Yaş': 24, 'Eğitim': 'Lisans' },
      { 'İsim': 'Mehmet Demir', 'Şehir': 'İzmir', 'Cinsiyet': 'Erkek', 'Yaş': 31, 'Eğitim': 'Yüksek Lisans' },
    ]);
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('dosya yüklendiğinde kaydetmez, ön izleme gösterir', async () => {
    render(<DataEntryPage />);
    selectFile();

    expect(await screen.findByText('Ayşe Yılmaz')).toBeInTheDocument();
    expect(screen.getByText('Mehmet Demir')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Ön İzleme' })).toBeInTheDocument();
    expect(importVolunteers).not.toHaveBeenCalled();
  });

  it('kaydetmeden önce satır silinebilir', async () => {
    render(<DataEntryPage />);
    selectFile();

    fireEvent.click(await screen.findByRole('button', { name: '2. satırı sil' }));

    expect(screen.queryByText('Ayşe Yılmaz')).not.toBeInTheDocument();
    expect(screen.getByText('Mehmet Demir')).toBeInTheDocument();
  });

  it('Kaydet butonuyla kaydeder ve başarı mesajı gösterir', async () => {
    importVolunteers.mockResolvedValue({ imported: 2, volunteerIds: [11, 12] });

    render(<DataEntryPage />);
    selectFile();
    fireEvent.click(await screen.findByRole('button', { name: 'Kaydet' }));

    await waitFor(() => expect(importVolunteers).toHaveBeenCalledTimes(1));
    expect(importVolunteers).toHaveBeenCalledWith([
      { name: 'Ayşe Yılmaz', city: 'Ankara', gender: 'Kadın', age: 24, education: 'Lisans' },
      { name: 'Mehmet Demir', city: 'İzmir', gender: 'Erkek', age: 31, education: 'Yüksek Lisans' },
    ]);
    expect(await screen.findByText(/2 gönüllü başarıyla kaydedildi/)).toBeInTheDocument();
  });

  it('son içe aktarmayı geri alır', async () => {
    localStorage.setItem('lastVolunteerImport', JSON.stringify({ ids: [11, 12], count: 2 }));
    undoVolunteerImport.mockResolvedValue({ deleted: 2, volunteerIds: [11, 12] });

    render(<DataEntryPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Son içe aktarmayı geri al' }));

    await waitFor(() => expect(undoVolunteerImport).toHaveBeenCalledWith([11, 12]));
    expect(await screen.findByText(/Son içe aktarma geri alındı/)).toBeInTheDocument();
  });

  it('geçersiz satır varken kaydetmeyi engeller', async () => {
    setSheetRows([
      { 'İsim': '', 'Şehir': 'Ankara', 'Cinsiyet': 'Kadın', 'Yaş': 24, 'Eğitim': 'Lisans' },
    ]);

    render(<DataEntryPage />);
    selectFile();

    const saveButton = await screen.findByRole('button', { name: 'Kaydet' });
    expect(saveButton).toBeDisabled();
    expect(importVolunteers).not.toHaveBeenCalled();
  });

  it('IL_SORUMLUSU tek başvuru formunu görür; toplu yükleme ve dosya alanları gizlidir', () => {
    getStoredUser.mockReturnValue({ role: 'IL_SORUMLUSU', provinceName: 'Ankara' });

    const { container } = render(<DataEntryPage />);

    expect(screen.getByRole('heading', { name: 'Veri Girişi' })).toBeInTheDocument();
    expect(screen.getByLabelText('Ad Soyad')).toBeInTheDocument();
    expect(screen.getByLabelText('İl')).toBeDisabled();
    expect(screen.getByLabelText('İl')).toHaveValue('Ankara');
    expect(screen.queryByRole('button', { name: 'Toplu yükleme' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tek başvuru' })).not.toBeInTheDocument();
    expect(container.querySelector('input[type="file"]')).not.toBeInTheDocument();
    expect(screen.queryByText(/Örnek Excel Formu/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Sürükle Bırak/i)).not.toBeInTheDocument();
  });

  it('IL_SORUMLUSU tek başvuruyu il bilgisi göndermeden kaydeder', async () => {
    getStoredUser.mockReturnValue({ role: 'IL_SORUMLUSU', provinceName: 'Ankara' });
    render(<DataEntryPage />);

    fireEvent.change(screen.getByLabelText('Ad Soyad'), { target: { value: 'Yeni Başvuru' } });
    expect(screen.getByRole('radiogroup', { name: 'Cinsiyet' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'Kadın' }));
    fireEvent.change(screen.getByLabelText('Yaş'), { target: { value: '28' } });
    fireEvent.change(screen.getByLabelText('Eğitim Düzeyi'), { target: { value: 'Lisans' } });
    fireEvent.change(screen.getByLabelText('Telefon'), { target: { value: '0555 000 00 00' } });
    fireEvent.change(screen.getByLabelText('E-posta'), { target: { value: 'yeni@example.com' } });
    fireEvent.change(screen.getByLabelText('Adres'), { target: { value: 'Ankara' } });
    fireEvent.change(screen.getByLabelText('Ön Yazı'), { target: { value: 'Gönüllü olmak istiyorum.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Başvuruyu Kaydet' }));

    await waitFor(() => expect(createApplication).toHaveBeenCalledTimes(1));
    const payload = createApplication.mock.calls[0][0];
    expect(payload).toEqual({
      name: 'Yeni Başvuru',
      gender: 'Kadın',
      age: 28,
      education: 'Lisans',
      phone: '0555 000 00 00',
      email: 'yeni@example.com',
      address: 'Ankara',
      coverLetter: 'Gönüllü olmak istiyorum.',
    });
    expect(payload).not.toHaveProperty('city');
    expect(payload).not.toHaveProperty('provinceId');
    expect(await screen.findByText(/Yeni Başvuru başvurusu kaydedildi/)).toBeInTheDocument();
    expect(window.location.hash).toBe('#application/42');
  });

  it('IL_SORUMLUSU eksik zorunlu alanlarla başvuru gönderemez', async () => {
    getStoredUser.mockReturnValue({ role: 'IL_SORUMLUSU', provinceName: 'Ankara' });
    render(<DataEntryPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Başvuruyu Kaydet' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Ad soyad zorunludur.');
    expect(createApplication).not.toHaveBeenCalled();
  });

  it('ADMIN toplu yükleme görünümünü korur ve tek başvuru moduna geçebilir', async () => {
    getStoredUser.mockReturnValue({ role: 'ADMIN' });
    const { container } = render(<DataEntryPage />);

    expect(container.querySelector('input[type="file"]')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Toplu yükleme' })).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'Tek başvuru' }));
    expect(container.querySelector('input[type="file"]')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Şehir')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Ad Soyad'), { target: { value: 'Admin Başvuru' } });
    fireEvent.click(screen.getByRole('radio', { name: 'Erkek' }));
    fireEvent.change(screen.getByLabelText('Yaş'), { target: { value: '30' } });
    fireEvent.change(screen.getByLabelText('Şehir'), { target: { value: 'İzmir' } });
    fireEvent.change(screen.getByLabelText('Eğitim Düzeyi'), { target: { value: 'Yüksek Lisans' } });
    fireEvent.click(screen.getByRole('button', { name: 'Başvuruyu Kaydet' }));

    await waitFor(() => expect(createApplication).toHaveBeenCalledWith(expect.objectContaining({
      name: 'Admin Başvuru',
      city: 'İzmir',
      gender: 'Erkek',
      age: 30,
      education: 'Yüksek Lisans',
    })));
  });

  it('IL_SORUMLUSU kaydetme API hatasında role=alert mesajı gösterir, formu temizlemez ve başarı mesajı göstermez', async () => {
    getStoredUser.mockReturnValue({ role: 'IL_SORUMLUSU', provinceName: 'Ankara' });
    createApplication.mockRejectedValueOnce({ response: { data: { error: 'Sunucu kaydı reddetti.' } } });
    render(<DataEntryPage />);

    fireEvent.change(screen.getByLabelText('Ad Soyad'), { target: { value: 'Hatalı Başvuru' } });
    fireEvent.click(screen.getByRole('radio', { name: 'Kadın' }));
    fireEvent.change(screen.getByLabelText('Yaş'), { target: { value: '29' } });
    fireEvent.change(screen.getByLabelText('Eğitim Düzeyi'), { target: { value: 'Lisans' } });
    fireEvent.change(screen.getByLabelText('Telefon'), { target: { value: '0555 111 22 33' } });
    fireEvent.click(screen.getByRole('button', { name: 'Başvuruyu Kaydet' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Sunucu kaydı reddetti.');
    expect(screen.getByLabelText('Ad Soyad')).toHaveValue('Hatalı Başvuru');
    expect(screen.getByRole('radio', { name: 'Kadın' })).toBeChecked();
    expect(screen.getByLabelText('Yaş')).toHaveValue(29);
    expect(screen.getByLabelText('Eğitim Düzeyi')).toHaveValue('Lisans');
    expect(screen.getByLabelText('Telefon')).toHaveValue('0555 111 22 33');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.queryByText(/başvurusu kaydedildi/i)).not.toBeInTheDocument();
    expect(window.location.hash).toBe('');
  });

  it('Temizle butonu form alanlarını sıfırlar, kilitli İl alanının otomatik değerini korur', () => {
    getStoredUser.mockReturnValue({ role: 'IL_SORUMLUSU', provinceName: 'Ankara' });
    render(<DataEntryPage />);

    fireEvent.change(screen.getByLabelText('Ad Soyad'), { target: { value: 'Temizlenecek Kişi' } });
    fireEvent.click(screen.getByRole('radio', { name: 'Erkek' }));
    fireEvent.change(screen.getByLabelText('Yaş'), { target: { value: '35' } });
    fireEvent.change(screen.getByLabelText('Eğitim Düzeyi'), { target: { value: 'Ön Lisans' } });
    fireEvent.change(screen.getByLabelText('Telefon'), { target: { value: '0555 999 88 77' } });
    fireEvent.change(screen.getByLabelText('E-posta'), { target: { value: 'temizle@example.com' } });
    fireEvent.change(screen.getByLabelText('Adres'), { target: { value: 'Ankara' } });
    fireEvent.change(screen.getByLabelText('Ön Yazı'), { target: { value: 'Ön yazı metni' } });

    fireEvent.click(screen.getByRole('button', { name: 'Temizle' }));

    expect(screen.getByLabelText('Ad Soyad')).toHaveValue('');
    expect(screen.getByRole('radio', { name: 'Erkek' })).not.toBeChecked();
    expect(screen.getByRole('radio', { name: 'Kadın' })).not.toBeChecked();
    expect(screen.getByLabelText('Yaş')).toHaveValue(null);
    expect(screen.getByLabelText('Eğitim Düzeyi')).toHaveValue('');
    expect(screen.getByLabelText('Telefon')).toHaveValue('');
    expect(screen.getByLabelText('E-posta')).toHaveValue('');
    expect(screen.getByLabelText('Adres')).toHaveValue('');
    expect(screen.getByLabelText('Ön Yazı')).toHaveValue('');

    const provinceInput = screen.getByLabelText('İl');
    expect(provinceInput).toHaveValue('Ankara');
    expect(provinceInput).toBeDisabled();
    expect(provinceInput).toHaveAttribute('readonly');
  });

  it('IL_SORUMLUSU için son başvurular, benzer isim uyarısı, toplu yükleme ve Onaya Gönder bulunmaz', () => {
    getStoredUser.mockReturnValue({ role: 'IL_SORUMLUSU', provinceName: 'Ankara' });
    const { container } = render(<DataEntryPage />);

    expect(screen.queryByText(/Son başvurular/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Benzer isim/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Toplu yükleme/i })).not.toBeInTheDocument();
    expect(screen.queryByText('Sürükle Bırak')).not.toBeInTheDocument();
    expect(screen.queryByText(/Örnek Excel Formu/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Onaya Gönder/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/Onaya Gönder/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Ön İzleme' })).not.toBeInTheDocument();
    expect(container.querySelector('input[type="file"]')).not.toBeInTheDocument();
    expect(importVolunteers).not.toHaveBeenCalled();
    expect(undoVolunteerImport).not.toHaveBeenCalled();
  });

  it('IL_SORUMLUSU formunda eğitim seçenekleri dört değerle korunur', () => {
    getStoredUser.mockReturnValue({ role: 'IL_SORUMLUSU', provinceName: 'Ankara' });
    render(<DataEntryPage />);

    const select = screen.getByLabelText('Eğitim Düzeyi');
    const options = Array.from(select.querySelectorAll('option')).map((option) => option.value).filter(Boolean);
    expect(options).toEqual(['Lise', 'Ön Lisans', 'Lisans', 'Yüksek Lisans']);
  });
});
