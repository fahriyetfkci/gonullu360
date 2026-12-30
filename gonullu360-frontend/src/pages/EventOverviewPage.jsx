import { useEffect, useState } from 'react';
import EventStkLayout from '../components/EventStkLayout';
import MenuIcon from '../components/MenuIcon';
import { getManagedEvents, getStoredUser } from '../services/api';
import './EventOverviewPage.css';

const PAGE_SIZE = 10;

const STATUS_LABELS = {
  SCHEDULED: 'Planlandı',
  COMPLETED: 'Tamamlandı',
  CANCELLED: 'İptal edildi',
  ARCHIVED: 'Arşivlendi',
};

const FILTERS = [
  ['', 'Tümü'],
  ['SCHEDULED', 'Planlanan'],
  ['COMPLETED', 'Tamamlanan'],
  ['CANCELLED', 'İptal edilen'],
];

const STATS = [
  { key: '', label: 'Toplam etkinlik', icon: 'calendar' },
  { key: 'SCHEDULED', label: 'Planlanan', icon: 'activity', tone: 'warning' },
  { key: 'COMPLETED', label: 'Tamamlanan', icon: 'clipboard', tone: 'success' },
  { key: 'CANCELLED', label: 'İptal edilen', icon: 'close' },
];

function dateParts(event) {
  const timeZone = event.timezone || 'Europe/Istanbul';
  const startValue = event.startsAt || event.date;
  const start = new Date(startValue);
  const endValue = event.endsAt || event.startsAt || event.date;
  const end = new Date(endValue);
  if (Number.isNaN(start.getTime())) {
    return { day: '—', month: '', date: String(event.date || '—'), hours: event.time || '' };
  }
  const format = (date, options) => date.toLocaleString('tr-TR', { timeZone, ...options });
  const timeOptions = { hour: '2-digit', minute: '2-digit' };
  const sameDay = format(start, { day: 'numeric', month: 'numeric', year: 'numeric' }) === format(end, { day: 'numeric', month: 'numeric', year: 'numeric' });
  return {
    day: format(start, { day: 'numeric' }),
    month: format(start, { month: 'short' }),
    date: format(start, { day: 'numeric', month: 'long', year: 'numeric' }),
    hours: Number.isNaN(end.getTime())
      ? format(start, timeOptions)
      : `${format(start, timeOptions)} – ${format(end, timeOptions)}${sameDay ? '' : ` (${format(end, { day: 'numeric', month: 'short' })})`}`,
  };
}

const errorText = (error) => error?.response?.data?.error?.message
  || error?.response?.data?.error
  || 'Etkinlikler yüklenemedi.';

