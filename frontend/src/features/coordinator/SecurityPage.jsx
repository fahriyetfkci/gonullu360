import { useState } from 'react';
import { Button, Empty, Figures, Icon, Notice, Section, Segments, Workspace } from '../../components/workspace';
import { apiClient } from '../../services/client';
import { useAuth } from '../auth/AuthProvider';
import { logoutAllSessions, notifySessionExpired, requestPasswordReset } from '../auth/services/authApi';
import { roleLabels } from './AccessPages';
import { downloadCsv } from './csv';
import { errorMessage, formatDate, formatDateTime, Status, useApi } from './ui';
import './security.css';

// [açıklama, tür, ikon]
const actions = {
  REGISTER: ['Hesap oluşturuldu', 'session', 'person'], LOGIN_SUCCESS: ['Oturum açıldı', 'session', 'key'], LOGIN_FAILURE: ['Başarısız giriş denemesi', 'risk', 'alert'],
  LOGOUT: ['Oturum kapatıldı', 'session', 'logout'], LOGOUT_ALL: ['Tüm cihazlardan çıkıldı', 'session', 'logout'], TOKEN_REFRESH_FAILURE: ['Oturum yenilenemedi', 'risk', 'alert'],
  ACCOUNT_LOCKED: ['Hesap kilitlendi', 'risk', 'alert'], PASSWORD_RESET_REQUEST: ['Şifre değiştirme bağlantısı istendi', 'session', 'key'], PASSWORD_RESET_SUCCESS: ['Şifre değiştirildi', 'session', 'key'],
  EMAIL_VERIFY_SUCCESS: ['E-posta doğrulandı', 'session', 'mail'], EMAIL_VERIFY_RESEND: ['Doğrulama e-postası istendi', 'session', 'mail'], APPLICATION_STATUS: ['Başvuru durumu değişti', 'data', 'file'],
  VOLUNTEER_IMPORT: ['Toplu gönüllü yüklendi', 'data', 'upload'], VOLUNTEER_DELETE: ['Gönüllü silindi', 'data', 'trash'], FORM_DELETE: ['Form silindi', 'data', 'trash'], GROUP_CREATE: ['Grup oluşturuldu', 'data', 'group'], GROUP_DELETE: ['Grup silindi', 'data', 'trash'],
  GROUP_MEMBERS_ADD: ['Gruba üye eklendi', 'data', 'people'], GROUP_MEMBER_REMOVE: ['Gruptan üye çıkarıldı', 'data', 'people'], MESSAGE_SEND: ['Toplu e-posta gönderildi', 'data', 'send'], ROLE_CHANGE: ['Kullanıcı rolü değişti', 'data', 'key'],
};
const info = action => actions[action] || [action, 'data', 'file'];
const describe = metadata => metadata ? [metadata.name, metadata.status, roleLabels[metadata.to], metadata.count !== undefined && `${metadata.count} kayıt`].filter(Boolean).join(' · ') : '';
const address = ip => ['::1', '127.0.0.1', '::ffff:127.0.0.1'].includes(ip) ? 'Bu bilgisayar' : ip;
const dayKey = value => new Date(value).toDateString();

function device(agent = '') {
  const text = agent || '';
  const browser = /Edg\//.test(text) ? 'Edge' : /OPR\//.test(text) ? 'Opera' : /Firefox\//.test(text) ? 'Firefox' : /Chrome\//.test(text) ? 'Chrome' : /Safari\//.test(text) ? 'Safari' : 'Bilinmeyen tarayıcı';
  const system = /iPhone|iPad/.test(text) ? 'iOS' : /Android/.test(text) ? 'Android' : /Windows/.test(text) ? 'Windows' : /Mac OS/.test(text) ? 'macOS' : /Linux/.test(text) ? 'Linux' : '';
  return { label: system ? `${browser}, ${system}` : browser, mobile: /Mobi|Android|iPhone/.test(text) };
}

