import { useMemo, useState } from 'react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { downloadCsv } from './csv';
import { groupByProvince, groupByRegion } from './turkey';
import DataTable from '../../components/DataTable';
import { Badge, Bars, Card, formatDate, Page, Person, Stats, Status, Tabs, useApi } from './ui';

const statuses = { SCHEDULED: ['Planlandı', 'info'], COMPLETED: ['Tamamlandı', 'success'], CANCELLED: ['İptal edildi', 'danger'] };
const periods = [['30', 'Son 30 gün'], ['90', 'Son 3 ay'], ['365', 'Son 12 ay'], ['year', 'Bu yıl'], ['all', 'Tüm zamanlar'], ['custom', 'Özel aralık']];
const isoDay = date => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

export function periodRange(period, custom, today = new Date()) {
  if (period === 'custom') return custom;
  if (period === 'year') return { startDate: `${today.getFullYear()}-01-01`, endDate: isoDay(today) };
  if (period === 'all') return { startDate: '2010-01-01', endDate: isoDay(today) };
  const start = new Date(today);
  start.setDate(start.getDate() - Number(period));
  return { startDate: isoDay(start), endDate: isoDay(today) };
}
const monthLabel = month => new Date(`${month}-15T00:00:00`).toLocaleDateString('tr-TR', { month: 'short', year: '2-digit' });
const percent = (part, whole) => whole ? `%${Math.round(part / whole * 100)}` : '—';
const number = value => Number(value || 0).toLocaleString('tr-TR');

