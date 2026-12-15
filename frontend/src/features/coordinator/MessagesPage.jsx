import { Fragment, useEffect, useState } from 'react';
import { Button, Empty, Figures, Icon, Meter, Notice, Section, Segments, Tag, Workspace } from '../../components/workspace';
import DataTable from '../../components/DataTable';
import { apiClient } from '../../services/client';
import { errorMessage, formatDateTime, initials, Status, useApi } from './ui';
import './messages.css';

const statuses = { SENDING: ['Gönderiliyor', 'info'], SENT: ['Gönderildi', 'success'], PARTIAL: ['Kısmen gönderildi', 'warning'], FAILED: ['Gönderilemedi', 'danger'] };
const templates = [
  ['Etkinlik daveti', 'Yeni etkinliğimize davetlisiniz', 'Merhaba {ad},\n\nYeni etkinliğimizde sizi de aramızda görmek isteriz.\n\nTarih ve yer: '],
  ['Etkinlik hatırlatma', 'Etkinlik hatırlatması', 'Merhaba {ad},\n\nKayıtlı olduğunuz etkinliğin yaklaştığını hatırlatmak isteriz.'],
  ['Teşekkür', 'Teşekkür ederiz', 'Merhaba {ad},\n\nEmeğiniz ve katkınız için teşekkür ederiz.'],
  ['Yeniden kazanma', 'Sizi özledik', 'Merhaba {ad},\n\nBir süredir görüşemedik. {il} ve çevresindeki çalışmalarımızda sizi yeniden görmek isteriz.'],
];
const audiences = [
  ['ALL', 'people', 'Tüm aktif gönüllüler', 'Kurumdaki herkes'],
  ['GROUP', 'group', 'Bir grup', 'Örneğin Üniversite'],
  ['CITY', 'pin', 'Bir il', 'O ildeki gönüllüler'],
  ['EVENT', 'calendar', 'Etkinlik katılımcıları', 'Kaydı olan gönüllüler'],
];
const initial = { type: 'ALL', value: '', subject: '', body: '' };

export default function MessagesPage() {
  const [tab, setTab] = useState('compose'), [draft, setDraft] = useState(initial);
  const history = useApi('/coordination/messages');
  const { data: messages, reload } = history;
  const sending = messages?.some(message => message.status === 'SENDING' && Date.now() - new Date(message.createdAt) < 600000);
  useEffect(() => {
    if (!sending) return undefined;
    const timer = setInterval(reload, 2000);
    return () => clearInterval(timer);
  }, [sending, reload]);
  const now = new Date();
  const thisMonth = messages?.filter(message => { const date = new Date(message.createdAt); return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear(); });
  const total = key => messages?.reduce((sum, message) => sum + message[key], 0);
  const sent = total('sentCount'), recipients = total('recipientCount'), failed = total('failedCount');

  return <Workspace title="Bildirim ve İletişim" subtitle="Gönüllülere toplu e-posta gönderin, ulaşıp ulaşmadığını izleyin." actions={<a className="ws-btn" href="#notifications">Bildirimlerim</a>}>
    <Figures items={[
      { label: 'Bu ay gönderim', value: thisMonth?.length, note: messages && `Toplam ${messages.length} gönderim` },
      { label: 'İletilen e-posta', value: sent?.toLocaleString('tr-TR') },
      { label: 'İletim oranı', value: messages && (recipients ? `%${Math.round(sent / recipients * 100)}` : '–') },
      { label: 'Ulaşmayan', value: failed, tone: failed ? 'warning' : undefined, note: 'Adres veya sunucu hatası' },
    ]} />
    <div><Segments label="Görünüm" value={tab} onChange={setTab} items={[{ id: 'compose', label: 'Yeni gönderim' }, { id: 'history', label: 'Gönderim geçmişi', count: messages?.length || 0 }]} /></div>
    {tab === 'compose'
      ? <Compose form={draft} setForm={setDraft} messages={messages} onHistory={() => setTab('history')} onSent={() => { setDraft(initial); reload(); setTab('history'); }} />
      : <History history={history} onReuse={message => { setDraft({ ...initial, subject: message.subject, body: message.body }); setTab('compose'); }} />}
  </Workspace>;
}

