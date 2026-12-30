import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { G360Dialog } from '../components/G360PageShell';
import EventStkLayout from '../components/EventStkLayout';
import MenuIcon from '../components/MenuIcon';
import EventExtrasDialog, { ExpensesPanel } from './EventExtrasDialogs';
import {
  addEventParticipant,
  createEventTask,
  deleteEventTask,
  getEventDetail,
  getEventReport,
  getStoredUser,
  getVolunteers,
  removeEventParticipant,
  saveEventNotes,
  saveEventReport,
  setEventParticipantAttendance,
  setEventParticipantHours,
  setEventParticipantsAttendance,
  setEventTaskCompleted,
  updateEventTask,
} from '../services/api';
import './EventDetailPage.css';
import './EventPosterThemes.css';

const formatDate = value => new Intl.DateTimeFormat('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(value));

function formatLongDate(event) {
  const raw = event.startsAt || event.date;
  if (!raw) return '—';
  const value = /^\d{4}-\d{2}-\d{2}$/.test(String(raw)) ? new Date(`${raw}T12:00:00`) : new Date(raw);
  if (Number.isNaN(value.getTime())) return formatDate(event.date);
  return new Intl.DateTimeFormat('tr-TR', {
    day: 'numeric', month: 'long', year: 'numeric',
    ...(event.startsAt ? { timeZone: event.timezone || 'Europe/Istanbul' } : {}),
  }).format(value);
}

function Poster({ event }) {
  if (event.imageUrl) return <img className="event-poster" src={event.imageUrl} alt={`${event.name} afişi`} />;
  const normalizedName = event.name.toLocaleLowerCase('tr-TR');
  const themes = [
    { words: ['iletişim atölyesi'], eyebrow: 'SÖZÜNÜ ETKİYE DÖNÜŞTÜR', icon: '💬', message: 'Dinle, anlat ve güçlü bağlar kur.', colors: ['#24506f', '#4b91a8', '#dceff2'], accent: '#ffd166' },
    { words: ['fotoğrafçılık'], eyebrow: 'ANI YAKALA', icon: '📷', message: 'Kadrajını kur, hikâyeni görüntüyle anlat.', colors: ['#4b315f', '#9965a9', '#f0e0f3'], accent: '#ffc85a' },
    { words: ['medya eğitimi'], eyebrow: 'MESAJINI DOĞRU AKTAR', icon: '🎙️', message: 'Bilinçli içerikle güvenilir iletişim kur.', colors: ['#713451', '#c26f8d', '#f8e2e9'], accent: '#ffe075' },
    { words: ['saha koordinasyon'], eyebrow: 'SAHADA UYUM, SONUÇTA BAŞARI', icon: '🧭', message: 'Planla, koordine et ve birlikte tamamla.', colors: ['#374b63', '#718aa1', '#e3ebf1'], accent: '#f8c85a' },
    { words: ['afet farkındalık'], eyebrow: 'AFETE HAZIR OL', icon: '🛟', message: 'Riskleri tanı, doğru adımla hayat kurtar.', colors: ['#9a3d27', '#e1764d', '#ffead1'], accent: '#ffffff' },
    { words: ['ilk yardım'], eyebrow: 'DOĞRU MÜDAHALE HAYAT KURTARIR', icon: '⛑️', message: 'Bilgini tazele, acil durumda hazır ol.', colors: ['#a62532', '#e6585f', '#ffe5e1'], accent: '#ffffff' },
    { words: ['kan bağışı'], eyebrow: 'BİR BAĞIŞ, ÜÇ UMUT', icon: '🩸', message: 'Hayata uzanan iyilik zincirine katıl.', colors: ['#8f1d2c', '#e4545c', '#ffe6e2'], accent: '#ffffff' },
    { words: ['çevre temizliği'], eyebrow: 'TEMİZ BİR ÇEVRE İÇİN', icon: '♻️', message: 'Yaşadığın yere sahip çık, değişimi başlat.', colors: ['#17684f', '#50a878', '#e2f4e7'], accent: '#f2ca45' },
    { words: ['fidan dikim'], eyebrow: 'GELECEĞE NEFES OL', icon: '🌱', message: 'Diktiğin her fidan yarına umut olsun.', colors: ['#35652d', '#75a957', '#eaf3cf'], accent: '#ffe178' },
    { words: ['yetim dayanışma'], eyebrow: 'SEVGİYLE YANINDA OL', icon: '🫶', message: 'Birlikte güçlenen umutlara destek ver.', colors: ['#285f86', '#76afd2', '#dfeef8'], accent: '#7dbb3d' },
    { words: ['ramazan yardım'], eyebrow: 'RAMAZAN PAYLAŞMAKTIR', icon: '🌙', message: 'Bereketi ve iyiliği birlikte çoğalt.', colors: ['#284f58', '#5b9185', '#e4eee0'], accent: '#f3cc65' },
    { words: ['kış yardımı'], eyebrow: 'SICAKLIĞI PAYLAŞ', icon: '🧣', message: 'Soğuk günlerde dayanışmayla yanında ol.', colors: ['#315878', '#6fa0c5', '#e2f0f8'], accent: '#ffcc67' },
    { words: ['sosyal yardım'], eyebrow: 'DAYANIŞMAYLA GÜÇLEN', icon: '📦', message: 'İhtiyaca ulaş, iyiliği yerinde büyüt.', colors: ['#6b4c33', '#b18458', '#f4e8d5'], accent: '#f6cb61' },
    { words: ['çocuk şenliği'], eyebrow: 'NEŞEYİ BİRLİKTE BÜYÜT', icon: '🎈', message: 'Her çocuğun gülümsemesine ortak ol.', colors: ['#7947a8', '#ec6ca9', '#fff0a8'], accent: '#ffffff' },
    { words: ['spor turnuvası'], eyebrow: 'ENERJİNİ PAYLAŞ', icon: '🏆', message: 'Takım ruhuyla aynı hedefe koş.', colors: ['#193d73', '#68b7ef', '#dff3ff'], accent: '#ffce36' },
    { words: ['teknoloji atölyesi'], eyebrow: 'GELECEĞİ TASARLA', icon: '💻', message: 'Fikrini geliştir, çözümünü hayata geçir.', colors: ['#263477', '#5f70df', '#dce7ff'], accent: '#69f0cf' },
    { words: ['kariyer atölyesi'], eyebrow: 'YOLUNU ŞİMDİ ÇİZ', icon: '💼', message: 'Güçlü yönlerini keşfet, geleceğine hazırlan.', colors: ['#254d69', '#568eaa', '#e1eef3'], accent: '#ffd166' },
    { words: ['stk zirvesi'], eyebrow: 'ORTAK AKILLA DAHA GÜÇLÜ', icon: '🌐', message: 'Deneyimi paylaş, sosyal etkiyi büyüt.', colors: ['#234c52', '#4f8b83', '#dcece5'], accent: '#f0c75e' },
    { words: ['gönüllülük semineri'], eyebrow: 'İYİLİĞE ADIM AT', icon: '🙋', message: 'Zamanını paylaş, topluma değer kat.', colors: ['#16665f', '#53aa99', '#e0f3eb'], accent: '#ffd45f' },
    { words: ['gönüllü buluşması'], eyebrow: 'AYNI AMAÇTA BULUŞUYORUZ', icon: '🤝', message: 'Deneyimini paylaş, dayanışmayı büyüt.', colors: ['#155c67', '#55ada5', '#e0f3eb'], accent: '#f2cf53' },
    { words: ['kahvaltı buluşması'], eyebrow: 'AYNI MASADA BULUŞ', icon: '☕', message: 'Sohbetle yakınlaş, yeni bağlar kur.', colors: ['#795238', '#c9925e', '#f8ead2'], accent: '#fff4c1' },
    { words: ['kitap tahlili'], eyebrow: 'OKU, DÜŞÜN, PAYLAŞ', icon: '📖', message: 'Farklı bakışlarla metnin izini sür.', colors: ['#46587a', '#8496bd', '#e9edf7'], accent: '#f0cb65' },
    { words: ['gençlik kampı'], eyebrow: 'KEŞFETMEYE HAZIR OL', icon: '🏕️', message: 'Doğada öğren, dostlukla güçlen.', colors: ['#355f42', '#82a767', '#f1e5bd'], accent: '#fff0a6' },
    { words: ['kültür gezisi'], eyebrow: 'GEÇMİŞİN İZİNDE', icon: '🏛️', message: 'Keşfet, öğren ve ortak mirası tanı.', colors: ['#694f3b', '#ad8867', '#f2e5d2'], accent: '#f7d477' },
  ];
  const poster = themes.find(theme => theme.words.some(word => normalizedName.includes(word))) || {
    eyebrow: 'BİRLİKTE HAREKETE GEÇ', icon: '✨', message: 'Gönüllülükle değişime değer kat.',
    colors: ['#155c67', '#55ada5', '#e0f3eb'], accent: '#f2cf53',
  };
  const posterStyle = {
    '--poster-dark': poster.colors[0], '--poster-mid': poster.colors[1],
    '--poster-light': poster.colors[2], '--poster-accent': poster.accent,
  };
  return <div className="event-poster event-poster--placeholder" style={posterStyle} aria-label={`${event.name} etkinlik afişi`}>
    <div className="poster-wave" />
    <small>{poster.eyebrow}</small>
    <strong>{event.name.toLocaleUpperCase('tr-TR')}</strong>
    <span>{poster.icon}</span>
    <b>{poster.message}</b>
  </div>;
}

function Kpi({ label, value, tone }) {
  return <div className="event-kpi-item"><small>{label}</small><strong className={tone ? `event-kpi--${tone}` : undefined}>{value}</strong></div>;
}

function attendanceLabel(value) {
  if (value === true) return { text: 'Katıldı', className: 'ev-badge--success' };
  if (value === false) return { text: 'Katılmadı', className: 'ev-badge--danger' };
  return { text: 'Bekliyor', className: 'ev-badge--warning' };
}

function AttendanceHoursInput({ eventId, participant, onChange, notify }) {
  const currentValue = participant.attendanceHours === null || participant.attendanceHours === undefined
    ? ''
    : String(participant.attendanceHours);
  const [value, setValue] = useState(currentValue);
  const [saving, setSaving] = useState(false);

  useEffect(() => { setValue(currentValue); }, [currentValue]);

  const save = async hours => {
    setSaving(true);
    try {
      const result = await setEventParticipantHours(eventId, participant.id, hours);
      const saved = result?.attendanceHours ?? hours;
      onChange(participant.id, saved);
      setValue(saved === null || saved === undefined ? '' : String(saved));
    } catch (error) {
      setValue(currentValue);
      notify(error?.response?.data?.error || 'Katılım saati kaydedilemedi.');
    } finally { setSaving(false); }
  };

  const commit = async () => {
    const normalized = value.trim().replace(',', '.');
    if (normalized === '') {
      if (participant.attendanceHours === null || participant.attendanceHours === undefined) return;
      await save(null);
      return;
    }
    const parsed = Number(normalized);
    const valid = Number.isFinite(parsed)
      && parsed >= 0
      && parsed <= 24
      && Math.abs(parsed * 100 - Math.round(parsed * 100)) < 1e-8;
    if (!valid) {
      setValue(currentValue);
      notify('Katılım saati 0 ile 24 arasında ve en fazla iki ondalık basamaklı olmalıdır.');
      return;
    }
    if (participant.attendanceHours !== null && participant.attendanceHours !== undefined && Number(participant.attendanceHours) === parsed) return;
    await save(parsed);
  };

  return <input
    type="number"
    min="0"
    max="24"
    step="0.01"
    inputMode="decimal"
    className="g360-input event-hours-input"
    aria-label={`${participant.name} katılım saati`}
    placeholder="—"
    value={value}
    onChange={changeEvent => setValue(changeEvent.target.value)}
    onBlur={commit}
    onKeyDown={keyEvent => { if (keyEvent.key === 'Enter') { keyEvent.preventDefault(); keyEvent.currentTarget.blur(); } }}
    disabled={saving}
  />;
}

export default function EventDetailPage() {
  const sessionUser = getStoredUser();
  const normalizedRole = String(sessionUser?.role || '').trim().toUpperCase();
  const isProvinceManager = ['IL_SORUMLUSU', 'İL SORUMLUSU'].includes(normalizedRole);
  const isAdmin = ['ADMIN', 'YÖNETİCİ'].includes(normalizedRole);
  const canEditEvent = isAdmin || isProvinceManager;
  const [event, setEvent] = useState(null);
  const [notes, setNotes] = useState('');
  const [status, setStatus] = useState('loading');
  const [message, setMessage] = useState('');
  const [reportOpen, setReportOpen] = useState(false);
  const [extraDialog, setExtraDialog] = useState(null);
  const [activeTab, setActiveTab] = useState('participants');
  const timer = useRef();
  const participantsRef = useRef(null);
  const id = window.location.hash.match(/^#events\/(\d+)/)?.[1];

  const loadEvent = useCallback(async () => {
    const data = await getEventDetail(id);
    setEvent(data);
    setNotes(data.notes || '');
    setStatus('ready');
    return data;
  }, [id]);

  useEffect(() => {
    let active = true;
    loadEvent().catch(error => {
      if (!active) return;
      setMessage(error.response?.data?.error || 'Etkinlik bilgileri alınamadı.');
      setStatus('error');
    });
    return () => { active = false; clearTimeout(timer.current); };
  }, [loadEvent]);

  const notify = (text, type = 'error') => setMessage(type === 'success' ? `✓ ${text}` : text);

  const changeNotes = value => {
    setNotes(value); setMessage('Kaydediliyor…'); clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      try { await saveEventNotes(event.id, value); setMessage('Notlar kaydedildi'); }
      catch { setMessage('Notlar kaydedilemedi'); }
    }, 650);
  };

  const applications = event?.applications || [];
  const tasks = event?.tasks || [];
  const attendedYes = applications.filter(item => item.attended === true).length;
  const attendedNo = applications.filter(item => item.attended === false).length;
  const attendedPending = applications.length - attendedYes - attendedNo;
  const tasksDone = tasks.filter(item => item.completed).length;

  const tabs = useMemo(() => [
    { key: 'participants', label: 'Katılımcılar', count: applications.length },
    { key: 'tasks', label: 'Görev Takibi', count: tasks.length },
    ...(isAdmin ? [{ key: 'expenses', label: 'Harcamalar' }] : []),
  ], [applications.length, tasks.length, isAdmin]);

  const openParticipants = () => {
    setActiveTab('participants');
    participantsRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  };

  return <EventStkLayout>
    <div className="event-detail-page">
        {status === 'loading' && <p className="stk-empty" role="status">Etkinlik yükleniyor…</p>}
        {status === 'error' && <div className="stk-alert" role="alert">
          <MenuIcon name="shield" size={18} />
          <span>{message} <a className="ev-link" href="#events">Etkinliklere dön</a></span>
        </div>}
        {event && <>
          {message && <div className={`event-detail-message ${message.startsWith('✓') || message === 'Notlar kaydedildi' ? 'success' : 'info'}`} role="status">{message}</div>}

          <div className="event-detail-core">
            <section className="event-detail-dialog stk-card" aria-labelledby="event-detail-title">
              <div className="stk-page-head event-detail-head">
                <div>
                  <h1 id="event-detail-title">{event.name}</h1>
                  <p>{formatLongDate(event)}, {event.time}{event.endTime ? ` – ${event.endTime}` : ''}</p>
                </div>
                <a className="stk-btn stk-btn--ghost" href="#events">
                  <MenuIcon name="chevronRight" size={16} style={{ transform: 'rotate(180deg)' }} />
                  Etkinliklere Dön
                </a>
              </div>

              {(event.description || event.contactInfo) && <div className="ev-details">
                {event.description && <p>{event.description}</p>}
                {event.contactInfo && <p><strong>İletişim:</strong> {event.contactInfo}</p>}
              </div>}

              <div className="event-detail-facts" aria-label="Etkinlik bilgileri">
                <div className="event-fact"><small>Grup</small><strong>{event.groupName || 'Genel'}</strong></div>
                <div className="event-fact"><small>Adres</small><strong>{event.address || '—'}</strong></div>
                <div className="event-fact"><small>Kontenjan</small><strong>{event.capacity ? `${event.capacity} kişi` : 'Sınırsız'}</strong></div>
                <div className="event-fact"><small>Etkinlik ID</small><strong>{event.id}</strong></div>
              </div>
            </section>

            <section className="event-detail-management stk-card" ref={participantsRef}>
              <div className="g360-tabs event-management-tabs" role="tablist" aria-label="Etkinlik detay sekmeleri">
                {tabs.map(tab => <button
                  type="button"
                  role="tab"
                  key={tab.key}
                  aria-selected={activeTab === tab.key}
                  className={`g360-tab ${activeTab === tab.key ? 'active' : ''}`}
                  onClick={() => setActiveTab(tab.key)}
                >
                  {tab.label}{typeof tab.count === 'number' && <span className="g360-count">{tab.count}</span>}
                </button>)}
              </div>

              {activeTab === 'participants' && <ParticipantsTab event={event} setEvent={setEvent} reloadEvent={loadEvent} notify={notify} />}
              {activeTab === 'tasks' && <TasksTab event={event} setEvent={setEvent} isAdmin={isAdmin} notify={notify} />}
              {activeTab === 'expenses' && isAdmin && <ExpensesPanel event={event} />}
            </section>

            <section className="event-detail-actions stk-card" aria-label="Etkinlik işlemleri">
              <div className="event-action-grid">
                {canEditEvent && <button type="button" className="stk-btn event-action-primary" onClick={() => { window.location.hash = `events/${event.id}/edit`; }}><MenuIcon name="edit" size={15} />Etkinliği Düzenle</button>}
                <button type="button" className="stk-btn stk-btn--ghost" onClick={openParticipants}><MenuIcon name="users" size={15} />Katılımcılar</button>
                {isAdmin && <button type="button" className="stk-btn stk-btn--ghost" onClick={() => setReportOpen(true)}><MenuIcon name="clipboard" size={15} />Etkinlik Raporu</button>}
                {isAdmin && [
                  { label: 'Fotoğraflar', icon: 'image' },
                  { label: 'Görevliler', icon: 'users' },
                  { label: 'Harcamalar', icon: 'wallet' },
                  { label: 'Formlar', icon: 'form' },
                ].map(item => (
                  <button type="button" key={item.label} className="stk-btn stk-btn--ghost" onClick={() => setExtraDialog(item.label)}><MenuIcon name={item.icon} size={15} />{item.label}</button>
                ))}
              </div>
            </section>
          </div>

          <div className="event-detail-grid">
            <section className="event-summary-column stk-card">
              <Poster event={event} />
              <div className="event-meta">
                <span className="event-meta-icon"><MenuIcon name="calendar" size={16} /></span>
                <b>{formatDate(event.date)} | {event.time}{event.endTime ? `–${event.endTime}` : ''}</b>
                <em>{event.groupName || 'Genel'}</em>
              </div>
              {event.address && <p className="event-address"><MenuIcon name="map" size={15} /><span>{event.address}</span></p>}
              <p className="event-code">Etkinlik ID : {event.id}</p>
            </section>

            <section className="event-work-column">
              <div className="event-notes-card stk-card">
                <div className="stk-card__head">
                  <div><h2>Etkinlik Notları</h2><p>Notlar otomatik olarak kaydedilir.</p></div>
                </div>
                <textarea className="stk-input ev-textarea event-notes-input" value={notes} onChange={inputEvent => changeNotes(inputEvent.target.value)} placeholder="Notlar…" aria-label="Etkinlik notları" />
              </div>
              <div className="event-count-grid">
                <div className="event-count-card event-count-card--blue stk-stat">
                  <span className="stk-stat__icon"><MenuIcon name="inbox" size={19} /></span>
                  <div><small>Aktif Başvuru</small><strong>{event.activeApplications ?? applications.length}</strong></div>
                </div>
                <div className="event-count-card event-count-card--green stk-stat">
                  <span className="stk-stat__icon"><MenuIcon name="check" size={19} /></span>
                  <div><small>İlk Başvuru</small><strong>{event.firstApplications ?? 0}</strong></div>
                </div>
              </div>
              <div className="event-tasks-card event-kpi-card stk-card">
                <div className="stk-card__head">
                  <div><h2>Katılım Özeti</h2><p>Yoklama ve görev durumu</p></div>
                </div>
                <div className="event-kpi-grid" aria-label="Etkinlik özeti">
                  <Kpi label="Toplam Katılımcı" value={applications.length} />
                  <Kpi label="Katıldı" value={attendedYes} tone="success" />
                  <Kpi label="Katılmadı" value={attendedNo} tone="danger" />
                  <Kpi label="Yoklama Bekliyor" value={attendedPending} tone="warning" />
                  <Kpi label="Tamamlanan Görev" value={`${tasksDone}/${tasks.length}`} />
                </div>
              </div>
            </section>

            <aside className="event-applications-card stk-card">
              <div className="stk-card__head">
                <div><h2>Son Yapılan Başvurular</h2><p>En son katılan gönüllüler</p></div>
              </div>
              <div className="event-application-list">
                {applications.slice(0, 13).map(application => (
                  <button type="button" key={application.id} onClick={() => { window.location.hash = `profile/${application.volunteerId}`; }}>
                    <b>{application.volunteerCode || `#${String(application.volunteerId).padStart(5, '0')}`}</b>
                    <span>{application.name}</span>
                  </button>
                ))}
              </div>
              {!applications.length && <p className="stk-empty">Henüz başvuru yok.</p>}
              <button className="event-view-all stk-btn stk-btn--ghost" type="button" onClick={openParticipants}>Tümünü Görüntüle</button>
            </aside>
          </div>

          {reportOpen && isAdmin && <EventReportDialog event={event} onClose={() => setReportOpen(false)} />}
          {extraDialog && isAdmin && <EventExtrasDialog type={extraDialog} event={event} onClose={() => setExtraDialog(null)} />}
        </>}
    </div>
  </EventStkLayout>;
}

