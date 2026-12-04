import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('xlsx', () => ({
  read: vi.fn(),
  utils: { sheet_to_json: vi.fn() },
}));
vi.mock('../services/api', () => ({
  importVolunteers: vi.fn(),
  undoVolunteerImport: vi.fn(),
}));
vi.mock('../components/Sidebar', () => ({ default: () => <div /> }));
vi.mock('../components/Navbar', () => ({ default: () => <div /> }));

import * as XLSX from 'xlsx';
import { importVolunteers, undoVolunteerImport } from '../services/api';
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
});