function History({ history, onReuse }) {
  const { data: messages, loading, error, reload } = history;
  const [openId, setOpenId] = useState(null);
  return <Section flush title="Gönderim geçmişi" note="Metni görmek için konuya tıklayın">
    <Status loading={loading && !messages} error={error} onRetry={reload} />
    {messages?.length === 0 && <Empty title="Henüz gönderim yok">İlk e-postanızı “Yeni gönderim” bölümünden hazırlayabilirsiniz.</Empty>}
    {messages?.length > 0 && <DataTable className="ws-table">
      <thead><tr><th>Konu</th><th>Alıcılar</th><th>Tarih</th><th>İletilen</th><th>Durum</th></tr></thead>
      <tbody>{messages.map(message => <Fragment key={message.id}>
        <tr>
          <td><button type="button" className="ws-linkbtn" aria-expanded={openId === message.id} onClick={() => setOpenId(openId === message.id ? null : message.id)}>{message.subject}</button><div className="ws-hint">{message.sender?.name || 'Silinmiş kullanıcı'}</div></td>
          <td>{message.audience}</td><td className="msg-nowrap">{formatDateTime(message.createdAt)}</td>
          <td><span className="msg-delivery"><span><b>{message.sentCount}</b> / {message.recipientCount}</span><Meter value={message.sentCount} max={message.recipientCount} tone={message.status === 'SENT' ? 'full' : message.status === 'PARTIAL' ? 'warning' : message.status === 'FAILED' ? 'danger' : undefined} /></span></td>
          <td><Tag tone={statuses[message.status]?.[1]}>{statuses[message.status]?.[0] || message.status}</Tag></td>
        </tr>
        {openId === message.id && <tr className="msg-open"><td colSpan={5}><p>{message.body}</p><Button small onClick={() => onReuse(message)}>Bu metinle yeni gönderim hazırla</Button></td></tr>}
      </Fragment>)}</tbody>
    </DataTable>}
  </Section>;
}

