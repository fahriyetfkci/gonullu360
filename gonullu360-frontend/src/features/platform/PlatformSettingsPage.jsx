import React, { useEffect, useState } from 'react';
import { getAccountProfile, updateAccountProfile } from '../../services/api';
import ProfileEditPage from '../settings/ProfileEditPage';
import SettingsIcon from '../settings/SettingsIcon';
import { ProfileCard, SettingsShell } from '../settings/SettingsPage';
import { SettingsShellContext } from '../settings/settingsShellContext';
import { changePassword, errorMessage, getNotificationPreferences, saveNotificationPreferences } from './platformApi';
import '../settings/SettingsPage.css';
import '../settings/NotificationSettingsPage.css';
import '../../pages/SecurityPage.css';

// Süper admin Ayarları: STK panelindeki Ayarlar sayfalarının aynısı, süper admin menüsüyle.
// Profil düzenleme sayfası doğrudan STK panelinden kullanılır.
const PlatformSettingsShell = ({ title, children }) => <><h1 className="settings-title">{title}</h1>{children}</>;

const SECTIONS = {
  '#settings/profile-edit': ProfileEditPage,
  '#settings/security': SecuritySettings,
  '#settings/notifications': NotificationSettings,
};

export default function PlatformSettingsPage() {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const onHash = () => setHash(window.location.hash);
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  const Section = SECTIONS[hash] || SettingsHome;
  return <SettingsShellContext.Provider value={PlatformSettingsShell}><Section /></SettingsShellContext.Provider>;
}

function SettingsHome() {
  return (
    <SettingsShell>
      <div className="settings-grid">
        <div className="settings-left">
          <section className="settings-general" aria-labelledby="general-settings-title">
            <h2 id="general-settings-title">Genel Ayarlar</h2>
            <div className="settings-row">
              <SettingsIcon name="profile" /><span>Profil</span>
              <a className="settings-edit-link" href="#settings/profile-edit">Düzenle</a>
            </div>
            <a className="settings-row" href="#settings/security"><SettingsIcon name="shield" /><span>Güvenlik</span></a>
            <a className="settings-row" href="#settings/notifications"><SettingsIcon name="bell" /><span>Bildirim Ayarları</span></a>
          </section>
        </div>
        <ProfileCard />
      </div>
    </SettingsShell>
  );
}

// Parola kuralları backend'deki isStrongPassword ile aynıdır.
const PASSWORD_RULES = [
  ['En az 10 karakter', value => value.length >= 10],
  ['Küçük harf (a-z)', value => /[a-z]/.test(value)],
  ['Büyük harf (A-Z)', value => /[A-Z]/.test(value)],
  ['Rakam', value => /\d/.test(value)],
  ['Özel karakter', value => /[^a-zA-Z\d]/.test(value)],
];

function SecuritySettings() {
  const empty = { currentPassword: '', newPassword: '', confirm: '' };
  const [form, setForm] = useState(empty);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const set = key => event => setForm({ ...form, [key]: event.target.value });
  const rulesOk = PASSWORD_RULES.every(([, test]) => test(form.newPassword));

  const submit = async event => {
    event.preventDefault();
    setError(''); setNotice('');
    if (!form.currentPassword) { setError('Mevcut parolanızı girin.'); return; }
    if (!rulesOk) { setError('Yeni parola tüm kuralları karşılamalıdır.'); return; }
    if (form.newPassword !== form.confirm) { setError('Yeni parolalar eşleşmiyor.'); return; }
    setBusy(true);
    try {
      await changePassword({ currentPassword: form.currentPassword, newPassword: form.newPassword });
      setForm(empty);
      setNotice('Parolanız değiştirildi. Diğer cihazlardaki oturumlar kapatıldı.');
    } catch (err) { setError(errorMessage(err, 'Parola değiştirilemedi.')); } finally { setBusy(false); }
  };

  return (
    <SettingsShell title="Güvenlik">
      <form className="security-card pf-security" onSubmit={submit}>
        <h2>Parola değiştir</h2>
        <p>Parolanız değiştiğinde diğer cihazlardaki oturumlarınız kapatılır.</p>
        <div className="security-form">
          <label htmlFor="pf-current-password">Mevcut parola</label>
          <input id="pf-current-password" type="password" autoComplete="current-password" value={form.currentPassword} onChange={set('currentPassword')} />
          <label htmlFor="pf-new-password">Yeni parola</label>
          <input id="pf-new-password" type="password" autoComplete="new-password" value={form.newPassword} onChange={set('newPassword')} />
          <label htmlFor="pf-confirm-password">Yeni parola (tekrar)</label>
          <input id="pf-confirm-password" type="password" autoComplete="new-password" value={form.confirm} onChange={set('confirm')} />
          <ul className="pf-password-rules">
            {PASSWORD_RULES.map(([label, test]) => <li key={label} className={test(form.newPassword) ? 'ok' : ''}>{label}</li>)}
          </ul>
          <button type="submit" className="security-primary" disabled={busy}>{busy ? 'Kaydediliyor…' : 'Parolayı değiştir'}</button>
        </div>
        {notice && <div className="security-message success" role="status">{notice}</div>}
        {error && <div className="security-message error" role="alert">{error}</div>}
      </form>
    </SettingsShell>
  );
}

