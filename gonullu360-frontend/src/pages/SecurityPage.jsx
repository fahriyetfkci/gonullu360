import React, { useEffect, useState } from 'react';
import Navbar from '../components/Navbar';
import Sidebar from '../components/Sidebar';
import MenuIcon from '../components/MenuIcon';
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
import './SecurityPage.css';

const ACTION_INFO = {
  REGISTER: ['Hesap oluşturuldu', 'session'],
  LOGIN_SUCCESS: ['Oturum açıldı', 'session'],
  LOGIN_FAILED_UNKNOWN_USER: ['Başarısız giriş denemesi', 'risk'],
  LOGIN_FAILED_PASSWORD: ['Başarısız giriş denemesi', 'risk'],
  LOGIN_FAILED_MFA: ['Başarısız MFA denemesi', 'risk'],
  ACCOUNT_LOCKED: ['Hesap kilitlendi', 'risk'],
  LOGOUT: ['Oturum kapatıldı', 'session'],
  LOGOUT_ALL: ['Tüm cihazlardan çıkıldı', 'session'],
  TOKEN_REFRESHED: ['Oturum yenilendi', 'session'],
  PASSWORD_RESET_REQUESTED: ['Şifre sıfırlama istendi', 'session'],
  PASSWORD_RESET_REQUEST_UNKNOWN_USER: ['Bilinmeyen hesap için şifre sıfırlama istendi', 'risk'],
  PASSWORD_RESET_COMPLETED: ['Şifre sıfırlandı', 'session'],
  PASSWORD_CHANGED: ['Şifre değiştirildi', 'session'],
  PASSWORD_CHANGE_FAILED: ['Başarısız şifre değiştirme denemesi', 'risk'],
  EMAIL_VERIFY_SUCCESS: ['E-posta doğrulandı', 'session'],
  EMAIL_VERIFY_RESEND: ['Doğrulama e-postası istendi', 'session'],
  MFA_SETUP_STARTED: ['İki aşamalı doğrulama kurulumu başlatıldı', 'session'],
  MFA_ENABLED: ['İki aşamalı doğrulama etkinleştirildi', 'session'],
  MFA_DISABLED: ['İki aşamalı doğrulama kapatıldı', 'session'],
  GROUP_CREATE: ['Gönüllü grubu oluşturuldu', 'data'],
  GROUP_DELETE: ['Gönüllü grubu silindi', 'data'],
  GROUP_MEMBERS_ADD: ['Gruba gönüllü eklendi', 'data'],
  GROUP_MEMBER_REMOVE: ['Gruptan gönüllü çıkarıldı', 'data'],
};

const info = (action = '') => {
  const [label, type] = ACTION_INFO[action] || (
    /^DELETE /.test(action) ? ['Kayıt silindi', 'data']
      : /^POST /.test(action) ? ['Yeni kayıt eklendi', 'data']
        : /^PUT |^PATCH /.test(action) ? ['Kayıt güncellendi', 'data']
          : [action || 'Hesap hareketi', 'data']
  );
  const icon = action.startsWith('LOGOUT') ? 'logout'
    : action.startsWith('LOGIN') || action.startsWith('REGISTER') || action.startsWith('PASSWORD') || action.startsWith('MFA') || action.startsWith('EMAIL') ? 'key'
      : type === 'risk' ? 'shield'
        : action.includes('GROUP') ? 'layers'
          : /^DELETE /.test(action) ? 'trash'
            : /^POST /.test(action) ? 'plus'
              : /^PUT |^PATCH /.test(action) ? 'edit'
                : 'file';
  return [label, type, icon];
};

const describe = (metadata) => {
  if (!metadata || typeof metadata !== 'object') return '';
  return [
    metadata.name,
    metadata.status,
    metadata.count !== undefined ? `${metadata.count} kayıt` : '',
    metadata.volunteerId ? `Gönüllü #${metadata.volunteerId}` : '',
    metadata.email,
  ].filter(Boolean).join(' · ');
};