function Compose({ form, setForm, messages, onHistory, onSent }) {
  const [preview, setPreview] = useState(null), [error, setError] = useState(''), [saving, setSaving] = useState(false);
  const groups = useApi('/coordination/groups');
  const events = useApi('/events', { limit: 100, order: 'desc' });
  const volunteers = useApi('/volunteers', { limit: 1 });
  const { type, value } = form;
  const ready = type === 'ALL' || Boolean(value);

  useEffect(() => {
    let active = true;
    setPreview(null);
    if (!ready) return undefined;
    apiClient.post('/coordination/messages/preview', { audience: { type, ...(type === 'ALL' ? {} : { value }) } })
      .then(response => { if (active) setPreview(response.data.data); })
      .catch(err => { if (active) setError(errorMessage(err, 'Alıcı sayısı hesaplanamadı.')); });
    return () => { active = false; };
  }, [type, value, ready]);

  const options = type === 'GROUP' ? (groups.data || []).map(group => [group.id, `${group.name} (${group.memberCount})`])
    : type === 'EVENT' ? (events.data?.items || []).map(event => [event.id, `${event.name}, ${new Date(event.startsAt).toLocaleDateString('tr-TR')}`])
      : (volunteers.data?.filterOptions?.cities || []).map(city => [city, city]);
  const selectLabel = { GROUP: 'Grup seçin', CITY: 'İl seçin', EVENT: 'Etkinlik seçin' }[type];

  async function submit(event) {
    event.preventDefault();
    if (!window.confirm(`“${form.subject}” konulu e-posta ${preview.recipientCount} kişiye gönderilsin mi? (${preview.label})`)) return;
    setSaving(true); setError('');
    try {
      await apiClient.post('/coordination/messages', { audience: { type, ...(type === 'ALL' ? {} : { value }) }, subject: form.subject, body: form.body });
      onSent();
    } catch (err) { setError(errorMessage(err, 'Gönderim başlatılamadı.')); setSaving(false); }
  }
  function applyTemplate(subject, body) {
    const isTemplate = !form.body || templates.some(item => item[2] === form.body);
    if (isTemplate || window.confirm('Yazdığınız metnin yerine şablon gelsin mi?')) setForm({ ...form, subject, body });
  }
  const sample = preview?.sample;
  const nameParts = sample?.name.split(/\s+/) || [];
  const samples = { ad: nameParts.length > 1 ? nameParts.slice(0, -1).join(' ') : nameParts[0], soyad: nameParts.length > 1 ? nameParts[nameParts.length - 1] : '', il: sample?.city };
  const fill = text => sample ? text.replace(/\{(ad|soyad|il)\}/g, (_match, key) => samples[key]) : text;

  return <div className="ws-cols msg-cols">
    <form className="ws-panel" onSubmit={submit}>
      <div className="ws-formrow">
        <div><h2>Kime</h2><p>E-posta adresi kayıtlı aktif gönüllülere gider.</p></div>
        <div className="ws-stack" style={{ gap: 14 }}>
          <div className="msg-audience" role="radiogroup" aria-label="Alıcılar">{audiences.map(([id, icon, label, note]) => <label key={id}>
            <input type="radio" name="audience" checked={type === id} onChange={() => { setError(''); setForm({ ...form, type: id, value: '' }); }} />
            <Icon name={icon} size={20} /><span><strong>{label}</strong><small>{note}</small></span>
          </label>)}</div>
          {type !== 'ALL' && <label className="ws-field">{selectLabel}<select className="ws-input" required value={value} onChange={event => { setError(''); setForm({ ...form, value: event.target.value }); }}><option value="">Seçin</option>{options.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>}
        </div>
      </div>
      <div className="ws-formrow">
        <div><h2>Mesaj</h2><p>Hazır bir metinle başlayıp düzenleyebilirsiniz.</p></div>
        <div className="ws-stack" style={{ gap: 18 }}>
          <div className="ws-actions" aria-label="Hazır metinler">{templates.map(([label, subject, body]) => <Button small key={label} aria-pressed={form.body === body} onClick={() => applyTemplate(subject, body)}>{label}</Button>)}</div>
          <label className="ws-field">Konu<input className="ws-input" required minLength={2} maxLength={160} value={form.subject} onChange={event => setForm({ ...form, subject: event.target.value })} /></label>
          <div className="ws-field"><label htmlFor="message-body">Mesaj</label><textarea id="message-body" className="ws-input" style={{ minHeight: 220 }} required minLength={2} maxLength={5000} value={form.body} onChange={event => setForm({ ...form, body: event.target.value })} />
            <div className="msg-tokens"><span>Kişiye göre ekle:</span>{[['{ad}', 'Ad'], ['{soyad}', 'Soyad'], ['{il}', 'İl']].map(([token, label]) => <button type="button" key={token} onClick={() => setForm({ ...form, body: form.body + token })}>{label}</button>)}<span className="msg-count">{form.body.length} / 5000</span></div>
          </div>
        </div>
      </div>
      {error && <div style={{ marginBottom: 22 }}><Notice>{error}</Notice></div>}
      <div className="ws-formfoot"><span role="status">{preview ? <><strong>{preview.recipientCount} kişiye ulaşılacak</strong>{preview.withoutEmail > 0 && <span className="ws-hint"> · {preview.withoutEmail} gönüllünün e-postası yok</span>}</> : error ? '' : ready ? 'Alıcılar hesaplanıyor…' : 'Önce alıcı seçin'}</span><Button primary icon="send" type="submit" disabled={saving || !preview?.recipientCount}>{saving ? 'Gönderiliyor…' : 'Gönder'}</Button></div>
    </form>

    <div className="ws-stack ws-sticky">
      <section className="msg-mail" aria-label="E-posta önizlemesi">
        <header><span className="msg-avatar" aria-hidden="true"><Icon name="mail" /></span><div><strong>Gönüllü 360</strong><small>Kime: {sample?.name || (ready ? '…' : 'alıcı seçilmedi')}</small></div></header>
        <h2 className={form.subject ? '' : 'is-blank'}>{fill(form.subject) || 'Konu başlığı'}</h2>
        <div className={`msg-mail__body${form.body ? '' : ' is-blank'}`}>{fill(form.body) || 'Mesajınızı yazdıkça burada, alıcının göreceği hâliyle görünür.'}</div>
      </section>
      {messages?.length > 0 && <Section title="Son gönderimler" action={<Button quiet small onClick={onHistory}>Tümü</Button>}><ul className="ws-rows">{messages.slice(0, 3).map(message => <li key={message.id} className="msg-recent"><span className="msg-avatar is-small" aria-hidden="true">{initials(message.sender?.name)}</span><div><strong>{message.subject}</strong><small>{message.audience} · {new Date(message.createdAt).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })}</small></div></li>)}</ul></Section>}
    </div>
  </div>;
}