async function allPages(path, key, params = {}) {
  const rows = [];
  for (let page = 1; ; page += 1) {
    const { data } = await apiClient.get(path, { params: { ...params, page, limit: 100 } });
    rows.push(...data.data[key]);
    if (page * 100 >= data.data.pagination.total) return rows;
  }
}
const eventStatuses = { SCHEDULED: 'Planlandı', COMPLETED: 'Tamamlandı', CANCELLED: 'İptal edildi' };
const exportsList = [
  { id: 'gonulluler', icon: 'people', label: 'Gönüllüler', note: 'İletişim, eğitim ve katılım', rows: async () => [['No', 'Ad Soyad', 'İl', 'Cinsiyet', 'Yaş', 'Eğitim', 'Telefon', 'E-posta', 'Etkinlik sayısı'], ...(await allPages('/volunteers', 'volunteers')).map(item => [item.id, item.name, item.city, item.gender, item.age, item.education, item.phone, item.email, item.eventCount])] },
  { id: 'basvurular', icon: 'file', label: 'Başvurular', note: 'Durum ve iletişim bilgileri', rows: async () => [['No', 'Ad Soyad', 'İl', 'Cinsiyet', 'Yaş', 'Eğitim', 'Telefon', 'E-posta', 'Durum', 'Başvuru tarihi'], ...(await allPages('/applications', 'applications')).map(item => [item.id, item.name, item.city, item.gender, item.age, item.education, item.phone, item.email, item.status, formatDateTime(item.applicationDate)])] },
  { id: 'etkinlikler', icon: 'calendar', label: 'Etkinlikler', note: 'Tarih, yer ve kayıt sayısı', rows: async () => [['Etkinlik', 'Başlangıç', 'Bitiş', 'Yer', 'Kontenjan', 'Kayıt', 'Durum'], ...(await allPages('/events', 'items')).map(item => [item.name, formatDateTime(item.startsAt), formatDateTime(item.endsAt), item.address || 'Online', item.capacity, item.participantCount, eventStatuses[item.status]])] },
];

