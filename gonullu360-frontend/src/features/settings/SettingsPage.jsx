import { useEffect, useState } from 'react';
import Sidebar, { normalizedPanelRole } from '../../components/Sidebar';
import Navbar from '../../components/Navbar';
import { useAuth } from '../auth/AuthProvider';
import SettingsIcon from './SettingsIcon';
import { getSettingsPanels } from './settingsPanels';
import { getAccountProfile } from './profileApi';
import { changeAccountPassword } from '../../services/api';
import './SettingsPage.css';

const profileEditUrl = '#settings/profile-edit';

export function SettingsShell({ title = 'Ayarlar', children }) {
  return (
    <div className="settings-layout">
      <Sidebar />
      <div className="settings-content">
        <header className="settings-header">
          <h1>{title}</h1>
          <Navbar />
        </header>
        <main className="settings-main">
          {children}
        </main>
      </div>
    </div>
  );
}

function ProfileCard() {
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setError('');
    getAccountProfile()
      .then(data => { if (active) setProfile(data); })
      .catch(() => { if (active) setError('Profil bilgileri yüklenemedi.'); });
    return () => { active = false; };
  }, [attempt]);

  return (
    <aside className="settings-profile" aria-label="Profil bilgileri">
      <a className="settings-profile-edit" href={profileEditUrl} aria-label="Profili düzenle">
        <SettingsIcon name="edit" size={25} />
      </a>
      {error ? (
        <div>
          <p role="alert">{error}</p>
          <button onClick={() => setAttempt(value => value + 1)}>Tekrar dene</button>
        </div>
      ) : !profile ? (
        <p role="status">Profil yükleniyor…</p>
      ) : (
        <>
          <div className="settings-profile-identity">
            <div className="settings-avatar" aria-hidden="true">
              {profile.photo
                ? <img src={profile.photo} alt="" />
                : (profile.name || '?').split(' ').map(part => part[0]).slice(0, 2).join('')}
            </div>
            <div>
              <h2>{profile.organization?.name || profile.name}</h2>
              <p>{profile.jobTitle || 'Hesap Bilgileri'}</p>
            </div>
          </div>
          <h3>Hakkında</h3>
          <ul className="settings-contact">
            <li><SettingsIcon name="shield" /><span>{profile.name}</span></li>
            <li><SettingsIcon name="phone" /><span>Telefon: <strong>{profile.phone || '—'}</strong></span></li>
            <li><SettingsIcon name="mail" /><span>Email: <strong>{profile.email}</strong></span></li>
            <li><SettingsIcon name="laptop" /><span>Website: <strong>{profile.website || '—'}</strong></span></li>
          </ul>
          {profile.about && <p className="settings-profile-about">{profile.about}</p>}
          <div className="settings-address">
            <h3>Adres</h3>
            <div><SettingsIcon name="pin" /><span>Adres: <strong>{profile.address || '—'}</strong></span></div>
          </div>
        </>
      )}
    </aside>
  );
}

const passwordRule = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^a-zA-Z\d]).{10,}$/;

function errorMessage(error, fallback) {
  const value = error?.response?.data?.error;
  if (typeof value === 'string') return value;
  if (value?.message) return value.message;
  return fallback;
}

function PasswordChangeCard() {
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const change = (event) => {
    const { name, value } = event.target;
    setForm(current => ({ ...current, [name]: value }));
    setMessage('');
  };

  async function submit(event) {
    event.preventDefault();
    setError(''); setMessage('');
    if (!form.currentPassword) return setError('Mevcut parolanızı girin.');
    if (!passwordRule.test(form.newPassword)) return setError('Yeni parola en az 10 karakter olmalı; büyük harf, küçük harf, rakam ve özel karakter içermelidir.');
    if (form.newPassword !== form.confirmPassword) return setError('Yeni parolalar eşleşmiyor.');
    setSaving(true);
    try {
      const result = await changeAccountPassword({ currentPassword: form.currentPassword, newPassword: form.newPassword });
      setForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setMessage(result?.message || 'Parolanız güncellendi.');
    } catch (requestError) {
      setError(errorMessage(requestError, 'Parola güncellenemedi. Lütfen tekrar deneyin.'));
    } finally { setSaving(false); }
  }

  return (
    <section className="settings-general settings-password" aria-labelledby="password-settings-title">
      <h2 id="password-settings-title">Parola Değiştir</h2>
      <form className="settings-password-form" onSubmit={submit}>
        <label htmlFor="current-password">Mevcut parola</label>
        <input id="current-password" name="currentPassword" type="password" value={form.currentPassword} onChange={change} autoComplete="current-password" required />
        <label htmlFor="new-password">Yeni parola</label>
        <input id="new-password" name="newPassword" type="password" value={form.newPassword} onChange={change} autoComplete="new-password" required />
        <p className="settings-password-hint">En az 10 karakter; büyük harf, küçük harf, rakam ve özel karakter içermelidir.</p>
        <label htmlFor="confirm-password">Yeni parola (tekrar)</label>
        <input id="confirm-password" name="confirmPassword" type="password" value={form.confirmPassword} onChange={change} autoComplete="new-password" required />
        <button type="submit" className="settings-password-submit" disabled={saving}>{saving ? 'Güncelleniyor…' : 'Parolayı güncelle'}</button>
      </form>
      {error && <p className="settings-feedback error" role="alert">{error}</p>}
      {message && <p className="settings-feedback success" role="status">{message}</p>}
    </section>
  );
}

export default function SettingsPage() {
  const { user } = useAuth();
  const isProvinceManager = normalizedPanelRole(user?.role) === 'IL_SORUMLUSU';
  return (
    <SettingsShell>
      <div className="settings-grid">
        <div className="settings-left">
          <section className="settings-general" aria-labelledby="general-settings-title">
            <h2 id="general-settings-title">Genel Ayarlar</h2>
            <div className="settings-row">
              <SettingsIcon name="profile" /><span>Profil</span>
              <a className="settings-edit-link" href={profileEditUrl}>Düzenle</a>
            </div>
            <div className="settings-row">
              <SettingsIcon name="globe" />
              <label htmlFor="settings-language">Dil</label>
              <select id="settings-language" value="tr" onChange={() => {}}>
                <option value="tr">Türkçe</option>
                <option value="en">English</option>
              </select>
            </div>
            <a className="settings-row" href="#security"><SettingsIcon name="shield" /><span>Güvenlik ve Yedekleme</span></a>
            <a className="settings-row" href="#settings/notifications"><SettingsIcon name="bell" /><span>Bildirim Ayarları</span></a>
            {!isProvinceManager && <button className="settings-row" type="button"><SettingsIcon name="integration" /><span>API ve Entegrasyon Ayarları</span></button>}
          </section>
          {isProvinceManager && <PasswordChangeCard />}
          {getSettingsPanels(user).map(({ id, Component }) => <Component key={id} />)}
        </div>
        <ProfileCard />
      </div>
    </SettingsShell>
  );
}
