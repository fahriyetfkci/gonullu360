import { useEffect, useState } from 'react';
import DataTable from '../../components/DataTable';
import { apiClient } from '../../services/client';
import { downloadCsv } from './csv';
import { groupByProvince } from './turkey';
import { Badge, Card, errorMessage, formatDate, Page, Pager, Person, Stats, Status, useApi, useDebounced } from './ui';

const code = id => `#${String(id).padStart(5, '0')}`;
const emptyFilters = { city: '', gender: '', education: '', ageRange: '', active: '', sort: '' };

export function VolunteerDirectoryPage() {
  const [filters, setFilters] = useState(emptyFilters), [search, setSearch] = useState(''), [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false), [actionError, setActionError] = useState('');
  const query = useDebounced(search);
  const { data, loading, error, reload } = useApi('/volunteers', { ...filters, search: query, page, limit: 25 });
  useEffect(() => { setPage(1); }, [query]);
  const change = key => event => { setFilters({ ...filters, [key]: event.target.value }); setPage(1); };

  async function exportAll() {
    setExporting(true); setActionError('');
    try {
      const rows = [];
      for (let current = 1, pages = 1; current <= pages; current += 1) {
        const response = await apiClient.get('/volunteers', { params: { ...filters, search: query, page: current, limit: 100 } });
        rows.push(...response.data.data.volunteers);
        pages = response.data.data.pagination.totalPages;
      }
      downloadCsv('gonulluler', [['No', 'Ad Soyad', 'İl', 'Cinsiyet', 'Yaş', 'Eğitim', 'Telefon', 'E-posta', 'Kayıt', 'Katılım', 'Durum'],
        ...rows.map(row => [row.id, row.name, row.city, row.gender, row.age, row.education, row.phone, row.email, formatDate(row.date), row.eventCount, row.active ? 'Aktif' : 'Pasif'])]);
    } catch (err) { setActionError(errorMessage(err, 'Liste dışa aktarılamadı.')); }
    finally { setExporting(false); }
  }
  async function act(request) {
    setActionError('');
    try { await request(); reload(); } catch (err) { setActionError(errorMessage(err)); }
  }
  function remove(row) {
    if (window.confirm(`${row.name} kalıcı olarak silinsin mi? Profil, grup ve katılım kayıtları da silinir.`)) act(() => apiClient.delete(`/volunteers/${row.id}`));
  }

  return <Page title="Gönüllü Listesi" subtitle="Kurumdaki tüm gönüllüler" actions={<>
    <a className="coord-btn" href="#data-entry">İçe aktar</a>
    <button type="button" className="coord-btn" disabled={exporting || !data?.pagination.total} onClick={exportAll}>{exporting ? 'Hazırlanıyor…' : 'Excel (CSV)'}</button>
    <a className="coord-btn is-primary" href="#data-entry">Yeni gönüllü</a>
  </>}>
    <div className="coord-filters">
      <input className="coord-input" type="search" aria-label="Gönüllü adı" placeholder="Ada göre ara" value={search} onChange={event => setSearch(event.target.value)} />
      <select className="coord-input" aria-label="İl" value={filters.city} onChange={change('city')}><option value="">Tüm iller</option>{data?.filterOptions.cities.map(city => <option key={city}>{city}</option>)}</select>
      <select className="coord-input" aria-label="Cinsiyet" value={filters.gender} onChange={change('gender')}><option value="">Cinsiyet</option><option>Kadın</option><option>Erkek</option></select>
      <select className="coord-input" aria-label="Yaş aralığı" value={filters.ageRange} onChange={change('ageRange')}><option value="">Yaş aralığı</option>{['17-25', '26-35', '36-45', '46+'].map(range => <option key={range}>{range}</option>)}</select>
      <select className="coord-input" aria-label="Eğitim" value={filters.education} onChange={change('education')}><option value="">Eğitim</option>{data?.filterOptions.educations.map(item => <option key={item}>{item}</option>)}</select>
      <select className="coord-input" aria-label="Durum" value={filters.active} onChange={change('active')}><option value="">Durum</option><option value="true">Aktif</option><option value="false">Pasif</option></select>
      <select className="coord-input" aria-label="Sıralama" value={filters.sort} onChange={change('sort')}><option value="">Sırala: En yeni</option><option value="name">Sırala: A → Z</option><option value="participation">Sırala: Katılım</option><option value="youngest">Sırala: En genç</option></select>
    </div>
    <Status error={actionError} />
    <Card flush><Status loading={loading && !data} error={error} onRetry={reload} empty={data && !data.volunteers.length && 'Ölçütlere uyan gönüllü yok.'} />
      {data?.volunteers.length > 0 && <DataTable className="coord-table">
        <thead><tr><th>Gönüllü</th><th>Telefon</th><th>İl</th><th>Eğitim</th><th className="is-num">Yaş</th><th>Kayıt</th><th className="is-num">Katılım</th><th>Durum</th><th><span hidden>İşlemler</span></th></tr></thead>
        <tbody>{data.volunteers.map(row => <tr key={row.id}>
          <td><Person name={row.name} note={code(row.id)} href={`#profile/${row.id}`} /></td><td>{row.phone || '—'}</td><td>{row.city}</td><td>{row.education}</td><td className="is-num">{row.age}</td><td>{formatDate(row.date)}</td><td className="is-num">{row.eventCount}</td>
          <td><Badge tone={row.active ? 'success' : 'neutral'}>{row.active ? 'Aktif' : 'Pasif'}</Badge></td>
          <td><div className="coord-actions" style={{ flexWrap: 'nowrap' }}>
            <button type="button" className="coord-btn is-small" onClick={() => act(() => apiClient.put(`/volunteers/${row.id}`, { active: !row.active }))}>{row.active ? 'Pasife al' : 'Aktifleştir'}</button>
            <button type="button" className="coord-btn is-small is-danger" aria-label={`${row.name} sil`} onClick={() => remove(row)}>Sil</button>
          </div></td>
        </tr>)}</tbody>
      </DataTable>}
      <Pager pagination={data?.pagination} onPage={setPage} />
    </Card>
  </Page>;
}