export default function SecurityPage() {
  const { data, loading, error, reload } = useApi('/coordination/activity');
  const { user } = useAuth();
  const [filter, setFilter] = useState('all'), [shown, setShown] = useState(12), [busy, setBusy] = useState(''), [notice, setNotice] = useState(null);

  async function run(id, request, success) {
    setBusy(id); setNotice(null);
    try { await request(); if (success) setNotice({ tone: 'success', text: success }); }
    catch (err) { setNotice({ tone: 'error', text: errorMessage(err) }); }
    finally { setBusy(''); }
  }
  const logs = data?.logs || [];
  const count = type => logs.filter(log => info(log.action)[1] === type).length;
  const filtered = logs.filter(log => filter === 'all' || info(log.action)[1] === filter);
  const groups = [];
  for (const log of filtered.slice(0, shown)) {
    const last = groups[groups.length - 1];
    if (last && dayKey(last.date) === dayKey(log.createdAt)) last.items.push(log);
    else groups.push({ date: log.createdAt, items: [log] });
  }
  const days = Array.from({ length: 14 }, (_, index) => { const date = new Date(); date.setDate(date.getDate() - 13 + index); return { date, count: logs.filter(log => dayKey(log.createdAt) === date.toDateString()).length }; });
  const max = Math.max(1, ...days.map(day => day.count));
  const dayLabel = value => dayKey(value) === new Date().toDateString() ? 'Bugün' : new Date(value).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' });

  return <Workspace title="Güvenlik ve Yedekleme" subtitle="Hesabınıza kimin, ne zaman eriştiğini izleyin ve kayıtlarınızın kopyasını alın.">
    <Status loading={loading && !data} error={error} onRetry={reload} />
    {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
    {data?.sessions && <>
      <Figures items={[
        { label: 'Son giriş', value: formatDate(data.lastLoginAt), note: data.lastLoginAt && `Saat ${new Date(data.lastLoginAt).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}` },
        { label: 'Açık oturum', value: data.sessions.length, note: 'Çıkış yapılmamış cihaz' },
        { label: 'Riskli hareket', value: count('risk'), tone: count('risk') ? 'warning' : undefined, note: `Son ${logs.length} kayıtta` },
        { label: 'E-posta', value: data.isVerified ? 'Doğrulandı' : 'Doğrulanmadı', tone: data.isVerified ? undefined : 'warning', note: user?.email },
      ]} />
      <div className="ws-cols">
        <Section title="Hesap hareketleri" note={`Son ${logs.length} kayıt`} action={<Segments label="Hareket türü" value={filter} onChange={value => { setFilter(value); setShown(12); }} items={[{ id: 'all', label: 'Tümü' }, { id: 'session', label: 'Oturum', count: count('session') }, { id: 'data', label: 'Veri', count: count('data') }, { id: 'risk', label: 'Risk', count: count('risk') }]} />}>
          <figure className="sec-days"><div>{days.map(day => <span key={day.date.toDateString()} title={`${day.date.toLocaleDateString('tr-TR')}: ${day.count} hareket`}><i style={{ height: `${day.count / max * 100}%` }} /><small>{day.date.getDate()}</small></span>)}</div><figcaption>Son 14 gündeki hareket sayısı</figcaption></figure>
          {!filtered.length && <Empty title="Bu türde kayıt yok" />}
          {groups.map(group => <section className="sec-day" key={group.date}><h3>{dayLabel(group.date)}</h3><ol>{group.items.map(log => { const [label, type, icon] = info(log.action), detail = describe(log.metadata); return <li key={log.id} className={type === 'risk' ? 'is-risk' : ''}><time>{new Date(log.createdAt).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}</time><Icon name={icon} size={17} /><span><strong>{label}</strong>{detail && <small>{detail}</small>}</span><code>{address(log.ipAddress)}</code></li>; })}</ol></section>)}
          {filtered.length > shown && <Button small onClick={() => setShown(shown + 20)}>Daha fazla göster</Button>}
        </Section>

        <div className="ws-stack">
          <Section title="Açık oturumlar">
            <ul className="ws-rows">{data.sessions.slice(0, 5).map(session => { const { label, mobile } = device(session.userAgent); return <li key={session.id} className="sec-row"><Icon name={mobile ? 'phone' : 'screen'} size={20} /><div><strong>{label}</strong><small>{formatDateTime(session.createdAt)} · {address(session.ipAddress)}</small></div></li>; })}</ul>
            {data.sessions.length > 5 && <p className="ws-hint">ve {data.sessions.length - 5} oturum daha</p>}
            <div className="sec-foot"><Button small danger icon="logout" disabled={Boolean(busy)} onClick={() => { if (window.confirm('Bu cihaz dahil tüm cihazlardan çıkış yapılsın mı? Yeniden giriş yapmanız gerekir.')) run('logout', async () => { await logoutAllSessions(); notifySessionExpired(); }); }}>Tüm cihazlardan çık</Button></div>
          </Section>
          <Section title="Şifre"><p className="ws-muted">Tanımadığınız bir oturum görürseniz önce tüm cihazlardan çıkın, ardından şifrenizi değiştirin.</p><div className="sec-foot"><Button small icon="mail" disabled={Boolean(busy)} onClick={() => run('password', () => requestPasswordReset(user.email), `Şifre değiştirme bağlantısı ${user.email} adresine gönderildi.`)}>Değiştirme bağlantısı gönder</Button></div></Section>
          <Section title="Kayıtların kopyası" note="Excel ile açılan CSV dosyası">
            <ul className="ws-rows">{exportsList.map(item => <li key={item.id} className="sec-row"><Icon name={item.icon} size={20} /><div><strong>{item.label}</strong><small>{item.note}</small></div><button type="button" className="ws-icon-btn" disabled={Boolean(busy)} aria-label={`${item.label} kayıtlarını indir`} onClick={() => run(item.id, async () => downloadCsv(item.id, await item.rows()))}><Icon name="download" /></button></li>)}</ul>
            <p className="sec-foot ws-hint">Dosyalar kişisel veri içerir, güvenli bir yerde saklayın. Veritabanının tam yedeği sistem yöneticinizin sorumluluğundadır.</p>
          </Section>
        </div>
      </div>
    </>}
  </Workspace>;
}
