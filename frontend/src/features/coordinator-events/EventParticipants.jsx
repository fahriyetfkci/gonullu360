import { useEffect, useRef, useState } from 'react';
import { apiClient } from '../../services/client';
import { getVolunteers } from '../../services/api';
import EventDetailsView from './EventDetailsView';

const byName = (a, b) => a.name.localeCompare(b.name, 'tr');

/** Etkinliğin ayrıntıları, katılımcıları ve isimle gönüllü ekleme penceresi. */
export default function EventParticipants({ event, when, onClose }) {
  const [participants, setParticipants] = useState([]), [listState, setListState] = useState('loading');
  const [query, setQuery] = useState(''), [results, setResults] = useState(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const dialog = useRef(null), input = useRef(null), close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const opener = document.activeElement;
    input.current?.focus({ preventScroll: true });
    const onKeyDown = key => {
      if (key.key === 'Escape') { close.current(); return; }
      if (key.key !== 'Tab') return;
      const focusable = [...dialog.current.querySelectorAll('a[href], button:not(:disabled), input:not(:disabled)')];
      const first = focusable[0], last = focusable[focusable.length - 1];
      if (key.shiftKey && document.activeElement === first) { key.preventDefault(); last.focus(); }
      else if (!key.shiftKey && document.activeElement === last) { key.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => { document.removeEventListener('keydown', onKeyDown); opener?.focus?.(); };
  }, []);

  // Katılımcı listesini döndüren uç her sunucu sürümünde yok (404). O durumda yalnızca bu pencerede eklenenler gösterilir.
  useEffect(() => {
    let active = true;
    apiClient.get(`/events/${event.id}/participants`)
      .then(response => { if (active) { setParticipants(response.data.data); setListState('ready'); } })
      .catch(err => { if (active) setListState(err.response?.status === 404 ? 'unsupported' : 'error'); });
    return () => { active = false; };
  }, [event.id]);

  useEffect(() => {
    const search = query.trim();
    if (search.length < 2) { setResults(null); return undefined; }
    let active = true;
    const timer = window.setTimeout(() => {
      getVolunteers({ search, limit: 6 })
        .then(result => { if (active) { setResults(result.volunteers); setError(''); } })
        .catch(() => { if (active) setError('Gönüllüler aranamadı.'); });
    }, 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, [query]);

  async function add(volunteer) {
    setBusy(true); setError('');
    try {
      await apiClient.post(`/events/${event.id}/participants`, { volunteerId: volunteer.id });
      setParticipants(list => (list.some(item => item.id === volunteer.id) ? list : [...list, volunteer].sort(byName)));
      setQuery('');
      input.current?.focus();
    } catch (err) { setError(err.response?.data?.error?.message || 'Katılımcı eklenemedi.'); }
    finally { setBusy(false); }
  }

  const added = new Set(participants.map(item => item.id));
  return <div className="cev-overlay" onMouseDown={mouse => { if (mouse.target === mouse.currentTarget) onClose(); }}>
    <div ref={dialog} className="cev-dialog" role="dialog" aria-modal="true" aria-labelledby="cev-dialog-title">
      <header><div><h3 id="cev-dialog-title">{event.name}</h3><p>{when.date}, {when.hours}</p></div>
        <button type="button" className="coord-btn is-small" aria-label="Pencereyi kapat" onClick={onClose}>✕</button></header>

      <EventDetailsView event={event} />

      <div className="cev-field">
        <label htmlFor="cev-volunteer">Eklenecek gönüllü</label>
        <input ref={input} id="cev-volunteer" className="coord-input" value={query} onChange={change => setQuery(change.target.value)} placeholder="En az 2 harf yazın" autoComplete="off" />
      </div>
      {results && <ul className="cev-results" aria-label="Arama sonuçları">
        {results.length === 0 && <li className="cev-muted">Eşleşen gönüllü yok.</li>}
        {results.map(item => <li key={item.id}><button type="button" disabled={busy || added.has(item.id)} onClick={() => add(item)}>
          <span><strong>{item.name}</strong><small>{item.city}</small></span> <em>{added.has(item.id) ? 'Katılımcı' : 'Ekle'}</em>
        </button></li>)}
      </ul>}
      {error && <div role="alert" className="coord-message is-error">{error}</div>}

      <h4>Katılımcılar{listState === 'ready' && ` (${participants.length}${event.capacity ? ` / ${event.capacity}` : ''})`}</h4>
      {listState === 'loading' && <p className="cev-muted">Katılımcılar yükleniyor...</p>}
      {listState === 'error' && <p className="cev-muted">Katılımcılar yüklenemedi.</p>}
      {listState === 'unsupported' && <p className="cev-muted">Daha önce eklenenler bu sürümde listelenemiyor. Şimdi ekledikleriniz aşağıda görünür ve kaydedilir.</p>}
      {listState === 'ready' && participants.length === 0 && <p className="cev-muted">Henüz katılımcı yok.</p>}
      <ul className="cev-people">{participants.map(item => <li key={item.id}><a href={`#profile/${item.id}`}>{item.name}</a><small>{item.city}</small></li>)}</ul>
    </div>
  </div>;
}