export function VolunteerSearchPage() {
  const [text, setText] = useState('');
  const query = useDebounced(text.trim());
  const results = useApi('/volunteers', { search: query, limit: 20 });
  const report = useApi('/coordination/report');
  const top = groupByProvince(report.data?.cities)[0];
  const education = [...(report.data?.educations || [])].sort((a, b) => b.count - a.count)[0];
  return <Page title="Gönüllü Ara" subtitle="Ada göre tüm kurumda arayın">
    <div className="coord-search">
      <input className="coord-input" type="search" aria-label="Gönüllü ara" placeholder="Gönüllünün adını yazın" value={text} onChange={event => setText(event.target.value)} autoFocus />
      {query.length >= 2 && <Card flush><Status loading={results.loading} error={results.error} empty={results.data && !results.data.volunteers.length && `“${query}” için sonuç yok.`} />
        {!results.loading && results.data?.volunteers.length > 0 && <ul className="coord-list">{results.data.volunteers.map(row => <li key={row.id}><a href={`#profile/${row.id}`}><span className="is-grow"><strong>{row.name}</strong><small>{row.city} · {row.education} · {row.age} yaş</small></span><Badge tone={row.active ? 'success' : 'neutral'}>{row.active ? 'Aktif' : 'Pasif'}</Badge></a></li>)}</ul>}
        {!results.loading && results.data?.pagination.total > 20 && <p className="coord-message">İlk 20 sonuç gösteriliyor ({results.data.pagination.total} kayıt).</p>}
      </Card>}
    </div>
    <Status error={report.error} onRetry={report.reload} />
    <Stats items={[
      { label: 'Aktif gönüllü', value: report.data?.totals.active }, { label: 'En fazla gönüllü', value: top?.name, note: top && `${top.total} gönüllü` },
      { label: 'En yaygın eğitim düzeyi', value: education?.label, note: education && `${education.count} gönüllü` }, { label: 'Son 12 ayda yeni', value: report.data?.totals.newVolunteers },
    ]} />
  </Page>;
}