const address = (ip) => (['::1', '127.0.0.1', '::ffff:127.0.0.1'].includes(ip) ? 'Bu bilgisayar' : ip || '—');
const dayKey = (value) => new Date(value).toDateString();
const dayLabel = (value) => {
  const date = new Date(value);
  return dayKey(value) === new Date().toDateString()
    ? 'Bugün'
    : date.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' });
};
const formatDateTime = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? String(value)
    : date.toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};
const formatDate = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString('tr-TR');
};

function device(agent = '') {
  const text = agent || '';
  const browser = /Edg\//.test(text) ? 'Edge' : /OPR\//.test(text) ? 'Opera' : /Firefox\//.test(text) ? 'Firefox' : /Chrome\//.test(text) ? 'Chrome' : /Safari\//.test(text) ? 'Safari' : 'Bilinmeyen tarayıcı';
  const system = /iPhone|iPad/.test(text) ? 'iOS' : /Android/.test(text) ? 'Android' : /Windows/.test(text) ? 'Windows' : /Mac OS/.test(text) ? 'macOS' : /Linux/.test(text) ? 'Linux' : '';
  return { label: system ? `${browser}, ${system}` : browser, mobile: /Mobi|Android|iPhone/.test(text) };
}

function errorMessage(error, fallback) {
  const value = error?.response?.data?.error;
  if (typeof value === 'string') return value;
  if (value?.message) return value.message;
  return fallback;
}

const EVENT_STATUSES = { SCHEDULED: 'Planlandı', COMPLETED: 'Tamamlandı', CANCELLED: 'İptal edildi', ARCHIVED: 'Arşivlendi' };

async function allPages(path, params, key) {
  const rows = [];
  for (let page = 1; page <= 100; page += 1) {
    const data = await path({ ...params, page, limit: 100 });
    const items = data?.[key] || [];
    rows.push(...items);
    const totalPages = Number(data?.pagination?.totalPages || Math.ceil((data?.pagination?.total || 0) / 100) || 1);
    if (!items.length || page >= totalPages) break;
  }
  return rows;
}

const EXPORTS = [
  {
    id: 'gonulluler',
    label: 'Gönüllüler',
    note: 'İlinizdeki gönüllülerin iletişim, eğitim ve katılım bilgileri',
    icon: 'users',
    rows: async () => {
      const items = await allPages(params => getVolunteers(params), {}, 'volunteers');
      return [
        ['No', 'Ad Soyad', 'Gönüllü No', 'İl', 'Cinsiyet', 'Yaş', 'Eğitim', 'Telefon', 'E-posta', 'Etkinlik sayısı', 'Durum'],
        ...items.map(item => [item.id, item.name, item.volunteerCode || '', item.provinceName || item.city, item.gender, item.age, item.education, item.phone || '', item.email || '', item.eventCount || 0, Number(item.active) === 1 || item.active ? 'Aktif' : 'Pasif']),
      ];
    },
  },
  {
    id: 'basvurular',
    label: 'Başvurular',
    note: 'İlinize yapılan başvuruların durum ve iletişim bilgileri',
    icon: 'file',
    rows: async () => {
      const items = await allPages((params) => getApplications(params.page, params.limit, '', 'tümü', ''), {}, 'applications');
      return [
        ['No', 'Ad Soyad', 'İl', 'Cinsiyet', 'Yaş', 'Eğitim', 'Telefon', 'E-posta', 'Durum', 'Başvuru tarihi'],
        ...items.map(item => [item.id, item.name, item.city || item.provinceName || '', item.gender, item.age, item.education, item.phone || '', item.email || '', item.status, formatDateTime(item.applicationDate || item.created_at)]),
      ];
    },
  },
  {
    id: 'etkinlikler',
    label: 'Etkinlikler',
    note: 'İlinizdeki etkinliklerin tarih, yer ve katılımcı bilgileri',
    icon: 'calendar',
    rows: async () => {
      const items = await allPages((params) => getManagedEvents(params).then(result => ({
        items: result?.items || [],
        pagination: { total: result?.pagination?.total || 0, totalPages: Math.ceil((result?.pagination?.total || 0) / 100) },
      })), {}, 'items');
      return [
        ['Etkinlik', 'Başlangıç', 'Bitiş', 'Yer', 'Kontenjan', 'Katılımcı', 'Durum'],
        ...items.map(item => [item.name, formatDateTime(item.startsAt || item.date), formatDateTime(item.endsAt || item.date), item.address || 'Online', item.capacity ?? '', item.participantCount ?? '', EVENT_STATUSES[item.status] || item.status || '—']),
      ];
    },
  },
];