export default function EventOverviewPage() {
  const normalizedRole = String(getStoredUser()?.role || '').trim().toUpperCase();
  const isProvinceManager = ['IL_SORUMLUSU', 'İL SORUMLUSU'].includes(normalizedRole);
  const isAdmin = ['ADMIN', 'YÖNETİCİ'].includes(normalizedRole);
  // Yeni etkinlik yalnızca yönetici ve il sorumlusu tarafından oluşturulabilir.
  const canCreateEvent = isAdmin || isProvinceManager;

  const [data, setData] = useState(null);
  const [counts, setCounts] = useState({});
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(query.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    getManagedEvents({ page, limit: PAGE_SIZE, ...(status ? { status } : {}), ...(search ? { search } : {}) })
      .then((result) => {
        if (!active) return;
        setData(result || { items: [], pagination: { total: 0, page: 1, limit: PAGE_SIZE } });
      })
      .catch((requestError) => {
        if (!active) return;
        setData(null);
        setError(errorText(requestError));
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [page, status, search, reloadKey]);

  // Özet kartları aktif arama/filtreden etkilenmez; her durumun toplamı ayrı sorulur.
  useEffect(() => {
    let active = true;
    Promise.all(STATS.map(({ key }) => getManagedEvents({ page: 1, limit: 1, ...(key ? { status: key } : {}) })
      .then(result => Number(result?.pagination?.total || 0))
      .catch(() => null)))
      .then((results) => {
        if (!active) return;
        setCounts(Object.fromEntries(STATS.map((item, index) => [item.key, results[index]])));
      });
    return () => { active = false; };
  }, [reloadKey]);

  const items = Array.isArray(data?.items) ? data.items : [];
  const total = Number(data?.pagination?.total || 0);
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const filtered = Boolean(search || status);

  useEffect(() => {
    if (data && page > pageCount) setPage(pageCount);
  }, [data, page, pageCount]);

  const openDetail = (id) => { window.location.hash = `events/${id}`; };

  return <EventStkLayout>
        <div className="stk-page-head">
          <div>
            <h2>Etkinlik Yönetimi</h2>
            <p>Etkinlikleri planlayın, durumlarını ve katılımcılarını takip edin</p>
          </div>
          {canCreateEvent && (
            <button type="button" className="stk-btn" onClick={() => { window.location.hash = 'events/new'; }}>
              <MenuIcon name="calendar" size={17} /> Yeni etkinlik
            </button>
          )}
        </div>

        <section className="stk-stats ev-stats" aria-label="Etkinlik özeti">
          {STATS.map(item => (
            <div className="stk-stat" key={item.key || 'all'}>
              <span className={`stk-stat__icon${item.tone ? ` stk-stat__icon--${item.tone}` : ''}`}><MenuIcon name={item.icon} size={20} /></span>
              <div>
                <small>{item.label}</small>
                <strong>{counts[item.key] ?? '—'}</strong>
              </div>
            </div>
          ))}
        </section>

        <section className="stk-card">
          <div className="stk-card__head">
            <div>
              <h3>Kayıtlı Etkinlikler</h3>
              <p>Katılımcıları görmek için etkinlik adına tıklayın</p>
            </div>
          </div>

          <div className="ev-toolbar">
            <label className="ev-search">
              <MenuIcon name="search" size={17} />
              <span className="stk-sr">Etkinlik ara</span>
              <input
                type="search"
                value={query}
                onChange={event => { setQuery(event.target.value); setPage(1); }}
                placeholder="Etkinlik adı ile ara"
                aria-label="Etkinlik ara"
              />
            </label>
            <div className="ev-filters" role="group" aria-label="Duruma göre filtrele">
              {FILTERS.map(([key, label]) => (
                <button
                  type="button"
                  key={key || 'all'}
                  aria-pressed={status === key}
                  className={status === key ? 'is-active' : ''}
                  onClick={() => { setStatus(key); setPage(1); }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div role="alert" className="stk-alert">
              <MenuIcon name="shield" size={18} />
              <span>
                {error}{' '}
                <button type="button" className="ev-link" onClick={() => setReloadKey(value => value + 1)}>Tekrar dene</button>
              </span>
            </div>
          )}

          {!data && loading && !error && <p className="stk-empty" role="status">Etkinlikler yükleniyor...</p>}
          {data && !loading && !error && items.length === 0 && (
            <p className="stk-empty">
              {filtered ? 'Aramanızla eşleşen etkinlik yok.' : 'Henüz etkinlik yok. “Yeni etkinlik” ile ilk etkinliğinizi ekleyin.'}
            </p>
          )}

          {items.length > 0 && (
            <div className={`stk-table-wrap${loading ? ' is-loading' : ''}`}>
              <table className="stk-table ev-table">
                <thead>
                  <tr>
                    <th scope="col">Etkinlik</th>
                    <th scope="col">Tarih ve saat</th>
                    <th scope="col">Gruplar</th>
                    <th scope="col">Kontenjan</th>
                    <th scope="col">Durum</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((event) => {
                    const when = dateParts(event);
                    const statusKey = String(event.status || 'SCHEDULED').toLowerCase();
                    return (
                      <tr key={event.id}>
                        <td>
                          <div className="ev-event">
                            <span className="ev-date" aria-hidden="true"><strong>{when.day}</strong>{when.month}</span>
                            <span>
                              <button type="button" className="ev-name" onClick={() => openDetail(event.id)}>{event.name}</button>
                              <small>{event.type === 'ONLINE' ? 'Online' : event.address || 'Fiziksel'}</small>
                            </span>
                          </div>
                        </td>
                        <td className="ev-when" data-label="Tarih">
                          <span>{when.date}</span>
                          <small>{when.hours}</small>
                        </td>
                        <td data-label="Gruplar">
                          <div className="ev-tags">
                            {(event.groups || []).length
                              ? event.groups.map(group => (
                                <span key={group.id}><i style={{ background: group.color || 'var(--g360-brand)' }} aria-hidden="true" />{group.name}</span>
                              ))
                              : '—'}
                          </div>
                        </td>
                        <td data-label="Kontenjan">{event.capacity ? `${event.capacity} kişi` : 'Sınırsız'}</td>
                        <td data-label="Durum">
                          <span className={`stk-badge ev-status-badge ev-status--${statusKey}`}>
                            {STATUS_LABELS[event.status] || event.status || '—'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {data && total > PAGE_SIZE && (
            <div className="ev-pager">
              <span>{total} etkinlik, sayfa {page} / {pageCount}</span>
              <button type="button" className="stk-btn stk-btn--ghost" disabled={page <= 1 || loading} onClick={() => setPage(value => value - 1)}>Önceki</button>
              <button type="button" className="stk-btn stk-btn--ghost" disabled={page >= pageCount || loading} onClick={() => setPage(value => value + 1)}>Sonraki</button>
            </div>
          )}
        </section>
  </EventStkLayout>;
}
