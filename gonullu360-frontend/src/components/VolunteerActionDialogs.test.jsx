import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../services/api', () => ({
  addVolunteer: vi.fn(),
  getVolunteerProfile: vi.fn(),
  updateVolunteer: vi.fn(),
  updateVolunteerProfile: vi.fn(),
}));
vi.mock('../services/localStore', () => ({
  errorMessage: vi.fn(),
  sendMessage: vi.fn(),
}));
vi.mock('../pages/messageUtils', () => ({
  analyzeSms: vi.fn(),
  MESSAGE_TEMPLATES: [],
}));

import { addVolunteer, updateVolunteer, updateVolunteerProfile } from '../services/api';
import { CreateVolunteerDialog, EditVolunteerDialog, EditVolunteerProfileDialog } from './VolunteerActionDialogs';

describe('gönüllü düzenleme ve oluşturma diyalogları', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('IL düzenlemesinde telefon, e-posta, eğitim ve aktiflik alanlarını gönderir, ili değiştirmez', async () => {
    updateVolunteer.mockResolvedValue({ id: 5, name: 'Ali Veli' });
    const onSaved = vi.fn();

    render(
      <EditVolunteerDialog
        volunteer={{
          id: 5,
          name: 'Ali Veli',
          city: 'Ankara',
          gender: 'Erkek',
          age: 30,
          education: 'Lisans',
          phone: '0555 111 22 33',
          email: 'ali@example.com',
          active: 1,
        }}
        provinceName="Ankara"
        isProvinceManager
        onClose={() => {}}
        onSaved={onSaved}
      />,
    );

    fireEvent.change(screen.getByLabelText('Telefon'), { target: { value: '0555 999 88 77' } });
    fireEvent.change(screen.getByLabelText('E-posta'), { target: { value: 'yeni@example.com' } });
    fireEvent.change(screen.getByLabelText('Eğitim Düzeyi'), { target: { value: 'Yüksek Lisans' } });
    fireEvent.click(screen.getByLabelText('Aktif gönüllü'));
    fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }));

    await waitFor(() => expect(updateVolunteer).toHaveBeenCalledTimes(1));
    const [id, payload] = updateVolunteer.mock.calls[0];
    expect(id).toBe(5);
    expect(payload).toMatchObject({
      name: 'Ali Veli',
      gender: 'Erkek',
      age: 30,
      education: 'Yüksek Lisans',
      phone: '0555 999 88 77',
      email: 'yeni@example.com',
      active: false,
    });
    expect(payload).not.toHaveProperty('city');
    expect(onSaved).toHaveBeenCalled();
  });

  it('IL oluşturmasında iletişim ve eğitim alanlarını gönderir, şehir göndermez', async () => {
    addVolunteer.mockResolvedValue({ id: 9, name: 'Yeni Gönüllü' });
    const onCreated = vi.fn();

    render(
      <CreateVolunteerDialog
        provinceName="Ankara"
        isProvinceManager
        onClose={() => {}}
        onCreated={onCreated}
      />,
    );

    fireEvent.change(screen.getByLabelText('Ad Soyad'), { target: { value: 'Yeni Gönüllü' } });
    fireEvent.change(screen.getByLabelText('Cinsiyet'), { target: { value: 'Kadın' } });
    fireEvent.change(screen.getByLabelText('Yaş'), { target: { value: '27' } });
    fireEvent.change(screen.getByLabelText('Eğitim Düzeyi'), { target: { value: 'Lisans' } });
    fireEvent.change(screen.getByLabelText('Telefon'), { target: { value: '0555 222 33 44' } });
    fireEvent.change(screen.getByLabelText('E-posta'), { target: { value: 'yeni@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }));

    await waitFor(() => expect(addVolunteer).toHaveBeenCalledTimes(1));
    const payload = addVolunteer.mock.calls[0][0];
    expect(payload).toMatchObject({
      name: 'Yeni Gönüllü',
      gender: 'Kadın',
      age: 27,
      education: 'Lisans',
      phone: '0555 222 33 44',
      email: 'yeni@example.com',
    });
    expect(payload).not.toHaveProperty('city');
    expect(onCreated).toHaveBeenCalled();
  });

  it('ADMIN düzenlemesinde şehir alanını da gönderir', async () => {
    updateVolunteer.mockResolvedValue({ id: 6, name: 'Veli' });

    render(
      <EditVolunteerDialog
        volunteer={{ id: 6, name: 'Veli', city: 'Ankara', gender: 'Erkek', age: 31, education: 'Lise', active: 1 }}
        cities={['Ankara', 'İzmir']}
        onClose={() => {}}
        onSaved={() => {}}
      />,
    );

    fireEvent.change(screen.getByLabelText('Bölge / Şehir'), { target: { value: 'İzmir' } });
    fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }));

    await waitFor(() => expect(updateVolunteer).toHaveBeenCalledTimes(1));
    expect(updateVolunteer.mock.calls[0][1]).toMatchObject({ city: 'İzmir' });
  });
});