const CHANNELS = [
  ['emailNotifications', 'Bildirimleri e-posta ile alın.'],
  ['systemNotifications', 'Bildirimleri panel içinde alın.'],
];
const PREFERENCE_GROUPS = [
  { title: 'Platform Bildirimleri', items: [
    ['supportTicketOpened', 'Bir STK yeni destek talebi açtığında haberdar olun.'],
    ['subscriptionEnding', 'Bir STK’nın aboneliği veya deneme süresi bitmek üzereyken bilgi alın.'],
  ] },
  { title: 'Etkinlik Türleri', items: [
    ['eventCreated', 'Sistemde yeni bir etkinlik oluşturulduğunda haberdar olun.'],
    ['eventReminder', 'Etkinlik başlamadan önce zamanında bir hatırlatma alın.'],
    ['taskAssigned', 'Size veya ekibinize yeni bir görev atandığında bildirim alın.'],
  ] },
  { title: 'Rapor ve Veri Bildirimleri', items: [
    ['reportReady', 'Haftalık veya aylık raporlar tamamlandığında size bilgi verilsin.'],
    ['dataRequestReviewed', 'Veri giriş taleplerinin onaylandığını veya reddedildiğini öğrenin.'],
  ] },
  { title: 'Sistem Bildirimleri', items: [
    ['systemUpdated', 'Platformdaki sistem güncellemeleri hakkında bilgi alın.'],
    ['accountLogin', 'Hesabınıza giriş yapıldığında bildirilir.'],
  ] },
];

function PreferenceGroup({ title, items, values, onToggle }) {
  return (
    <fieldset className="notification-settings-group">
      <legend>{title}</legend>
      <div className="notification-settings-options">
        {items.map(([key, label]) => (
          <label key={key} className="notification-settings-option">
            <span>{label}</span>
            <input type="checkbox" role="switch" checked={Boolean(values[key])} onChange={event => onToggle(key, event.target.checked)} />
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function NotificationSettings() {
  const [prefs, setPrefs] = useState(null);
  const [channels, setChannels] = useState(null);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    Promise.all([getNotificationPreferences(), getAccountProfile()])
      .then(([preferences, profile]) => {
        setPrefs(preferences);
        setChannels({ emailNotifications: profile.emailNotifications !== false, systemNotifications: profile.systemNotifications !== false });
      })
      .catch(err => setError(errorMessage(err, 'Bildirim ayarları alınamadı.')));
  }, []);

  if (error && !prefs) return <SettingsShell><div className="g360-alert g360-alert--error">{error}</div></SettingsShell>;
  if (!prefs || !channels) return <SettingsShell><p role="status">Bildirim ayarları yükleniyor…</p></SettingsShell>;

  // Her anahtar anında kaydedilir; hata olursa eski değere dönülür.
  const toggle = async (key, value) => {
    const previous = prefs;
    setPrefs({ ...prefs, [key]: value }); setError(''); setSaved(false);
    try { setPrefs(await saveNotificationPreferences({ [key]: value })); setSaved(true); }
    catch (err) { setPrefs(previous); setError(errorMessage(err)); }
  };
  const toggleChannel = async (key, value) => {
    const previous = channels;
    setChannels({ ...channels, [key]: value }); setError(''); setSaved(false);
    try { await updateAccountProfile({ [key]: value }); setSaved(true); }
    catch (err) { setChannels(previous); setError(errorMessage(err)); }
  };

  return (
    <SettingsShell>
      <div className="notification-settings">
        <div className="notification-settings-heading"><h2>Bildirim Ayarları</h2></div>
        <section className="notification-settings-card" aria-labelledby="notification-types-title">
          <h3 id="notification-types-title">Bildirim Türleri</h3>
          <p className={`pf-settings-feedback ${error ? 'pf-error-text' : 'pf-muted'}`} role="status">{error || (saved ? 'Tercihleriniz kaydedildi.' : 'Değişiklikler anında kaydedilir.')}</p>
          <PreferenceGroup title="Bildirim Kanalları" items={CHANNELS} values={channels} onToggle={toggleChannel} />
          {PREFERENCE_GROUPS.map(group => <PreferenceGroup key={group.title} {...group} values={prefs} onToggle={toggle} />)}
        </section>
      </div>
    </SettingsShell>
  );
}