export default function ReportsPage() {
  const [tab, setTab] = useState('general'), [period, setPeriod] = useState('365'), [custom, setCustom] = useState({ startDate: '', endDate: '' });
  const { data, loading, error, reload } = useApi('/coordination/report', periodRange(period, custom));
  const places = useMemo(() => groupByProvince(data?.cities), [data]);
  const regionRows = useMemo(() => groupByRegion(places), [places]);

  function exportReport() {
    const { totals } = data;
    downloadCsv('gonullu-raporu', [
      ['Dönem', `${formatDate(data.startDate)} - ${formatDate(data.endDate)}`], [],
      ['Toplam gönüllü', totals.volunteers], ['Aktif gönüllü', totals.active], ['Dönemde yeni', totals.newVolunteers],
      ['Tamamlanan etkinlik', totals.completedEvents], ['Katılım', totals.participations], ['Gönüllülük saati', totals.hours], [],
      ['Bölge', 'Gönüllü', 'Aktif', 'Katılım'], ...regionRows.map(row => [row.name, row.total, row.active, row.participations]), [],
      ['İl', 'Bölge', 'Gönüllü', 'Aktif', 'Katılım'], ...places.map(row => [row.name, row.region, row.total, row.active, row.participations]), [],
      ['Etkinlik', 'Tarih', 'Durum', 'Katılımcı', 'Kontenjan', 'Gönüllülük saati'], ...data.events.map(row => [row.name, formatDate(row.startsAt), statuses[row.status]?.[0] || row.status, row.participants, row.capacity, row.hours]), [],
      ['En aktif gönüllüler'], ['Ad Soyad', 'İl', 'Etkinlik', 'Saat'], ...data.topVolunteers.map(row => [row.name, row.city, row.events, row.hours]), [],
      [`Kopma riski (${data.atRisk.days} gündür katılmayan aktif gönüllüler)`, data.atRisk.total], ['Ad Soyad', 'İl', 'Son katılım'],
      ...data.atRisk.volunteers.map(row => [row.name, row.city, row.lastParticipation ? formatDate(row.lastParticipation) : 'Hiç katılmadı']),
    ]);
  }

  return <Page title="Raporlar" subtitle={data ? `${formatDate(data.startDate)} – ${formatDate(data.endDate)}` : 'Tüm kurum'} actions={<>
    <button type="button" className="coord-btn" disabled={!data} onClick={exportReport}>Excel (CSV) indir</button>
    <button type="button" className="coord-btn is-primary" disabled={!data} onClick={() => window.print()}>Yazdır / PDF</button>
  </>}>
    <div className="coord-filters">
      <select className="coord-input" aria-label="Dönem" value={period} onChange={event => setPeriod(event.target.value)}>{periods.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
      {period === 'custom' && <><input className="coord-input" type="date" aria-label="Başlangıç" value={custom.startDate} onChange={event => setCustom({ ...custom, startDate: event.target.value })} /><input className="coord-input" type="date" aria-label="Bitiş" value={custom.endDate} onChange={event => setCustom({ ...custom, endDate: event.target.value })} /></>}
    </div>
    <Tabs value={tab} onChange={setTab} items={[{ id: 'general', label: 'Genel' }, { id: 'regional', label: 'Bölgesel' }, { id: 'events', label: 'Etkinlik' }, { id: 'tracking', label: 'Gönüllü takibi' }]} />
    <Status loading={loading && !data} error={error} onRetry={reload} />
    {data && <>
      {tab === 'general' && <>
        <Stats items={[
          { label: 'Toplam gönüllü', value: data.totals.volunteers }, { label: 'Dönemde yeni', value: data.totals.newVolunteers },
          { label: 'Aktif oranı', value: percent(data.totals.active, data.totals.volunteers) }, { label: 'Tamamlanan etkinlik', value: data.totals.completedEvents },
          { label: 'Etkinlik katılımı', value: data.totals.participations }, { label: 'Gönüllülük saati', value: data.totals.hours, note: 'Katılım × etkinlik süresi' },
        ]} />
        <div className="coord-grid">
          <Card title="Aylık yeni gönüllü"><Chart data={data.monthly} field="volunteers" name="Yeni gönüllü" bar /></Card>
          <Card title="Aylık etkinlik katılımı"><Chart data={data.monthly} field="participations" name="Katılım" /></Card>
          <Card title="İllere göre gönüllü" subtitle="İlk 10 il"><Bars items={places.slice(0, 10).map(row => ({ label: row.name, value: row.total }))} /></Card>
          <Card title="Cinsiyet ve eğitim"><Bars items={data.genders.map(row => ({ label: row.label, value: row.count }))} /><hr style={{ border: 0, borderTop: '1px solid #e1e9e8', margin: '18px 0' }} /><Bars items={data.educations.map(row => ({ label: row.label, value: row.count })).sort((a, b) => b.value - a.value)} /></Card>
        </div>
      </>}
      {tab === 'regional' && <>
        <Card title="Bölgelere göre gönüllü ve katılım"><RegionChart rows={regionRows} /></Card>
        <Card title="Bölge karşılaştırması" flush><DataTable className="coord-table">
          <thead><tr><th>Bölge</th><th className="is-num">Gönüllü</th><th className="is-num">Aktif</th><th className="is-num">Aktif oranı</th><th className="is-num">Katılım</th></tr></thead>
          <tbody>{regionRows.map(row => <tr key={row.name}><td><strong>{row.name}</strong></td><td className="is-num">{number(row.total)}</td><td className="is-num">{number(row.active)}</td><td className="is-num">{percent(row.active, row.total)}</td><td className="is-num">{number(row.participations)}</td></tr>)}</tbody>
        </DataTable></Card>
      </>}
      {tab === 'events' && <Card title="Dönemdeki etkinlikler" flush>{data.events.length === 0 ? <Status empty="Bu dönemde etkinlik yok." /> : <DataTable className="coord-table">
        <thead><tr><th>Etkinlik</th><th>Tarih</th><th>Durum</th><th className="is-num">Katılımcı</th><th className="is-num">Doluluk</th><th className="is-num">Gönüllülük saati</th></tr></thead>
        <tbody>{data.events.map(row => <tr key={row.id}><td><strong>{row.name}</strong></td><td>{formatDate(row.startsAt)}</td><td><Badge tone={statuses[row.status]?.[1]}>{statuses[row.status]?.[0] || row.status}</Badge></td><td className="is-num">{row.participants}{row.capacity ? ` / ${row.capacity}` : ''}</td><td className="is-num">{percent(row.participants, row.capacity)}</td><td className="is-num">{row.status === 'COMPLETED' ? number(row.hours) : '—'}</td></tr>)}</tbody>
      </DataTable>}</Card>}
      {tab === 'tracking' && <div className="coord-grid">
        <Card title="En aktif gönüllüler" subtitle="Dönemde tamamlanan etkinliklerdeki gönüllülük saatine göre" flush>{data.topVolunteers.length === 0 ? <Status empty="Bu dönemde tamamlanan etkinliğe katılım yok." /> : <DataTable className="coord-table">
          <thead><tr><th>#</th><th>Gönüllü</th><th>İl</th><th className="is-num">Etkinlik</th><th className="is-num">Saat</th></tr></thead>
          <tbody>{data.topVolunteers.map((row, index) => <tr key={row.id}><td>{index + 1}</td><td><Person name={row.name} href={`#profile/${row.id}`} /></td><td>{row.city}</td><td className="is-num">{row.events}</td><td className="is-num"><strong>{number(row.hours)}</strong></td></tr>)}</tbody>
        </DataTable>}</Card>
        <Card title="Kopma riski" subtitle={`Aktif görünen ama ${data.atRisk.days} gündür tamamlanan bir etkinliğe katılmayanlar`} flush>{data.atRisk.total === 0 ? <Status empty="Kopma riski taşıyan gönüllü yok." /> : <>
          <DataTable className="coord-table">
            <thead><tr><th>Gönüllü</th><th>İl</th><th>Son katılım</th></tr></thead>
            <tbody>{data.atRisk.volunteers.map(row => <tr key={row.id}><td><Person name={row.name} href={`#profile/${row.id}`} /></td><td>{row.city}</td><td>{row.lastParticipation ? formatDate(row.lastParticipation) : 'Hiç katılmadı'}</td></tr>)}</tbody>
          </DataTable>
          {data.atRisk.total > data.atRisk.volunteers.length && <p className="coord-message">ve {number(data.atRisk.total - data.atRisk.volunteers.length)} gönüllü daha. Bu kişilere Mesajlar sayfasından hatırlatma gönderebilirsiniz.</p>}
        </>}</Card>
      </div>}
    </>}
  </Page>;
}

function RegionChart({ rows }) {
  const data = rows.map(row => ({ name: row.name, Gönüllü: row.total, Katılım: row.participations }));
  return <ResponsiveContainer width="100%" height={260}><BarChart data={data}>
    <CartesianGrid vertical={false} stroke="#e1e9e8" />
    <XAxis dataKey="name" tickLine={false} axisLine={false} fontSize={12} interval={0} tickFormatter={name => name.replace('Anadolu', 'And.')} />
    <YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={12} width={36} />
    <Tooltip /><Legend iconType="square" wrapperStyle={{ fontSize: 12 }} />
    <Bar isAnimationActive={false} dataKey="Gönüllü" fill="#0f9b8e" radius={[4, 4, 0, 0]} maxBarSize={24} />
    <Bar isAnimationActive={false} dataKey="Katılım" fill="#7fc200" radius={[4, 4, 0, 0]} maxBarSize={24} />
  </BarChart></ResponsiveContainer>;
}

function Chart({ data, field, name, bar }) {
  const axes = [<CartesianGrid key="grid" vertical={false} stroke="#e1e9e8" />, <XAxis key="x" dataKey="month" tickFormatter={monthLabel} tickLine={false} axisLine={false} fontSize={12} minTickGap={12} />, <YAxis key="y" allowDecimals={false} tickLine={false} axisLine={false} fontSize={12} width={32} />, <Tooltip key="tip" labelFormatter={monthLabel} />];
  return <ResponsiveContainer width="100%" height={240}>{bar
    ? <BarChart data={data}>{axes}<Bar isAnimationActive={false} dataKey={field} name={name} fill="#0f9b8e" radius={[4, 4, 0, 0]} maxBarSize={28} /></BarChart>
    : <AreaChart data={data}>{axes}<Area isAnimationActive={false} dataKey={field} name={name} stroke="#0f9b8e" strokeWidth={2} fill="#0f9b8e" fillOpacity={0.12} /></AreaChart>}</ResponsiveContainer>;
}