export default function SecurityPage() {
  const [user, setUser] = useState(null);
  const [setup, setSetup] = useState(null);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [backupCodes, setBackupCodes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const [activity, setActivity] = useState(null);
  const [activityLoading, setActivityLoading] = useState(true);
  const [activityError, setActivityError] = useState('');
  const [activityReloadKey, setActivityReloadKey] = useState(0);
  const [filter, setFilter] = useState('all');
  const [shown, setShown] = useState(12);
  const [notice, setNotice] = useState(null);

  const refreshUser = async () => {
    const result = await getUser();
    setUser(result.user);
    localStorage.setItem('authUser', JSON.stringify(result.user));
  };

  useEffect(() => {
    let active = true;
    refreshUser()
      .catch(() => { if (active) setError('Güvenlik bilgileri alınamadı.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    setActivityLoading(true);
    setActivityError('');
    getAccountActivity()
      .then(result => { if (active) setActivity(result); })
      .catch(requestError => {
        if (!active) return;
        setActivity(null);
        setActivityError(errorMessage(requestError, 'Hesap hareketleri yüklenemedi.'));
      })
      .finally(() => { if (active) setActivityLoading(false); });
    return () => { active = false; };
  }, [activityReloadKey]);

  const runMfa = async (action, fallback = 'İşlem yapılamadı.') => {
    setBusy('mfa');
    setError('');
    setMessage('');
    try {
      await action();
    } catch (requestError) {
      setError(errorMessage(requestError, fallback));
    } finally {
      setBusy('');
    }
  };

  const beginSetup = () => {
    if (busy || setup) return undefined;
    return runMfa(async () => {
      setSetup(await setupMfa());
      setBackupCodes([]);
      setMessage('Doğrulayıcı uygulamanıza aşağıdaki anahtarı ekleyin.');
    }, 'MFA kurulumu başlatılamadı. Bağlantınızı kontrol edip tekrar deneyin.');
  };

  const confirmSetup = event => {
    event.preventDefault();
    runMfa(async () => {
      const result = await enableMfa(code);
      setBackupCodes(result.backupCodes || []);
      setSetup(null);
      setCode('');
      await refreshUser();
      setMessage('İki aşamalı doğrulama etkinleştirildi. Yedek kodları güvenli bir yerde saklayın.');
    }, 'MFA etkinleştirilemedi. Kodu kontrol edip tekrar deneyin.');
  };

  const turnOff = event => {
    event.preventDefault();
    runMfa(async () => {
      await disableMfa(password);
      setPassword('');
      setBackupCodes([]);
      await refreshUser();
      setMessage('İki aşamalı doğrulama kapatıldı.');
    }, 'MFA kapatılamadı. Şifrenizi kontrol edip tekrar deneyin.');
  };

  const copyCodes = async () => {
    try {
      await navigator.clipboard.writeText(backupCodes.join('\n'));
      setMessage('Yedek kodlar panoya kopyalandı.');
    } catch {
      setError('Yedek kodlar panoya kopyalanamadı.');
    }
  };

  const runAction = async (id, request, success) => {
    setBusy(id);
    setNotice(null);
    try {
      await request();
      if (success) setNotice({ tone: 'success', text: success });
    } catch (requestError) {
      setNotice({ tone: 'error', text: errorMessage(requestError, 'İşlem tamamlanamadı.') });
    } finally {
      setBusy('');
    }
  };

  const logs = activity?.logs || [];
  const sessions = activity?.sessions || [];
  const count = type => logs.filter(log => info(log.action)[1] === type).length;
  const filtered = logs.filter(log => filter === 'all' || info(log.action)[1] === filter);
  const groups = [];
  for (const log of filtered.slice(0, shown)) {
    const last = groups[groups.length - 1];
    if (last && dayKey(last.date) === dayKey(log.createdAt)) last.items.push(log);
    else groups.push({ date: log.createdAt, items: [log] });
  }
  const days = Array.from({ length: 14 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - 13 + index);
    return { date, count: logs.filter(log => dayKey(log.createdAt) === date.toDateString()).length };
  });
  const maxDay = Math.max(1, ...days.map(day => day.count));
  const accountEmail = user?.email || activity?.email || '';
  const normalizedRole = String(user?.role || activity?.role || '').trim().toUpperCase();
  // CSV dışa aktarma yetki tablosunda yalnızca ADMIN için açıktır; IL_SORUMLUSU bölümü görmez.
  const canExportCsv = normalizedRole !== '' && !['IL_SORUMLUSU', 'İL SORUMLUSU'].includes(normalizedRole);

  const logoutAllDevices = () => {
    if (!window.confirm('Bu cihaz dahil tüm cihazlardan çıkış yapılsın mı? Yeniden giriş yapmanız gerekir.')) return;
    runAction('logout', async () => {
      await logoutAll();
    });
  };

  return (
    <div className="security-page">
      <Sidebar />
      <div className="security-content">
        <Navbar user={user} />
        <main className="security-main">
          <header className="security-head">
            <div>
              <h1>Güvenlik ve Yedekleme</h1>
              <p className="security-lead">Hesabınıza kimin, ne zaman eriştiğini izleyin, oturumlarınızı yönetin ve kayıtlarınızın kopyasını alın.</p>
            </div>
          </header>

          {notice && (
            <div className={`security-message ${notice.tone === 'error' ? 'error' : 'success'}`} role={notice.tone === 'error' ? 'alert' : 'status'}>
              {notice.text}
            </div>
          )}

          {activityLoading && !activity && <div className="security-card">Güvenlik hareketleri yükleniyor…</div>}
          {activityError && (
            <div className="security-message error" role="alert">
              {activityError}{' '}
              <button type="button" className="security-link-button" onClick={() => setActivityReloadKey(value => value + 1)}>Tekrar Dene</button>
            </div>
          )}

          {activity && (
            <>
              <dl className="security-stats">
                <div className="security-stat">
                  <dt>Son giriş</dt>
                  <dd>{formatDate(activity.lastLoginAt)}</dd>
                  {activity.lastLoginAt && <small>Saat {new Date(activity.lastLoginAt).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}</small>}
                </div>
                <div className="security-stat">
                  <dt>Açık oturum</dt>
                  <dd>{sessions.length}</dd>
                  <small>Çıkış yapılmamış cihaz</small>
                </div>
                <div className={`security-stat ${count('risk') ? 'is-warning' : ''}`}>
                  <dt>Riskli hareket</dt>
                  <dd>{count('risk')}</dd>
                  <small>Son {logs.length} kayıtta</small>
                </div>
                <div className={`security-stat ${activity.isVerified ? '' : 'is-warning'}`}>
                  <dt>E-posta</dt>
                  <dd>{activity.isVerified ? 'Doğrulandı' : 'Doğrulanmadı'}</dd>
                  <small>{accountEmail}</small>
                </div>
              </dl>

              <div className="security-grid security-grid--two">
                <div className="security-column">
                  <section className="security-card security-activity-card">
                    <div className="security-card-heading security-activity-heading">
                      <div>
                        <h2>Hesap hareketleri</h2>
                        <p>Son {logs.length} kayıt</p>
                      </div>
                      <div className="security-segment" role="group" aria-label="Hareket türü">
                        {[
                          { id: 'all', label: 'Tümü' },
                          { id: 'session', label: 'Oturum', count: count('session') },
                          { id: 'data', label: 'Veri', count: count('data') },
                          { id: 'risk', label: 'Risk', count: count('risk') },
                        ].map(item => (
                          <button
                            key={item.id}
                            type="button"
                            aria-pressed={filter === item.id}
                            className={filter === item.id ? 'active' : ''}
                            onClick={() => { setFilter(item.id); setShown(12); }}
                          >
                            {item.label}
                            {item.count !== undefined && <span>{item.count}</span>}
                          </button>
                        ))}
                      </div>
                    </div>

                    <figure className="security-days">
                      <div aria-label="Son 14 gündeki hareket sayısı">
                        {days.map(day => (
                          <span key={day.date.toDateString()} title={`${day.date.toLocaleDateString('tr-TR')}: ${day.count} hareket`}>
                            <i style={{ height: `${day.count ? Math.max(4, (day.count / maxDay) * 100) : 0}%` }} />
                            <small>{day.date.getDate()}</small>
                          </span>
                        ))}
                      </div>
                      <figcaption>Son 14 gündeki hareket sayısı</figcaption>
                    </figure>

                    {!filtered.length && <div className="security-empty">Bu türde kayıt yok.</div>}
                    {groups.map(group => (
                      <section className="security-day" key={group.date}>
                        <h3>{dayLabel(group.date)}</h3>
                        <ol>
                          {group.items.map(log => {
                            const [label, type, icon] = info(log.action);
                            const detail = describe(log.metadata);
                            return (
                              <li key={log.id} className={type === 'risk' ? 'is-risk' : ''}>
                                <time>{new Date(log.createdAt).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}</time>
                                <span className="security-action-icon" aria-hidden="true"><MenuIcon name={icon} size={17} /></span>
                                <span className="security-action-body">
                                  <strong>{label}</strong>
                                  {detail && <small>{detail}</small>}
                                </span>
                                <code>{address(log.ipAddress)}</code>
                              </li>
                            );
                          })}
                        </ol>
                      </section>
                    ))}
                    {filtered.length > shown && (
                      <button type="button" className="security-secondary" onClick={() => setShown(value => value + 20)}>Daha fazla göster</button>
                    )}
                  </section>

                  <section className="security-card">
                    <div className="security-card-heading">
                      <div>
                        <h2>İki Aşamalı Doğrulama</h2>
                        <p>Şifrenize ek olarak doğrulayıcı uygulamadaki tek kullanımlık kod istenir.</p>
                      </div>
                      <span className={`security-status ${user?.mfaEnabled ? 'enabled' : ''}`}>{user?.mfaEnabled ? 'Etkin' : 'Kapalı'}</span>
                    </div>
                    {(message || error) && (
                      <div className="security-mfa-feedback">
                        {message && <div className="security-message success" role="status">{message}</div>}
                        {error && <div className="security-message error" role="alert">{error}</div>}
                      </div>
                    )}
                    {!loading && !user?.mfaEnabled && !setup && (
                      <button
                        type="button"
                        className="security-primary"
                        onClick={beginSetup}
                        disabled={Boolean(busy)}
                        aria-busy={busy === 'mfa'}
                      >
                        {busy === 'mfa' ? 'Kurulum başlatılıyor…' : 'Kurulumu Başlat'}
                      </button>
                    )}
                    {setup && (
                      <form onSubmit={confirmSetup} className="security-form">
                        <div className="security-steps">
                          <strong>1. Doğrulayıcı uygulamanızı açın.</strong>
                          <span>Google Authenticator, Microsoft Authenticator veya uyumlu bir uygulama kullanabilirsiniz.</span>
                          <strong>2. Kurulum anahtarını ekleyin.</strong>
                          <code>{setup.secret}</code>
                          {setup.otpAuthUrl && (
                            <details className="security-otp-url">
                              <summary>Doğrulayıcı bağlantısını göster</summary>
                              <code>{setup.otpAuthUrl}</code>
                            </details>
                          )}
                          <strong>3. Uygulamada oluşan 6 haneli kodu girin.</strong>
                        </div>
                        <label htmlFor="mfa-code">Doğrulama kodu</label>
                        <input
                          id="mfa-code"
                          inputMode="numeric"
                          value={code}
                          onChange={event => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                          required
                        />
                        <div className="security-actions">
                          <button className="security-primary" disabled={Boolean(busy) || code.length !== 6}>{busy === 'mfa' ? 'Etkinleştiriliyor…' : 'Etkinleştir'}</button>
                          <button type="button" className="security-secondary" onClick={() => { setSetup(null); setCode(''); setMessage(''); setError(''); }}>İptal</button>
                        </div>
                      </form>
                    )}
                    {user?.mfaEnabled && (
                      <form onSubmit={turnOff} className="security-form">
                        <label htmlFor="mfa-password">MFA'yı kapatmak için mevcut şifreniz</label>
                        <input
                          id="mfa-password"
                          type="password"
                          value={password}
                          onChange={event => setPassword(event.target.value)}
                          autoComplete="current-password"
                          required
                        />
                        <button className="security-danger" disabled={Boolean(busy)}>İki Aşamalı Doğrulamayı Kapat</button>
                      </form>
                    )}
                  </section>

                  {backupCodes.length > 0 && (
                    <section className="security-card backup-card">
                      <h2>Yedek Kodlar</h2>
                      <p>Telefonunuza erişemediğinizde bu kodlardan birini kullanabilirsiniz. Her kod yalnızca bir kez çalışır.</p>
                      <div className="backup-codes">
                        {backupCodes.map(item => <code key={item}>{item}</code>)}
                      </div>
                      <button className="security-secondary" onClick={copyCodes}>Kodları Kopyala</button>
                    </section>
                  )}
                </div>

                <div className="security-column">
                  <section className="security-card">
                    <div className="security-card-heading">
                      <div>
                        <h2>Açık oturumlar</h2>
                        <p>Aktif oturumlarınız</p>
                      </div>
                    </div>
                    {!sessions.length ? (
                      <div className="security-empty">Açık oturum bulunmuyor.</div>
                    ) : (
                      <ul className="security-session-list">
                        {sessions.slice(0, 5).map(session => {
                          const { label, mobile } = device(session.userAgent);
                          return (
                            <li key={session.id}>
                              <span className="security-session-icon" aria-hidden="true"><MenuIcon name={mobile ? 'shield' : 'user'} size={20} /></span>
                              <div>
                                <strong>{label}</strong>
                                <small>{formatDateTime(session.createdAt)} · {address(session.ipAddress)}</small>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                    {sessions.length > 5 && <p className="security-hint">ve {sessions.length - 5} oturum daha</p>}
                    <div className="security-card-footer">
                      <button
                        type="button"
                        className="security-danger security-danger--inline"
                        disabled={Boolean(busy)}
                        onClick={logoutAllDevices}
                      >
                        Tüm cihazlardan çık
                      </button>
                    </div>
                  </section>

                  <section className="security-card">
                    <h2>Şifre</h2>
                    <p>Tanımadığınız bir oturum görürseniz önce tüm cihazlardan çıkın, ardından şifrenizi değiştirin.</p>
                    <div className="security-card-footer">
                      <button
                        type="button"
                        className="security-secondary"
                        disabled={Boolean(busy) || !accountEmail}
                        onClick={() => runAction(
                          'password-reset',
                          () => requestPasswordReset(accountEmail),
                          `Şifre değiştirme bağlantısı ${accountEmail} adresine gönderildi.`
                        )}
                      >
                        Değiştirme bağlantısı gönder
                      </button>
                    </div>
                  </section>

                  {canExportCsv && (
                    <section className="security-card">
                      <div className="security-card-heading">
                        <div>
                          <h2>Kayıtların kopyası</h2>
                          <p>Excel ile açılan CSV dosyası</p>
                        </div>
                      </div>
                      <ul className="security-export-list">
                        {EXPORTS.map(item => (
                          <li key={item.id}>
                            <span className="security-export-icon" aria-hidden="true"><MenuIcon name={item.icon} size={20} /></span>
                            <div>
                              <strong>{item.label}</strong>
                              <small>{item.note}</small>
                            </div>
                            <button
                              type="button"
                              className="security-icon-button"
                              disabled={Boolean(busy)}
                              aria-label={`${item.label} kayıtlarını indir`}
                              onClick={() => runAction(item.id, async () => downloadCsv(item.id, await item.rows()))}
                            >
                              ⬇
                            </button>
                          </li>
                        ))}
                      </ul>
                      <p className="security-hint security-export-note">
                        Dosyalar kişisel veri içerir, güvenli bir yerde saklayın. Veritabanının tam yedeği sistem yöneticinizin sorumluluğundadır.
                      </p>
                    </section>
                  )}
                </div>
              </div>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