/* ---------------- Katılımcılar ---------------- */
function InlineAddParticipant({ event, onAdded, notify }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const existingIds = useMemo(() => new Set((event.applications || []).map(item => item.volunteerId)), [event.applications]);

  useEffect(() => {
    const search = query.trim();
    if (search.length < 2) { setResults(null); setError(''); return undefined; }
    let active = true;
    const timer = window.setTimeout(() => {
      getVolunteers({ search, limit: 6 })
        .then(data => {
          if (!active) return;
          setResults((data?.volunteers || []).filter(volunteer => !existingIds.has(volunteer.id)));
          setError('');
        })
        .catch(() => { if (active) setError('Gönüllüler aranamadı.'); });
    }, 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, [query, existingIds]);

  const add = async volunteer => {
    setBusyId(volunteer.id);
    setError('');
    try {
      await addEventParticipant(event.id, volunteer.id);
      setQuery('');
      setResults(null);
      notify(`${volunteer.name} etkinliğe eklendi.`, 'success');
      await onAdded();
    } catch {
      setError('Katılımcı eklenemedi.');
    } finally {
      setBusyId(null);
    }
  };

  return <div className="event-inline-add">
    <label className="ev-field" htmlFor="event-inline-volunteer-add">
      <span className="ev-field__label">Eklenecek gönüllü</span>
      <input
        id="event-inline-volunteer-add"
        className="stk-input"
        value={query}
        onChange={inputEvent => setQuery(inputEvent.target.value)}
        placeholder="En az 2 harf yazın"
        autoComplete="off"
      />
    </label>
    {results && <ul className="ev-results" aria-label="Arama sonuçları">
      {results.length === 0 && <li className="ev-muted">Eşleşen gönüllü yok.</li>}
      {results.map(item => <li key={item.id}>
        <button type="button" disabled={busyId === item.id} onClick={() => add(item)}>
          <span><strong>{item.name}</strong><small>{item.city}</small></span>
          <em>{busyId === item.id ? 'Ekleniyor…' : 'Ekle'}</em>
        </button>
      </li>)}
    </ul>}
    {error && <div className="stk-alert" role="alert"><span>{error}</span></div>}
  </div>;
}
function ParticipantsTab({ event, setEvent, reloadEvent, notify }) {
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState([]);
  const [addOpen, setAddOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const participants = event.applications || [];
  const normalizedSearch = search.trim().toLocaleLowerCase('tr-TR');
  const filtered = participants.filter(item => {
    const code = item.volunteerCode || `#${String(item.volunteerId).padStart(5, '0')}`;
    return !normalizedSearch || item.name.toLocaleLowerCase('tr-TR').includes(normalizedSearch) || code.toLocaleLowerCase('tr-TR').includes(normalizedSearch);
  });
  const allSelected = filtered.length > 0 && filtered.every(item => selected.includes(item.id));

  const toggleSelect = participantId => setSelected(current => (
    current.includes(participantId) ? current.filter(value => value !== participantId) : [...current, participantId]
  ));
  const toggleAll = () => setSelected(allSelected ? [] : filtered.map(item => item.id));

  const changeAttendance = async (participantId, value) => {
    const attended = value === '' ? null : value === 'true';
    try {
      await setEventParticipantAttendance(event.id, participantId, attended);
      setEvent(current => ({ ...current, applications: current.applications.map(item => item.id === participantId ? { ...item, attended } : item) }));
    } catch { notify('Yoklama durumu güncellenemedi.'); }
  };

  const changeHours = (participantId, attendanceHours) => {
    setEvent(current => ({
      ...current,
      applications: current.applications.map(item => item.id === participantId ? { ...item, attendanceHours } : item),
    }));
  };

  const bulkAttendance = async attended => {
    if (!selected.length) return;
    setBusy(true);
    try {
      await setEventParticipantsAttendance(event.id, selected, attended);
      setEvent(current => ({ ...current, applications: current.applications.map(item => selected.includes(item.id) ? { ...item, attended } : item) }));
      setSelected([]);
      notify('Seçilen katılımcıların yoklaması güncellendi.', 'success');
    } catch { notify('Toplu yoklama güncellenemedi.'); }
    finally { setBusy(false); }
  };

  const markAllAttended = async () => {
    const ids = filtered.map(item => item.id);
    if (!ids.length || busy) return;
    setBusy(true);
    try {
      await setEventParticipantsAttendance(event.id, ids, true);
      setEvent(current => ({
        ...current,
        applications: current.applications.map(item => ids.includes(item.id) ? { ...item, attended: true } : item),
      }));
      setSelected([]);
      notify('Tüm katılımcılar katıldı olarak işaretlendi.', 'success');
    } catch { notify('Toplu yoklama güncellenemedi.'); }
    finally { setBusy(false); }
  };

  const removeParticipant = async participantId => {
    if (!window.confirm('Bu gönüllüyü etkinlikten çıkarmak istiyor musunuz?')) return;
    try {
      await removeEventParticipant(event.id, participantId);
      await reloadEvent();
      notify('Gönüllü etkinlikten çıkarıldı.', 'success');
    } catch { notify('Gönüllü çıkarılamadı.'); }
  };

  return <div className="event-participants-tab">
    <InlineAddParticipant event={event} onAdded={reloadEvent} notify={notify} />
    <div className="event-tab-toolbar">
      <label className="ev-search event-search-field">
        <MenuIcon name="search" size={17} />
        <span className="stk-sr">Gönüllü ara</span>
        <input type="search" value={search} onChange={inputEvent => setSearch(inputEvent.target.value)} placeholder="Ad veya gönüllü no…" aria-label="Gönüllü ara" />
      </label>
      <div className="event-tab-actions">
        <button type="button" className="stk-btn stk-btn--ghost" onClick={toggleAll} disabled={!filtered.length}>{allSelected ? 'Seçimi temizle' : 'Tümünü seç'}</button>
        <button type="button" className="stk-btn stk-btn--ghost" onClick={markAllAttended} disabled={!filtered.length || busy}>Tümü katıldı</button>
        <button type="button" className="stk-btn" onClick={() => setAddOpen(true)}><MenuIcon name="plus" size={15} />Gönüllü Ekle</button>
      </div>
    </div>
    <p className="event-tab-note">{participants.length} kayıtlı gönüllü</p>

    {selected.length > 0 && <div className="event-bulk-bar">
      <strong>{selected.length} katılımcı seçildi</strong>
      <div>
        <button type="button" className="stk-btn stk-btn--ghost stk-btn--sm" disabled={busy} onClick={() => bulkAttendance(true)}>Katıldı işaretle</button>
        <button type="button" className="stk-btn stk-btn--ghost stk-btn--sm" disabled={busy} onClick={() => bulkAttendance(false)}>Katılmadı işaretle</button>
        <button type="button" className="stk-btn stk-btn--ghost stk-btn--sm" disabled={busy} onClick={() => bulkAttendance(null)}>Yoklamayı temizle</button>
      </div>
    </div>}

    {filtered.length > 0 && <div className="stk-table-wrap">
      <table className="stk-table ev-table event-participants-table">
        <thead><tr>
          <th className="event-check-cell"><input type="checkbox" aria-label="Tüm katılımcıları seç" checked={allSelected} onChange={toggleAll} /></th>
          <th>Gönüllü No</th><th>Ad Soyad</th><th>Durum</th><th>Yoklama</th><th>Saat</th><th><span className="stk-sr">İşlem</span></th>
        </tr></thead>
        <tbody>
          {filtered.map(participant => {
            const badge = attendanceLabel(participant.attended);
            return <tr key={participant.id}>
              <td className="event-check-cell" data-label="Seç"><input type="checkbox" aria-label={`${participant.name} seç`} checked={selected.includes(participant.id)} onChange={() => toggleSelect(participant.id)} /></td>
              <td data-label="Gönüllü No"><strong>{participant.volunteerCode || `#${String(participant.volunteerId).padStart(5, '0')}`}</strong></td>
              <td data-label="Ad Soyad"><button type="button" className="ev-name event-link-button" onClick={() => { window.location.hash = `profile/${participant.volunteerId}`; }}>{participant.name}</button></td>
              <td data-label="Durum"><span className={`stk-badge ev-badge ${badge.className}`}>{badge.text}</span></td>
              <td data-label="Yoklama">
                <select
                  className="stk-select event-attendance-select"
                  aria-label={`${participant.name} yoklama durumu`}
                  value={participant.attended === true ? 'true' : participant.attended === false ? 'false' : ''}
                  onChange={changeEvent => changeAttendance(participant.id, changeEvent.target.value)}
                >
                  <option value="">Yoklama yapılmadı</option>
                  <option value="true">Katıldı</option>
                  <option value="false">Katılmadı</option>
                </select>
              </td>
              <td data-label="Saat">
                <AttendanceHoursInput eventId={event.id} participant={participant} onChange={changeHours} notify={notify} />
              </td>
              <td className="event-row-action">
                <button type="button" className="stk-btn stk-btn--sm stk-btn--danger" aria-label={`${participant.name} katılımcısını çıkar`} onClick={() => removeParticipant(participant.id)}>Çıkar</button>
              </td>
            </tr>;
          })}
        </tbody>
      </table>
    </div>}
    {!filtered.length && <div className="stk-empty"><strong>Katılımcı bulunamadı.</strong>Arama kriterini değiştirin veya yeni gönüllü ekleyin.</div>}

    {addOpen && <AddParticipantDialog event={event} onClose={() => setAddOpen(false)} onAdded={reloadEvent} notify={notify} />}
  </div>;
}

function AddParticipantDialog({ event, onClose, onAdded, notify }) {
  const [search, setSearch] = useState('');
  const [volunteers, setVolunteers] = useState([]);
  const [state, setState] = useState('loading');
  const [addingId, setAddingId] = useState(null);
  const existingIds = useMemo(() => new Set((event.applications || []).map(item => item.volunteerId)), [event.applications]);

  useEffect(() => {
    let active = true;
    const timeout = setTimeout(() => {
      setState('loading');
      getVolunteers({ search: search.trim(), limit: 50 })
        .then(data => {
          if (!active) return;
          setVolunteers((data?.volunteers || []).filter(volunteer => !existingIds.has(volunteer.id)));
          setState('ready');
        })
        .catch(() => { if (active) setState('error'); });
    }, 300);
    return () => { active = false; clearTimeout(timeout); };
  }, [search, existingIds]);

  const add = async volunteer => {
    setAddingId(volunteer.id);
    try {
      await addEventParticipant(event.id, volunteer.id);
      await onAdded();
      notify(`${volunteer.name} etkinliğe eklendi.`, 'success');
      onClose();
    } catch (error) {
      notify(error?.response?.data?.error || 'Gönüllü eklenemedi.');
      setAddingId(null);
    }
  };

  return <G360Dialog eyebrow="KATILIMCI EKLE" title={event.name} subtitle="Yalnızca yetkinizdeki illerdeki gönüllüler listelenir" onClose={onClose}>
    <label className="g360-field">Gönüllü ara
      <input className="g360-input" value={search} onChange={inputEvent => setSearch(inputEvent.target.value)} placeholder="Ad soyad ile ara…" aria-label="Gönüllü ara" />
    </label>
    <div className="event-add-list">
      {state === 'loading' && <div className="g360-empty">Gönüllüler yükleniyor…</div>}
      {state === 'error' && <div className="g360-alert g360-alert--error">Gönüllüler yüklenemedi.</div>}
      {state === 'ready' && volunteers.length === 0 && <div className="g360-empty">Eklenebilecek gönüllü bulunamadı.</div>}
      {state === 'ready' && volunteers.map(volunteer => (
        <div className="g360-list-row" key={volunteer.id}>
          <span className="g360-list-icon"><MenuIcon name="user" size={16} /></span>
          <div className="g360-list-body"><strong>{volunteer.name}</strong><small>{[volunteer.city, volunteer.active ? 'Aktif gönüllü' : 'Pasif gönüllü'].filter(Boolean).join(' · ')}</small></div>
          <button type="button" className="stk-btn stk-btn--sm" disabled={addingId === volunteer.id} onClick={() => add(volunteer)}>
            {addingId === volunteer.id ? 'Ekleniyor…' : 'Ekle'}
          </button>
        </div>
      ))}
    </div>
  </G360Dialog>;
}

/* ---------------- Görev Takibi ---------------- */
function TasksTab({ event, setEvent, isAdmin, notify }) {
  const [title, setTitle] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editingTitle, setEditingTitle] = useState('');
  const tasks = event.tasks || [];
  const completed = tasks.filter(item => item.completed).length;

  const toggleTask = async task => {
    if (!isAdmin) return;
    const nextCompleted = !task.completed;
    setEvent(current => ({ ...current, tasks: current.tasks.map(item => item.id === task.id ? { ...item, completed: nextCompleted } : item) }));
    try { await setEventTaskCompleted(event.id, task.id, nextCompleted); }
    catch {
      setEvent(current => ({ ...current, tasks: current.tasks.map(item => item.id === task.id ? task : item) }));
      notify('Görev güncellenemedi.');
    }
  };

  const addTask = async submitEvent => {
    submitEvent.preventDefault();
    if (!title.trim()) return;
    try {
      const created = await createEventTask(event.id, title.trim());
      setEvent(current => ({ ...current, tasks: [...current.tasks, created] }));
      setTitle('');
      notify('Görev eklendi.', 'success');
    } catch { notify('Görev eklenemedi.'); }
  };

  const saveTitle = async task => {
    if (!editingTitle.trim()) return;
    try {
      const updated = await updateEventTask(event.id, task.id, { title: editingTitle.trim() });
      setEvent(current => ({ ...current, tasks: current.tasks.map(item => item.id === task.id ? updated : item) }));
      setEditingId(null); setEditingTitle('');
      notify('Görev güncellendi.', 'success');
    } catch { notify('Görev güncellenemedi.'); }
  };

  const removeTask = async task => {
    if (!window.confirm('Bu görevi silmek istiyor musunuz?')) return;
    try {
      await deleteEventTask(event.id, task.id);
      setEvent(current => ({ ...current, tasks: current.tasks.filter(item => item.id !== task.id) }));
      notify('Görev silindi.', 'success');
    } catch { notify('Görev silinemedi.'); }
  };

  return <div className="event-tasks-tab">
    <div className="event-task-summary">
      <div>
        <strong>{completed}/{tasks.length} görev tamamlandı</strong>
        <small>{isAdmin ? 'Görevleri ekleyebilir, düzenleyebilir ve silebilirsiniz.' : 'Görevleri yalnızca görüntüleyebilirsiniz.'}</small>
      </div>
      <div className="event-task-progress" aria-hidden="true"><i style={{ width: `${tasks.length ? Math.round((completed / tasks.length) * 100) : 0}%` }} /></div>
    </div>

    {isAdmin && <form className="event-task-add" onSubmit={addTask}>
      <input className="stk-input" value={title} onChange={inputEvent => setTitle(inputEvent.target.value)} placeholder="Yeni görev başlığı" aria-label="Yeni görev başlığı" maxLength={200} />
      <button type="submit" className="stk-btn" disabled={!title.trim()}><MenuIcon name="plus" size={15} />Görev Ekle</button>
    </form>}

    <div className="event-task-list">
      {tasks.length === 0 && <p className="stk-empty">Henüz görev tanımlanmamış.</p>}
      {tasks.map(task => <div className={`event-task-row ${task.completed ? 'completed' : ''}`} key={task.id}>
        <label>
          <input type="checkbox" checked={task.completed} disabled={!isAdmin} onChange={() => toggleTask(task)} aria-label={`${task.title} tamamlandı`} />
          {editingId === task.id
            ? <input className="stk-input event-task-edit-input" value={editingTitle} onChange={inputEvent => setEditingTitle(inputEvent.target.value)} aria-label="Görev başlığı" />
            : <span>{task.title}</span>}
        </label>
        {isAdmin && <div className="event-task-actions">
          {editingId === task.id ? <>
            <button type="button" className="stk-btn stk-btn--sm" onClick={() => saveTitle(task)}>Kaydet</button>
            <button type="button" className="stk-btn stk-btn--ghost stk-btn--sm" onClick={() => { setEditingId(null); setEditingTitle(''); }}>Vazgeç</button>
          </> : <>
            <button type="button" className="stk-btn stk-btn--ghost stk-btn--sm" onClick={() => { setEditingId(task.id); setEditingTitle(task.title); }}>Düzenle</button>
            <button type="button" className="stk-btn stk-btn--sm stk-btn--danger" onClick={() => removeTask(task)}>Sil</button>
          </>}
        </div>}
      </div>)}
    </div>
  </div>;
}

/* ---------------- Etkinlik Raporu ---------------- */
const emptyReport = { summary: '', achievements: '', issues: '', managerEvaluation: '' };

function EventReportDialog({ event, onClose }) {
  const [report, setReport] = useState(emptyReport);
  const [reportEvent, setReportEvent] = useState(null);
  const [state, setState] = useState('loading');
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    const closeOnEscape = keyboardEvent => keyboardEvent.key === 'Escape' && onClose();
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);

  // Rapor yalnızca etkinlik değişince yüklenir; sayfa yenilenince yazılanlar silinmez.
  useEffect(() => {
    let active = true;
    getEventReport(event.id).then(result => {
      if (!active) return;
      setReport({ ...emptyReport, ...result.report });
      setReportEvent(result.event);
      setState('ready');
    }).catch(() => { if (active) { setFeedback('Rapor bilgileri alınamadı.'); setState('error'); } });
    return () => { active = false; };
  }, [event.id]);

  const update = (field, value) => setReport(current => ({ ...current, [field]: value }));
  const submit = async submitEvent => {
    submitEvent.preventDefault(); setFeedback('Kaydediliyor…');
    try {
      const saved = await saveEventReport(event.id, report);
      setReport({ ...emptyReport, ...saved }); setFeedback('Etkinlik raporu kaydedildi.');
    } catch (error) {
      setFeedback(error.response?.data?.error || 'Rapor kaydedilemedi.');
    }
  };

  return <div className="event-report-overlay" role="presentation" onMouseDown={onClose}>
    <section className="event-report-dialog" role="dialog" aria-modal="true" aria-labelledby="event-report-title" onMouseDown={dialogEvent => dialogEvent.stopPropagation()}>
      <header><div><small>ETKİNLİK RAPORU</small><h2 id="event-report-title">{event.name}</h2></div><button type="button" onClick={onClose} aria-label="Raporu kapat">×</button></header>
      {state === 'loading' && <div className="event-report-loading">Rapor yükleniyor…</div>}
      {state !== 'loading' && <form onSubmit={submit}>
        <div className="event-report-stats">
          <div><small>Etkinlik Tarihi</small><strong>{formatDate(reportEvent?.date || event.date)}</strong></div>
          <div><small>Katılımcı</small><strong>{reportEvent?.participantCount ?? event.activeApplications}</strong></div>
          <div><small>Hedef</small><strong>{reportEvent?.target || '—'}</strong></div>
          <div><small>Durum</small><strong>{reportEvent?.completed ? 'Tamamlandı' : 'Devam Ediyor'}</strong></div>
        </div>
        <label>Rapor Özeti<textarea rows="4" value={report.summary} onChange={e => update('summary', e.target.value)} placeholder="Etkinliğin genel değerlendirmesini yazın…" /></label>
        <div className="event-report-fields">
          <label>Kazanımlar<textarea rows="4" value={report.achievements} onChange={e => update('achievements', e.target.value)} placeholder="Etkinliğin sağladığı kazanımlar…" /></label>
          <label>Yaşanan Sorunlar<textarea rows="4" value={report.issues} onChange={e => update('issues', e.target.value)} placeholder="Varsa yaşanan sorunlar…" /></label>
        </div>
        <label>Yönetici Değerlendirmesi<textarea rows="4" value={report.managerEvaluation} onChange={e => update('managerEvaluation', e.target.value)} placeholder="Yönetici değerlendirmesi ve öneriler…" /></label>
        <footer><span className={state === 'error' ? 'error' : ''}>{feedback}</span><button type="button" className="stk-btn stk-btn--ghost" onClick={onClose}>Vazgeç</button><button type="submit" className="stk-btn">Raporu Kaydet</button></footer>
      </form>}
    </section>
  </div>;
}
