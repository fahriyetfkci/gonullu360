import { useEffect, useState } from 'react';
import { apiClient } from '../../services/client';
import StkIcon from '../stk/StkIcon';
import EventParticipants from './EventParticipants';

const PAGE_SIZE = 10;
const STATUSES = { SCHEDULED: 'Planlandı', COMPLETED: 'Tamamlandı', CANCELLED: 'İptal edildi' };
const FILTERS = [['', 'Tümü'], ['SCHEDULED', 'Planlanan'], ['COMPLETED', 'Tamamlanan'], ['CANCELLED', 'İptal edilen']];
const STATS = [
  { key: '', label: 'Toplam etkinlik', icon: 'calendar' },
  { key: 'SCHEDULED', label: 'Planlanan', icon: 'activity', tone: 'warning' },
  { key: 'COMPLETED', label: 'Tamamlanan', icon: 'clipboard', tone: 'success' },
  { key: 'CANCELLED', label: 'İptal edilen', icon: 'x' },
];

// Etkinlik saatleri, tarayıcının saat diliminden bağımsız olarak etkinliğin kendi saat dilimiyle gösterilir.
function dateParts(item) {
  const timeZone = item.timezone || 'Europe/Istanbul';
  const start = new Date(item.startsAt), end = new Date(item.endsAt);
  const format = (date, options) => date.toLocaleString('tr-TR', { timeZone, ...options });
  const time = { hour: '2-digit', minute: '2-digit' };
  return {
    day: format(start, { day: 'numeric' }),
    month: format(start, { month: 'short' }),
    date: format(start, { day: 'numeric', month: 'long', year: 'numeric' }),
    hours: `${format(start, time)} – ${format(end, time)}`,
  };
}

async function fetchEvents(params) {
  return (await apiClient.get('/events', { params })).data.data;
}

export default function SavedEvents() {
  const [data, setData] = useState(null), [counts, setCounts] = useState({});
  const [query, setQuery] = useState(''), [search, setSearch] = useState(''), [status, setStatus] = useState(''), [page, setPage] = useState(1);
  const [error, setError] = useState(''), [loading, setLoading] = useState(true), [busy, setBusy] = useState(false), [reload, setReload] = useState(0);
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    const timer = window.setTimeout(() => { setSearch(query.trim()); setPage(1); }, 300);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchEvents({ page, limit: PAGE_SIZE, ...(status ? { status } : {}), ...(search ? { search } : {}) })
      .then(result => { if (active) { setData(result); setError(''); } })
      .catch(() => { if (active) setError('Etkinlikler yüklenemedi.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [page, status, search, reload]);

  // Özet kartları filtrelerden etkilenmez; her durumun toplamı ayrı sorulur.
  useEffect(() => {
    let active = true;
    Promise.all(STATS.map(({ key }) => fetchEvents({ page: 1, limit: 1, ...(key ? { status: key } : {}) })))
      .then(results => { if (active) setCounts(Object.fromEntries(results.map((result, index) => [STATS[index].key, result.pagination.total]))); })
      .catch(() => undefined);
    return () => { active = false; };
  }, [reload]);

  async function changeStatus(item, next) {
    setBusy(true); setError('');
    try { await apiClient.patch(`/events/${item.id}/status`, { status: next }); setReload(value => value + 1); }
    catch (err) { setError(err.response?.data?.error?.message || 'Durum değiştirilemedi.'); }
    finally { setBusy(false); }
  }

  const items = data?.items || [], total = data?.pagination.total || 0, pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const filtered = Boolean(search || status);

  // Filtreye uymayan son kayıt da listeden çıkınca boş sayfada kalınmaz.
  useEffect(() => { if (data && page > pageCount) setPage(pageCount); }, [data, page, pageCount]);

  return <>
    <section className="stk-stats ev-stats" aria-label="Etkinlik özeti">
      {STATS.map(item => <div className="stk-stat" key={item.key || 'all'}>
        <span className={`stk-stat__icon${item.tone ? ` stk-stat__icon--${item.tone}` : ''}`}><StkIcon name={item.icon} /></span>
        <div><small>{item.label}</small><strong>{counts[item.key] ?? '—'}</strong></div>
      </div>)}
    </section>

    <section className="stk-card">
      <div className="stk-card__head"><div><h3>Kayıtlı Etkinlikler</h3><p>Katılımcıları görmek için etkinlik adına tıklayın</p></div></div>
      <div className="ev-toolbar">
        <label className="ev-search">
          <StkIcon name="search" size={17} />
          <span className="stk-sr">Etkinlik ara</span>
          <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Etkinlik adı ile ara" />
        </label>
        <div className="ev-filters" role="group" aria-label="Duruma göre filtrele">
          {FILTERS.map(([key, label]) => <button type="button" key={key || 'all'} aria-pressed={status === key} className={status === key ? 'is-active' : ''} onClick={() => { setStatus(key); setPage(1); }}>{label}</button>)}
        </div>
      </div>

      {error && <div role="alert" className="stk-alert"><StkIcon name="info" size={18} /><span>{error} <button type="button" className="ev-link" onClick={() => setReload(value => value + 1)}>Tekrar dene</button></span></div>}
      {!data && loading && <p className="stk-empty">Etkinlikler yükleniyor...</p>}
      {data && items.length === 0 && <p className="stk-empty">{filtered ? 'Aramanızla eşleşen etkinlik yok.' : 'Henüz etkinlik yok. “Yeni etkinlik” ile ilk etkinliğinizi ekleyin.'}</p>}

      {items.length > 0 && <div className={`stk-table-wrap${loading ? ' is-loading' : ''}`}>
        <table className="stk-table ev-table">
          <thead><tr><th scope="col">Etkinlik</th><th scope="col">Tarih ve saat</th><th scope="col">Gruplar</th><th scope="col">Kontenjan</th><th scope="col">Durum</th></tr></thead>
          <tbody>{items.map(item => {
            const when = dateParts(item);
            return <tr key={item.id}>
              <td><div className="ev-event">
                <span className="ev-date" aria-hidden="true"><strong>{when.day}</strong>{when.month}</span>
                <span><button type="button" className="ev-name" onClick={() => setSelected(item)}>{item.name}</button>
                  <small>{item.type === 'ONLINE' ? 'Online' : item.address || 'Fiziksel'}</small></span>
              </div></td>
              <td className="ev-when" data-label="Tarih"><span>{when.date}</span><small>{when.hours}</small></td>
              <td data-label="Gruplar"><div className="ev-tags">{(item.groups || []).map(group => <span key={group.id}><i style={{ background: group.color }} aria-hidden="true" />{group.name}</span>)}</div></td>
              <td data-label="Kontenjan">{item.capacity ? `${item.capacity} kişi` : 'Sınırsız'}</td>
              <td data-label="Durum"><select aria-label={`${item.name} durumu`} className={`stk-select ev-status ev-status--${item.status.toLowerCase()}`} disabled={busy} value={item.status} onChange={event => changeStatus(item, event.target.value)}>
                {Object.entries(STATUSES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select></td>
            </tr>;
          })}</tbody>
        </table>
      </div>}

      {total > PAGE_SIZE && <div className="ev-pager">
        <span>{total} etkinlik, sayfa {page} / {pageCount}</span>
        <button type="button" className="stk-btn stk-btn--ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>Önceki</button>
        <button type="button" className="stk-btn stk-btn--ghost" disabled={page >= pageCount} onClick={() => setPage(page + 1)}>Sonraki</button>
      </div>}
    </section>

    {selected && <EventParticipants event={selected} when={dateParts(selected)} onClose={() => setSelected(null)} />}
  </>;
}
