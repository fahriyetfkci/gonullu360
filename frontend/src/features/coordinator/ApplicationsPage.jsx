import { useEffect, useState } from 'react';
import { updateApplicationStatus } from '../../services/api';
import DataTable from '../../components/DataTable';
import { Badge, Card, errorMessage, formatDateTime, Page, Pager, Person, Status, Tabs, useApi, useDebounced } from './ui';

const tones = { 'İşlem Bekliyor': 'info', 'İncelemede': 'warning', 'Reddedildi': 'danger' };
const tabs = [['İşlem Bekliyor', 'Yeni'], ['İncelemede', 'İncelemede'], ['Reddedildi', 'Reddedilen'], ['', 'Tümü']];

export default function ApplicationsPage() {
  const [status, setStatus] = useState('İşlem Bekliyor'), [search, setSearch] = useState(''), [page, setPage] = useState(1);
  const [busy, setBusy] = useState(null), [actionError, setActionError] = useState(''), [message, setMessage] = useState('');
  const query = useDebounced(search);
  const { data, loading, error, reload } = useApi('/applications', { status, search: query, page, limit: 20 });
  useEffect(() => { setPage(1); }, [query, status]);
  const counts = data?.counts || {};
  const all = Object.values(counts).reduce((sum, count) => sum + count, 0);

  async function change(row, next) {
    setBusy(row.id); setActionError(''); setMessage('');
    try {
      await updateApplicationStatus(row.id, next);
      setMessage(next === 'Aktif Gönüllü' ? `${row.name} gönüllü listesine eklendi.` : `${row.name}: ${next}`);
      if (data.applications.length === 1 && page > 1) setPage(page - 1); else reload();
    } catch (err) { setActionError(errorMessage(err, 'Başvuru güncellenemedi.')); }
    finally { setBusy(null); }
  }

  return <Page title="Başvurular" subtitle="Onaylanan başvurular otomatik olarak gönüllü listesine eklenir" actions={<a className="coord-btn is-primary" href="#data-entry">Yeni başvuru</a>}>
    <Tabs value={status} onChange={setStatus} items={tabs.map(([id, label]) => ({ id, label, count: id ? counts[id] || 0 : all }))} />
    <div className="coord-filters"><input className="coord-input" type="search" aria-label="Başvuran adı" placeholder="Ada göre ara" value={search} onChange={event => setSearch(event.target.value)} /></div>
    <Status error={actionError} />{message && <p className="coord-message is-success" role="status">{message}</p>}
    <Card flush><Status loading={loading && !data} error={error} onRetry={reload} empty={data && !data.applications.length && 'Bu durumda başvuru yok.'} />
      {data?.applications.length > 0 && <DataTable className="coord-table">
        <thead><tr><th>Başvuran</th><th>Telefon</th><th>İl</th><th>Eğitim</th><th>Başvuru tarihi</th><th>Durum</th><th><span hidden>İşlemler</span></th></tr></thead>
        <tbody>{data.applications.map(row => <tr key={row.id}>
          <td><Person name={row.name} note={`#${String(row.id).padStart(5, '0')}`} href={`#application/${row.id}`} /></td><td>{row.phone || '—'}</td><td>{row.city}</td><td>{row.education}</td><td>{formatDateTime(row.applicationDate)}</td><td><Badge tone={tones[row.status]}>{row.status}</Badge></td>
          <td><div className="coord-actions" style={{ flexWrap: 'nowrap' }}>
            {row.status === 'Reddedildi' ? <button type="button" className="coord-btn is-small" disabled={busy === row.id} onClick={() => change(row, 'İncelemede')}>Yeniden incele</button> : <>
              {row.status === 'İşlem Bekliyor' && <button type="button" className="coord-btn is-small" disabled={busy === row.id} onClick={() => change(row, 'İncelemede')}>İncele</button>}
              <button type="button" className="coord-btn is-small is-primary" disabled={busy === row.id} aria-label={`${row.name} onayla`} onClick={() => change(row, 'Aktif Gönüllü')}>Onayla</button>
              <button type="button" className="coord-btn is-small is-danger" disabled={busy === row.id} aria-label={`${row.name} reddet`} onClick={() => change(row, 'Reddedildi')}>Reddet</button>
            </>}
          </div></td>
        </tr>)}</tbody>
      </DataTable>}
      <Pager pagination={data?.pagination} onPage={setPage} />
    </Card>
  </Page>;
}
