import { useEffect, useMemo, useState } from 'react';
import StkLayout from '../features/stk/StkLayout';
import StkIcon from '../features/stk/StkIcon';
import { apiClient } from '../services/client';
import { getGroupedVolunteers } from '../services/api';
import './StkVolunteerListPage.css';

const PAGE_SIZE = 10;

// Durum sekmeleri; değerler backend'in /volunteers/grouped "status" parametresiyle aynıdır.
const STATUS_TABS = [
  { value: '', label: 'Tümü' },
  { value: 'Aktif Gönüllü', label: 'Aktif gönüllüler' },
  { value: 'İşlem Bekliyor', label: 'İşlem bekleyen' },
  { value: 'Reddedildi', label: 'Reddedilen' },
];
const EDUCATION_OPTIONS = ['Lise', 'Üniversite', 'Lisans', 'Yüksek Lisans'];
const SORT_OPTIONS = [
  { value: 'date-desc', label: 'Sırala: En yeni' },
  { value: 'date-asc', label: 'Sırala: En eski' },
  { value: 'name-asc', label: 'Sırala: Ad (A–Z)' },
  { value: 'name-desc', label: 'Sırala: Ad (Z–A)' },
];

function formatDate(value) {
  if (!value) return '—';
  const [year, month, day] = String(value).slice(0, 10).split('-');
  return year && month && day ? `${day}.${month}.${year}` : String(value);
}

function initials(name = '') {
  return name.split(' ').filter(Boolean).map(word => word.charAt(0)).join('').slice(0, 2).toLocaleUpperCase('tr-TR');
}

function statusBadge(status) {
  if (status === 'Aktif Gönüllü') return { className: 'stk-badge stk-badge--success', label: 'Aktif' };
  if (status === 'Reddedildi') return { className: 'stk-badge vl-badge--danger', label: 'Reddedildi' };
  return { className: 'stk-badge vl-badge--warning', label: 'İşlem bekliyor' };
}

// Avatar rengi isimden türetilir; aynı kişi hep aynı renkte görünür.
const AVATAR_COLORS = ['#4f6bd8', '#0e8a7e', '#c2410c', '#8b5cf6', '#4d7c0f', '#be185d', '#0369a1'];
function avatarColor(name = '') {
  const sum = [...name].reduce((total, char) => total + char.charCodeAt(0), 0);
  return AVATAR_COLORS[sum % AVATAR_COLORS.length];
}

function visiblePages(current, total) {
  if (total <= 7) return Array.from({ length: total }, (_, index) => index + 1);
  const pages = [1];
  if (current > 4) pages.push('…');
  for (let item = Math.max(2, current - 1); item <= Math.min(total - 1, current + 1); item += 1) pages.push(item);
  if (current < total - 3) pages.push('…');
  pages.push(total);
  return pages;
}