describe('gönüllü profil alanları ve düzenleme diyaloğu', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('IL düzenlemesinde doğum tarihi ve bölümü profil endpointiyle günceller, ili değiştirmez', async () => {
    updateVolunteer.mockResolvedValue({ id: 5, name: 'Ali Veli' });
    updateVolunteerProfile.mockResolvedValue({ id: 5, birthDate: '2000-05-04T00:00:00.000Z', department: 'Sosyoloji' });

    render(
      <EditVolunteerDialog
        volunteer={{
          id: 5,
          name: 'Ali Veli',
          city: 'Ankara',
          gender: 'Erkek',
          age: 30,
          education: 'Lisans',
          phone: '0555 111 22 33',
          email: 'ali@example.com',
          active: 1,
          birthDate: '2000-05-04',
          department: 'Eski Bölüm',
        }}
        provinceName="Ankara"
        isProvinceManager
        onClose={() => {}}
        onSaved={() => {}}
      />,
    );

    expect(screen.getByLabelText('İl')).toHaveValue('Ankara');
    expect(screen.getByLabelText('İl')).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Doğum Tarihi'), { target: { value: '2000-05-04' } });
    fireEvent.change(screen.getByLabelText('Bölüm'), { target: { value: 'Sosyoloji' } });
    fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }));

    await waitFor(() => expect(updateVolunteer).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(updateVolunteerProfile).toHaveBeenCalledWith(5, {
      birthDate: '2000-05-04',
      department: 'Sosyoloji',
    }));
    expect(updateVolunteer.mock.calls[0][1]).not.toHaveProperty('city');
  });

  it('profil düzenleme diyaloğu IL için ili kilitler ve STK alanlarını göndermez', async () => {
    updateVolunteerProfile.mockResolvedValue({ id: 5, name: 'Ali Veli' });
    const onSaved = vi.fn();

    render(
      <EditVolunteerProfileDialog
        volunteerId={5}
        profile={{
          id: 5,
          name: 'Ali Veli',
          volunteerCode: '#00005',
          city: 'Ankara',
          provinceName: 'Ankara',
          birthDate: '2000-05-04T00:00:00.000Z',
          department: 'Eski Bölüm',
          contact: { phone: '0555 111 22 33', email: 'ali@example.com', address: 'Ankara' },
          interests: ['Eğitim'],
          coverLetter: 'Merhaba',
          isStkMember: true,
          stkTitle: 'Teşkilat Başkanı',
        }}
        isProvinceManager
        onClose={() => {}}
        onSaved={onSaved}
      />,
    );

    expect(screen.getByLabelText('İl (kilitli)')).toBeDisabled();
    expect(screen.getByLabelText('İl (kilitli)')).toHaveValue('Ankara');
    fireEvent.change(screen.getByLabelText('Telefon'), { target: { value: '0555 999 88 77' } });
    fireEvent.change(screen.getByLabelText('Bölüm'), { target: { value: 'Saha' } });
    fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }));

    await waitFor(() => expect(updateVolunteerProfile).toHaveBeenCalledTimes(1));
    const [id, payload] = updateVolunteerProfile.mock.calls[0];
    expect(id).toBe(5);
    expect(payload).toMatchObject({
      birthDate: '2000-05-04',
      department: 'Saha',
      phone: '0555 999 88 77',
      email: 'ali@example.com',
      address: 'Ankara',
      interests: ['Eğitim'],
      coverLetter: 'Merhaba',
    });
    expect(payload).not.toHaveProperty('isStkMember');
    expect(payload).not.toHaveProperty('stkTitle');
    expect(payload).not.toHaveProperty('provinceId');
    expect(payload).not.toHaveProperty('city');
    expect(onSaved).toHaveBeenCalled();
  });
});
