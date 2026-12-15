import { useCallback, useEffect, useState } from 'react';
import Sidebar from '../../components/Sidebar';
import Navbar from '../../components/Navbar';
import { apiClient } from '../../services/client';
import './coordinator.css';

export const errorMessage = (error, fallback = 'İşlem tamamlanamadı.') => error?.response?.data?.error?.message || fallback;
export const formatDate = value => value ? new Date(value).toLocaleDateString('tr-TR') : '—';
export const formatDateTime = value => value ? new Date(value).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' }) : '—';
export const initials = name => String(name || '?').trim().split(/\s+/).map(part => part[0]).slice(0, 2).join('').toLocaleUpperCase('tr-TR');

export function useApi(path, params) {
  const query = JSON.stringify(params || {});
  const [state, setState] = useState({ data: null, error: '', loading: true });
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    setState(current => ({ ...current, error: '', loading: true }));
    apiClient.get(path, { params: JSON.parse(query) })
      .then(response => { if (active) setState({ data: response.data.data, error: '', loading: false }); })
      .catch(error => { if (active) setState(current => ({ ...current, error: errorMessage(error, 'Veriler yüklenemedi.'), loading: false })); });
    return () => { active = false; };
  }, [path, query, revision]);
  const reload = useCallback(() => setRevision(value => value + 1), []);
  return { ...state, reload };
}

export function useDebounced(value, delay = 300) {
  const [result, setResult] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setResult(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return result;
}

export function Page({ title, subtitle, actions, children }) {
  return <div className="coord-layout"><Sidebar /><div className="coord-content"><Navbar />
    <main className="coord-main">
      <header className="coord-head"><div><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>{actions && <div className="coord-actions">{actions}</div>}</header>
      {children}
    </main>
  </div></div>;
}

export function Card({ title, subtitle, action, children, flush }) {
  return <section className={`coord-card${flush ? ' is-flush' : ''}`}>
    {title && <header><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>{action}</header>}
    {children}
  </section>;
}

export function Stats({ items }) {
  return <dl className="coord-stats">{items.map(({ label, value, note }) => <div key={label}><dt>{label}</dt><dd>{value ?? '—'}</dd>{note && <small>{note}</small>}</div>)}</dl>;
}

export function Status({ loading, error, empty, onRetry }) {
  if (error) return <div className="coord-message is-error" role="alert">{error} {onRetry && <button type="button" onClick={onRetry}>Tekrar dene</button>}</div>;
  if (loading) return <p className="coord-message" role="status">Yükleniyor…</p>;
  if (empty) return <p className="coord-message">{empty}</p>;
  return null;
}

export function Badge({ tone = 'neutral', children }) { return <span className={`coord-badge is-${tone}`}>{children}</span>; }
export function Person({ name, note, href }) {
  return <span className="coord-person"><span className="coord-avatar" aria-hidden="true">{initials(name)}</span><span>{href ? <a href={href}>{name}</a> : <strong>{name}</strong>}{note && <small>{note}</small>}</span></span>;
}

export function Bars({ items, empty = 'Kayıt yok.' }) {
  if (!items.length) return <p className="coord-message">{empty}</p>;
  const max = Math.max(1, ...items.map(item => item.value));
  return <ul className="coord-bars">{items.map(item => <li key={item.label}><span title={item.label}>{item.label}</span><i><b style={{ width: `${item.value / max * 100}%` }} /></i><strong>{item.value}</strong></li>)}</ul>;
}

export function Tabs({ items, value, onChange }) {
  return <div className="coord-tabs">{items.map(item => <button type="button" key={item.id} aria-pressed={value === item.id} onClick={() => onChange(item.id)}>{item.label}{item.count !== undefined && <span>{item.count}</span>}</button>)}</div>;
}

export function Pager({ pagination, onPage }) {
  if (!pagination) return null;
  const pages = Math.max(1, pagination.totalPages);
  return <footer className="coord-pager"><span>{pagination.total} kayıt</span>
    <button type="button" disabled={pagination.page <= 1} onClick={() => onPage(pagination.page - 1)} aria-label="Önceki sayfa">‹</button>
    <span>{pagination.page} / {pages}</span>
    <button type="button" disabled={pagination.page >= pages} onClick={() => onPage(pagination.page + 1)} aria-label="Sonraki sayfa">›</button>
  </footer>;
}