export default function VolunteerListPage() {
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [counts, setCounts] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [page, setPage] = useState(1);

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [education, setEducation] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [sort, setSort] = useState('date-desc');
  const [showFilters, setShowFilters] = useState(false);

  const [menuKey, setMenuKey] = useState(null);
  const [menuPos, setMenuPos] = useState(null);
  const [confirmKey, setConfirmKey] = useState(null);

  // Arama her tuşta değil, yazma bittikten kısa süre sonra sunucuya gönderilir.
  useEffect(() => {
    const timer = window.setTimeout(() => { setSearch(searchInput.trim()); setPage(1); }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    getGroupedVolunteers({ search, status, education, startDate, endDate, page, limit: PAGE_SIZE })
      .then(data => {
        if (!active) return;
        setRows((data?.volunteers || []).map(item => ({
          key: item.key,
          volunteerId: item.key.startsWith('volunteer_') ? Number(item.key.replace('volunteer_', '')) : null,
          applicationId: item.key.startsWith('application_') ? Number(item.key.replace('application_', '')) : null,
          name: item.name,
          date: item.date,
          education: item.education,
          status: item.status,
        })));
        setTotal(data?.pagination?.total || 0);
      })
      .catch(() => { if (active) { setError('Gönüllüler yüklenemedi. Lütfen tekrar deneyin.'); setRows([]); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [search, status, education, startDate, endDate, page, reload]);

  // Sekmelerdeki sayılar: her durum için yalnızca toplam istenir (limit 1).
  useEffect(() => {
    let active = true;
    Promise.all(STATUS_TABS.map(tab => getGroupedVolunteers({ search, status: tab.value, education, startDate, endDate, page: 1, limit: 1 })
      .then(data => [tab.value, data?.pagination?.total || 0])
      .catch(() => [tab.value, null])))
      .then(entries => { if (active) setCounts(Object.fromEntries(entries)); });
    return () => { active = false; };
  }, [search, education, startDate, endDate, reload]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  useEffect(() => { if (page > totalPages) setPage(totalPages); }, [page, totalPages]);

  // Sıralama, sunucudan gelen sayfa üzerinde yapılır (sunucu varsayılan olarak en yeniden eskiye sıralar).
  const sortedRows = useMemo(() => {
    const [field, direction] = sort.split('-');
    const sorted = [...rows].sort((a, b) => (field === 'name'
      ? a.name.localeCompare(b.name, 'tr-TR')
      : String(a.date).localeCompare(String(b.date))));
    return direction === 'desc' ? sorted.reverse() : sorted;
  }, [rows, sort]);

  const activeFilterCount = [education, startDate, endDate].filter(Boolean).length;

  const clearFilters = () => {
    setSearchInput(''); setSearch(''); setEducation(''); setStartDate(''); setEndDate(''); setStatus(''); setPage(1);
  };

  const openDetails = row => {
    if (row.volunteerId) {
      localStorage.setItem('selectedVolunteerId', String(row.volunteerId));
      window.location.hash = `#profile/${row.volunteerId}`;
    } else if (row.applicationId) {
      window.location.hash = `#application/${row.applicationId}`;
    }
  };

  async function deleteRow(row) {
    try {
      await apiClient.delete(row.volunteerId ? `/volunteers/${row.volunteerId}` : `/applications/${row.applicationId}`);
      setConfirmKey(null);
      setMenuKey(null);
      setReload(value => value + 1);
    } catch {
      setError('Kayıt silinemedi.');
      setConfirmKey(null);
    }
  }

  // Açık işlem menüsü dışarı tıklanınca veya Esc ile kapanır.
  useEffect(() => {
    if (!menuKey) return undefined;
    const close = () => { setMenuKey(null); setConfirmKey(null); };
    const onKey = event => { if (event.key === 'Escape') close(); };
    document.addEventListener('click', close);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('click', close);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [menuKey]);

  const firstItem = total ? (page - 1) * PAGE_SIZE + 1 : 0;
  const lastItem = Math.min(page * PAGE_SIZE, total);

  return (
    <StkLayout activePage="volunteers" title="Gönüllü Listesi">
      <div className="stk-page-head">
        <div>
          <h2>Gönüllü Listesi</h2>
          <p>Gönüllüleri ve başvuruları inceleyin, filtreleyin ve yönetin</p>
        </div>
        <a className="stk-btn" href="#data-entry"><StkIcon name="users" size={17} /> Yeni başvuru</a>
      </div>

      <div className="vl-tabs" role="tablist" aria-label="Durum">
        {STATUS_TABS.map(tab => (
          <button
            key={tab.label}
            type="button"
            role="tab"
            aria-selected={status === tab.value}
            className={status === tab.value ? 'is-active' : ''}
            onClick={() => { setStatus(tab.value); setPage(1); }}
          >
            {tab.label}
            {counts[tab.value] != null && <span className="vl-tabs__count">{counts[tab.value]}</span>}
          </button>
        ))}
      </div>

      <div className="vl-toolbar">
        <label className="vl-search">
          <StkIcon name="search" size={17} />
          <span className="stk-sr">Gönüllü ara</span>
          <input value={searchInput} onChange={event => setSearchInput(event.target.value)} placeholder="Ad, eğitim veya durum ara" />
          {searchInput && (
            <button type="button" className="vl-search__clear" aria-label="Aramayı temizle" onClick={() => setSearchInput('')}>
              <StkIcon name="x" size={15} />
            </button>
          )}
        </label>
        <label className="stk-sr" htmlFor="vl-sort">Sıralama</label>
        <select id="vl-sort" className="stk-select" value={sort} onChange={event => setSort(event.target.value)}>
          {SORT_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
        <button type="button" className={`stk-btn stk-btn--ghost${showFilters ? ' is-pressed' : ''}`} aria-expanded={showFilters} onClick={() => setShowFilters(open => !open)}>
          <StkIcon name="settings" size={17} /> Filtre
          {activeFilterCount > 0 && <span className="vl-filter-count">{activeFilterCount}</span>}
        </button>
      </div>

      {showFilters && (
        <section className="stk-card vl-filters" aria-label="Filtreler">
          <div className="vl-filters__grid">
            <div className="vl-field">
              <label htmlFor="vl-education">Eğitim düzeyi</label>
              <select id="vl-education" className="stk-select" value={education} onChange={event => { setEducation(event.target.value); setPage(1); }}>
                <option value="">Tümü</option>
                {EDUCATION_OPTIONS.map(option => <option key={option} value={option}>{option}</option>)}
              </select>
            </div>
            <div className="vl-field">
              <label htmlFor="vl-start">Başlangıç tarihi</label>
              <input id="vl-start" type="date" className="stk-input" value={startDate} max={endDate || undefined} onChange={event => { setStartDate(event.target.value); setPage(1); }} />
            </div>
            <div className="vl-field">
              <label htmlFor="vl-end">Bitiş tarihi</label>
              <input id="vl-end" type="date" className="stk-input" value={endDate} min={startDate || undefined} onChange={event => { setEndDate(event.target.value); setPage(1); }} />
            </div>
            <div className="vl-filters__actions">
              <button type="button" className="stk-btn stk-btn--ghost" onClick={clearFilters}>Temizle</button>
            </div>
          </div>
        </section>
      )}

      {error && (
        <div className="stk-alert" role="alert">
          <StkIcon name="info" size={18} />
          <span style={{ flex: 1 }}>{error}</span>
          <button type="button" className="stk-btn stk-btn--ghost" onClick={() => setReload(value => value + 1)}>Tekrar dene</button>
        </div>
      )}

      <section className="stk-card vl-card">
        <div className="stk-table-wrap">
          <table className="stk-table vl-table">
            <thead>
              <tr>
                <th scope="col">Gönüllü</th>
                <th scope="col">Kayıt tarihi</th>
                <th scope="col">Eğitim düzeyi</th>
                <th scope="col">Durum</th>
                <th scope="col"><span className="stk-sr">İşlemler</span></th>
              </tr>
            </thead>
            <tbody aria-busy={loading}>
              {loading && rows.length === 0 && Array.from({ length: 5 }, (_, index) => (
                <tr key={`skeleton-${index}`}>
                  <td colSpan={5}><div className="stk-skeleton" style={{ height: 36 }} /></td>
                </tr>
              ))}
              {sortedRows.map(row => {
                const badge = statusBadge(row.status);
                const code = row.volunteerId ? `#${String(row.volunteerId).padStart(5, '0')}` : `Başvuru #${row.applicationId}`;
                return (
                  <tr key={row.key} className={loading ? 'is-loading' : ''}>
                    <td>
                      <button type="button" className="vl-person" onClick={() => openDetails(row)}>
                        <span className="vl-avatar" style={{ background: avatarColor(row.name) }}>{initials(row.name)}</span>
                        <span><strong>{row.name}</strong><small>{code}</small></span>
                      </button>
                    </td>
                    <td className="vl-muted">{formatDate(row.date)}</td>
                    <td>{row.education || '—'}</td>
                    <td><span className={badge.className}>{badge.label}</span></td>
                    <td className="vl-actions">
                      <div className="vl-menu" onClick={event => event.stopPropagation()}>
                        <button
                          type="button"
                          className="stk-icon-btn"
                          aria-label={`${row.name} için işlemler`}
                          aria-haspopup="menu"
                          aria-expanded={menuKey === row.key}
                          onClick={event => {
                            // Menü tablo kaydırma alanında kesilmesin diye ekrana sabitlenir; alta sığmazsa yukarı açılır.
                            const rect = event.currentTarget.getBoundingClientRect();
                            const openUp = window.innerHeight - rect.bottom < 150;
                            setMenuPos(openUp ? { bottom: window.innerHeight - rect.top + 6, right: window.innerWidth - rect.right } : { top: rect.bottom + 6, right: window.innerWidth - rect.right });
                            setMenuKey(current => (current === row.key ? null : row.key));
                            setConfirmKey(null);
                          }}
                        >
                          <span className="vl-dots" aria-hidden="true">⋯</span>
                        </button>
                        {menuKey === row.key && (
                          <div className="vl-menu__panel" role="menu" style={menuPos || undefined}>
                            {confirmKey === row.key ? (
                              <div className="vl-menu__confirm">
                                <p>Bu kayıt kalıcı olarak silinsin mi?</p>
                                <div>
                                  <button type="button" className="vl-menu__danger-btn" onClick={() => deleteRow(row)}>Evet, sil</button>
                                  <button type="button" onClick={() => setConfirmKey(null)}>Vazgeç</button>
                                </div>
                              </div>
                            ) : (
                              <>
                                <button type="button" role="menuitem" onClick={() => openDetails(row)}>Detayları gör</button>
                                <button type="button" role="menuitem" className="is-danger" onClick={() => setConfirmKey(row.key)}>Sil</button>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {!loading && rows.length === 0 && !error && (
            <div className="vl-empty">
              <span className="stk-stat__icon"><StkIcon name="search" /></span>
              <h3>Gönüllü bulunamadı</h3>
              <p>Arama veya filtreleri değiştirerek tekrar deneyebilirsiniz.</p>
              <button type="button" className="stk-btn stk-btn--ghost" onClick={clearFilters}>Filtreleri temizle</button>
            </div>
          )}
        </div>

        <div className="vl-footer">
          <span className="vl-muted">{total ? `${firstItem}–${lastItem} / ${total} kayıt` : '0 kayıt'}</span>
          {totalPages > 1 && (
            <nav className="vl-pager" aria-label="Sayfalar">
              <button type="button" className="stk-icon-btn" aria-label="Önceki sayfa" disabled={page === 1} onClick={() => setPage(page - 1)}><StkIcon name="chevronLeft" size={18} /></button>
              {visiblePages(page, totalPages).map((item, index) => (item === '…'
                ? <span key={`gap-${index}`} className="vl-muted">…</span>
                : <button type="button" key={item} className={`vl-page${item === page ? ' is-active' : ''}`} aria-current={item === page ? 'page' : undefined} onClick={() => setPage(item)}>{item}</button>))}
              <button type="button" className="stk-icon-btn" aria-label="Sonraki sayfa" disabled={page === totalPages} onClick={() => setPage(page + 1)}><StkIcon name="chevronRight" size={18} /></button>
            </nav>
          )}
        </div>
      </section>
    </StkLayout>
  );
}
