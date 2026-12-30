import { useEffect, useState } from 'react';
import { SettingsShell } from './SettingsPage';
import { useAuth } from '../auth/AuthProvider';
import { normalizedPanelRole } from '../../components/Sidebar';
import { getAccountProfile, updateAccountProfile } from '../../services/api';
import './NotificationSettingsPage.css';

// ADMIN görünümünde mevcut yerel tercih yapısı korunur.
const defaultNotificationGroups = [
  {
    id: 'events', title: 'Etkinlik Türleri', items: [
      { id: 'eventCreated', label: 'Sistemde yeni bir etkinlik oluşturulduğunda haberdar olun.', enabled: true },
      { id: 'eventReminder', label: 'Etkinlik başlamadan önce zamanında bir hatırlatma alın.', enabled: false },
      { id: 'taskAssigned', label: 'Size veya ekibinize yeni bir görev atandığında bildirim alın.', enabled: false },
    ],
  },
  {
    id: 'reports', title: 'Rapor ve Veri Bildirimleri', items: [
      { id: 'reportReady', label: 'Haftalık veya aylık raporlar tamamlandığında size bilgi verilsin.', enabled: true },
      { id: 'dataRequestReviewed', label: 'Veri giriş taleplerinin onaylandığını veya reddedildiğini öğrenin.', enabled: false },
    ],
  },
  {
    id: 'system', title: 'Sistem Bildirimleri', items: [
      { id: 'systemUpdated', label: 'Platformdaki sistem güncellemeleri hakkında bilgi alın.', enabled: false },
      { id: 'accountLogin', label: 'Hesabınıza giriş yapıldığında bildirilir.', enabled: true },
    ],
  },
];

// IL_SORUMLUSU yalnızca backend'de karşılığı olan kişisel bildirim tercihlerini görür.
const provinceNotificationGroups = [
  {
    id: 'email', title: 'E-posta Bildirimleri', items: [
      { id: 'emailNotifications', label: 'Etkinlik, rapor ve hesap bildirimlerini e-posta ile alın.' },
    ],
  },
  {
    id: 'system', title: 'Sistem Bildirimleri', items: [
      { id: 'systemNotifications', label: 'Uygulama içi sistem bildirimlerini alın.' },
    ],
  },
];

function errorMessage(error, fallback) {
  const value = error?.response?.data?.error;
  if (typeof value === 'string') return value;
  if (value?.message) return value.message;
  return fallback;
}

export default function NotificationSettingsPage() {
  const { user } = useAuth();
  const isProvinceManager = normalizedPanelRole(user?.role) === 'IL_SORUMLUSU';
  const groups = isProvinceManager ? provinceNotificationGroups : defaultNotificationGroups;
  const [preferences, setPreferences] = useState(() => (isProvinceManager ? null : Object.fromEntries(
    defaultNotificationGroups.flatMap(group => group.items.map(item => [item.id, item.enabled]))
  )));
  const [savingKey, setSavingKey] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!isProvinceManager) return undefined;
    let active = true;
    getAccountProfile()
      .then(profile => {
        if (!active) return;
        setPreferences({
          emailNotifications: Boolean(profile.emailNotifications),
          systemNotifications: Boolean(profile.systemNotifications),
        });
      })
      .catch(requestError => {
        if (active) setError(errorMessage(requestError, 'Bildirim tercihleri yüklenemedi.'));
      });
    return () => { active = false; };
  }, [isProvinceManager]);

  async function toggle(key, enabled) {
    if (!isProvinceManager) {
      setPreferences(current => ({ ...current, [key]: enabled }));
      return;
    }
    setSavingKey(key); setError(''); setMessage('');
    const previous = preferences;
    setPreferences(current => ({ ...current, [key]: enabled }));
    try {
      const saved = await updateAccountProfile({ [key]: enabled });
      setPreferences({
        emailNotifications: Boolean(saved.emailNotifications),
        systemNotifications: Boolean(saved.systemNotifications),
      });
      setMessage('Bildirim tercihleri kaydedildi.');
    } catch (requestError) {
      setPreferences(previous);
      setError(errorMessage(requestError, 'Bildirim tercihi kaydedilemedi.'));
    } finally { setSavingKey(''); }
  }

  const showLoading = isProvinceManager && !preferences && !error;

  return <SettingsShell>
    <div className="notification-settings">
      <div className="notification-settings-heading"><h2>Bildirim Ayarları</h2></div>
      {showLoading ? <section className="notification-settings-card"><p role="status">Bildirim tercihleri yükleniyor…</p></section> : <section className="notification-settings-card" aria-labelledby="notification-types-title">
        <h3 id="notification-types-title">Bildirim Türleri</h3>
        {groups.map(group => <fieldset className="notification-settings-group" key={group.id}>
          <legend>{group.title}</legend>
          <div className="notification-settings-options">
            {group.items.map(item => <label className="notification-settings-option" key={item.id}>
              <span>{item.label}</span>
              <input
                type="checkbox"
                role="switch"
                checked={Boolean(preferences?.[item.id])}
                disabled={isProvinceManager && (!preferences || savingKey === item.id)}
                onChange={event => toggle(item.id, event.target.checked)}
              />
            </label>)}
          </div>
        </fieldset>)}
      </section>}
      {message && <p className="notification-settings-message success" role="status">{message}</p>}
      {error && <p className="notification-settings-message error" role="alert">{error}</p>}
    </div>
  </SettingsShell>;
}
