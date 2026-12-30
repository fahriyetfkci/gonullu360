import React, { useEffect, useState } from 'react';
import G360PageShell from '../components/G360PageShell';
import { getProvinceDashboard, getStoredUser, getVolunteers } from '../services/api';
import './VolunteerSearchPage.css';

const PAGE_SIZE = 20;
const STATUS_OPTIONS = [
  { value: '', label: 'Tümü' },
  { value: 'Aktif Gönüllü', label: 'Aktif' },
  { value: 'Pasif Gönüllü', label: 'Pasif' },
];

const initials = (name = '') => name.split(' ').filter(Boolean).slice(0, 2).map(part => part[0]).join('').toLocaleUpperCase('tr-TR');
const formatDate = (value) => {
  if (!value) return '—';
  const [year, month, day] = String(value).slice(0, 10).split('-');
  return year && month && day ? `${day}.${month}.${year}` : String(value);
};

export default function VolunteerSearchPage() {
  const sessionUser = getStoredUser() || {};
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [retryKey, setRetryKey] = useState(0);
  const [results, setResults] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [scopeName, setScopeName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [dashboard, setDashboard] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      const next = search.trim();
      setDebouncedSearch(next);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let active = true;
    getProvinceDashboard()
      .then(data => { if (active) setDashboard(data); })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const query = debouncedSearch.trim();
    if (query.length < 2) {
      setResults([]);
      setTotal(0);
      setTotalPages(1);
      setError('');
      setLoading(false);
      return undefined;
    }

    let active = true;
    setLoading(true);
    setError('');
    getVolunteers({
      search: query,
      status: statusFilter,
      page,
      limit: PAGE_SIZE,
      sortField: 'fullName',
      sortDirection: 'asc',
    })
      .then(data => {
        if (!active) return;
        setResults(data?.volunteers || []);
        setTotal(Number(data?.pagination?.total || 0));
        setTotalPages(Math.max(1, Number(data?.pagination?.totalPages || 1)));
        setScopeName(data?.scope?.provinceName || '');
      })
      .catch(() => {
        if (!active) return;
        setResults([]);
        setTotal(0);
        setTotalPages(1);
        setError('Gönüllü arama sonuçları yüklenemedi. Lütfen tekrar deneyin.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [debouncedSearch, statusFilter, page, retryKey]);

  const openProfile = (volunteer) => {
    localStorage.setItem('selectedVolunteerId', String(volunteer.id));
  };

  const scopeLabel = scopeName || sessionUser.provinceName || 'İl';
  const hasQuery = debouncedSearch.trim().length >= 2;
  const volunteers = dashboard?.volunteers || {};

  return (
    <G360PageShell
      title="Gönüllü Ara"
      subtitle={`${scopeLabel} ilindeki gönüllülerde ada, e-postaya veya gönüllü numarasına göre arayın`}
    >
      <div className="g360-stat-grid">
        <div className="g360-stat"><small>Kapsam</small><strong>{scopeLabel}</strong></div>
        <div className="g360-stat"><small>Toplam gönüllü</small><strong>{volunteers.total ?? '—'}</strong></div>
        <div className="g360-stat"><small>Aktif gönüllü</small><strong>{volunteers.active ?? '—'}</strong></div>
        <div className="g360-stat"><small>Pasif gönüllü</small><strong>{volunteers.passive ?? '—'}</strong></div>
      </div>

      <section className="g360-card vs-search-card">
        <label className="vs-search-field">
          <span className="vs-search-icon" aria-hidden="true">🔍</span>
          <input
            type="search"
            className="g360-input"
            aria-label="Gönüllü ara"
            placeholder="Gönüllünün adını, e-postasını veya gönüllü numarasını yazın"
            value={search}
            onChange={event => setSearch(event.target.value)}
            autoFocus
          />
        </label>
        <div className="g360-chips vs-status-chips" role="group" aria-label="Gönüllü durumu">
          {STATUS_OPTIONS.map(option => (
            <button
              key={option.value || 'all'}
              type="button"
              className={`g360-chip ${statusFilter === option.value ? 'active' : ''}`}
              onClick={() => { setStatusFilter(option.value); setPage(1); }}
            >
              {option.label}
            </button>
          ))}
        </div>
      </section>

      <section className="g360-card vs-results-card">
        <div className="g360-card-head">
          <div>
            <h2>Arama Sonuçları</h2>
            <p className="g360-card-sub">
              {hasQuery
                ? `${total} sonuç bulundu${debouncedSearch.trim() ? ` · “${debouncedSearch.trim()}”` : ''}`
                : 'En az 2 karakter girerek aramaya başlayın.'}
            </p>
          </div>
        </div>

        {error && (
          <div className="g360-alert g360-alert--error" role="alert">
            {error}{' '}
            <button type="button" className="vs-retry" onClick={() => setRetryKey(value => value + 1)}>Tekrar Dene</button>
          </div>
        )}

        {!hasQuery && !error && (
          <div className="g360-empty">
            <strong>Gönüllü arayın</strong>
            Ada, e-posta adresine veya gönüllü numarasına göre arama yapabilirsiniz.
          </div>
        )}

        {hasQuery && loading && (
          <div className="g360-empty">Gönüllüler aranıyor…</div>
        )}

        {hasQuery && !loading && !error && results.length === 0 && (
          <div className="g360-empty">
            <strong>Sonuç bulunamadı</strong>
            “{debouncedSearch.trim()}” için {scopeLabel} ilinde gönüllü bulunamadı.
          </div>
        )}

        {hasQuery && !loading && !error && results.length > 0 && (
          <div className="g360-table-wrap">
            <table className="g360-table vs-results-table">
              <thead>
                <tr>
                  <th>Gönüllü</th>
                  <th>İl</th>
                  <th>Eğitim</th>
                  <th>Yaş</th>
                  <th>Kayıt Tarihi</th>
                  <th>Durum</th>
                  <th><span hidden>İşlem</span></th>
                </tr>
              </thead>
              <tbody>
                {results.map(volunteer => {
                  const isActive = Number(volunteer.active) === 1 || volunteer.active === true;
                  return (
                    <tr key={volunteer.id}>
                      <td data-label="Gönüllü">
                        <div className="vs-person">
                          <span className="vs-avatar" aria-hidden="true">{initials(volunteer.name)}</span>
                          <span>
                            <a className="vs-name-link" href={`#profile/${volunteer.id}`} onClick={() => openProfile(volunteer)}><strong>{volunteer.name}</strong></a>
                            <small>{volunteer.volunteerCode || `#${String(volunteer.id).padStart(5, '0')}`}</small>
                          </span>
                        </div>
                      </td>
                      <td data-label="İl">{volunteer.city || scopeLabel || '—'}</td>
                      <td data-label="Eğitim">{volunteer.education || '—'}</td>
                      <td data-label="Yaş">{volunteer.age ?? '—'}</td>
                      <td data-label="Kayıt Tarihi">{formatDate(volunteer.date || volunteer.createdAt)}</td>
                      <td data-label="Durum">
                        <span className={`g360-badge ${isActive ? 'g360-badge--success' : 'g360-badge--muted'}`}>
                          {isActive ? 'Aktif' : 'Pasif'}
                        </span>
                      </td>
                      <td data-label="" className="vs-result-action">
                        <a
                          className="g360-btn g360-btn--sm"
                          href={`#profile/${volunteer.id}`}
                          onClick={() => openProfile(volunteer)}
                          aria-label={`${volunteer.name} profilini aç`}
                        >
                          Profili Aç
                        </a>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {hasQuery && !loading && !error && totalPages > 1 && (
          <div className="g360-pagination">
            <span>{(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} / {total} kayıt</span>
            <div>
              <button type="button" className="g360-btn g360-btn--sm" disabled={page <= 1} onClick={() => setPage(value => Math.max(1, value - 1))}>‹ Önceki</button>
              <span>{page} / {totalPages}</span>
              <button type="button" className="g360-btn g360-btn--sm" disabled={page >= totalPages} onClick={() => setPage(value => Math.min(totalPages, value + 1))}>Sonraki ›</button>
            </div>
          </div>
        )}
      </section>
    </G360PageShell>
  );
}
