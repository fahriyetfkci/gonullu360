import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../components/Sidebar', () => ({
  default: () => null,
  normalizedPanelRole: (role) => {
    const value = String(role || '').trim().toUpperCase();
    if (value === 'ADMIN' || value === 'YÖNETİCİ') return 'ADMIN';
    if (value === 'IL_SORUMLUSU' || value === 'İL SORUMLUSU') return 'IL_SORUMLUSU';
    if (value === 'VOLUNTEER') return 'VOLUNTEER';
    return null;
  },
}));
vi.mock('../components/Navbar', () => ({ default: () => null }));
vi.mock('../services/api', () => ({
  getStoredUser: vi.fn(),
  getDataEntryProvincesApi: vi.fn().mockResolvedValue([]),
}));
vi.mock('../services/localStore', () => ({
  addReportTask: vi.fn(),
  errorMessage: (error, fallback = 'İşlem tamamlanamadı.') => error?.response?.data?.error || error?.message || fallback,
  getDataUploadWithRows: vi.fn(),
  getDataUploads: vi.fn(),
  getReportTasks: vi.fn(),
  isReportOverdue: vi.fn(() => false),
  loadDataUploads: vi.fn(),
  loadReportTasks: vi.fn(),
  removeDataUpload: vi.fn(),
  removeReportTask: vi.fn(),
  STORE_CHANGE_EVENT: 'gonullu360:store-change',
  updateDataUpload: vi.fn(),
  updateReportTask: vi.fn(),
}));

import { getStoredUser, getDataEntryProvincesApi } from '../services/api';
import {
  getDataUploads,
  getReportTasks,
  loadDataUploads,
  loadReportTasks,
  updateReportTask,
} from '../services/localStore';
import DataRecordsPage from './DataRecordsPage';

const tasks = [
  { id: 1, title: 'Haftalık Rapor', region: 'İstanbul', period: 'Aralık', responsible: 'İl Sorumlusu', dueDate: '2026-12-20', status: 'todo' },
  { id: 2, title: 'Birim Raporu', region: 'İstanbul', period: 'Aralık', responsible: 'İl Sorumlusu', dueDate: '2026-12-25', status: 'pending', summary: 'Gönderilen özet' },
];

describe('DataRecordsPage – rol bazlı veri girişi görünümü', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    getReportTasks.mockReturnValue(tasks);
    loadReportTasks.mockResolvedValue(tasks);
    loadDataUploads.mockResolvedValue([]);
    getDataUploads.mockReturnValue([
      { id: 5, fileName: 'gonulluler.csv', size: 2048, rowCount: 2, status: 'pending', createdAt: '2026-12-16T10:00:00.000Z' },
    ]);
    getDataEntryProvincesApi.mockResolvedValue([]);
    updateReportTask.mockImplementation(async (id, patch) => ({ ...tasks.find((task) => task.id === id), ...patch }));
  });

  it('IL kullanıcısı yalnızca kendi iline ait rapor girişlerini görür; toplu yükleme ve onay/oluşturma aksiyonları gizlidir', async () => {
    getStoredUser.mockReturnValue({ role: 'IL_SORUMLUSU' });

    render(<DataRecordsPage />);

    expect(screen.getByRole('heading', { name: 'Veri Girişi' })).toBeInTheDocument();
    expect(screen.getByText('Kendi ilinize ait dönemsel rapor girişleri')).toBeInTheDocument();
    expect(screen.getByText('Haftalık Rapor')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Gönüllü listesi yükle/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Rapor görevi oluştur/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/Gönüllü listenizi toplu yükleyin/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Veri Yükle sayfasından gönderilen dosyalar/i)).not.toBeInTheDocument();
    expect(getDataUploads).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('tab', { name: /Onay bekleyen/i }));
    expect(screen.getByText('Birim Raporu')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Onayla' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Geri gönder' })).not.toBeInTheDocument();
  });

  it('IL todo görevde rapor özetini girip onaya gönderebilir; görev silme butonu görünmez', async () => {
    getStoredUser.mockReturnValue({ role: 'IL_SORUMLUSU' });

    render(<DataRecordsPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Rapor gir' }));

    expect(screen.getByRole('dialog', { name: 'Haftalık Rapor' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Görevi sil' })).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Rapor özeti'), { target: { value: 'İstanbul faaliyet özeti' } });
    fireEvent.click(screen.getByRole('button', { name: /Onaya gönder/i }));

    await waitFor(() => expect(updateReportTask).toHaveBeenCalledWith(1, {
      status: 'pending',
      summary: 'İstanbul faaliyet özeti',
    }));
  });

  it('ilk yüklemede veri gelmeden sayaçlarda 0 göstermez ve API sonucu gelince sekmeleri doldurur', async () => {
    getStoredUser.mockReturnValue({ role: 'IL_SORUMLUSU' });
    getReportTasks.mockReturnValue([]);
    let resolveLoad;
    loadReportTasks.mockReturnValueOnce(new Promise((resolve) => { resolveLoad = resolve; }));

    render(<DataRecordsPage />);

    expect(screen.getByRole('tab', { name: /Girilecek …/ })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Onay bekleyen …/ })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Onaylanan …/ })).toBeInTheDocument();
    expect(screen.queryByText('Girilecek rapor bulunmuyor.')).not.toBeInTheDocument();
    expect(screen.getAllByText('Raporlar yükleniyor…').length).toBeGreaterThan(0);

    const loadedTasks = [
      { id: 10, title: 'Yüklenecek Rapor', region: 'İstanbul', period: 'Aralık', responsible: 'İl Sorumlusu', dueDate: '2026-12-20', status: 'todo' },
      { id: 11, title: 'Onaydaki Rapor', region: 'İstanbul', period: 'Aralık', responsible: 'İl Sorumlusu', dueDate: '2026-12-21', status: 'pending', summary: 'Bekleyen özet' },
      { id: 12, title: 'Onaylı Rapor', region: 'İstanbul', period: 'Aralık', responsible: 'İl Sorumlusu', dueDate: '2026-12-22', status: 'approved', summary: 'Onaylı özet' },
    ];
    getReportTasks.mockReturnValue(loadedTasks);
    resolveLoad(loadedTasks);

    await waitFor(() => expect(screen.getByRole('tab', { name: /Girilecek 1/ })).toBeInTheDocument());
    expect(screen.getByRole('tab', { name: /Onay bekleyen 1/ })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Onaylanan 1/ })).toBeInTheDocument();
    expect(screen.getByText('Yüklenecek Rapor')).toBeInTheDocument();
  });

  it('ADMIN mevcut toplu yükleme, görev oluşturma ve onaylama/geri gönderme aksiyonlarını korur', () => {
    getStoredUser.mockReturnValue({ role: 'ADMIN' });

    render(<DataRecordsPage />);

    expect(screen.getByRole('button', { name: /Gönüllü listesi yükle/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Rapor görevi oluştur/i })).toBeInTheDocument();
    expect(screen.getByText(/Gönüllü listenizi toplu yükleyin/i)).toBeInTheDocument();
    expect(getDataUploads).toHaveBeenCalled();

    fireEvent.click(screen.getByRole('tab', { name: /Onay bekleyen/i }));
    expect(screen.getAllByRole('button', { name: 'Onayla' }).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByRole('button', { name: 'Geri gönder' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reddet' })).toBeInTheDocument();
  });
});
