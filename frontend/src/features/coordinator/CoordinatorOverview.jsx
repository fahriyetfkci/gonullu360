import { Card, Status, useApi } from './ui';

/** Koordinatör anasayfasının üstündeki hızlı işlemler, bekleyen işler ve yaklaşan etkinlikler. */
export default function CoordinatorOverview() {
  const { data, loading, error, reload } = useApi('/coordination/summary');
  return <div className="coord-main" style={{ padding: 0, marginBottom: 24 }}>
    <div className="coord-actions"><a className="coord-btn" href="#data-entry">Gönüllü ekle</a><a className="coord-btn" href="#events">Etkinlik oluştur</a><a className="coord-btn" href="#messages">Bildirim gönder</a><a className="coord-btn" href="#reports">Raporlar</a></div>
    <Status loading={loading && !data} error={error} onRetry={reload} />
    {data?.upcoming && <div className="coord-grid">
      <Card title="Bekleyen İşler"><ul className="coord-list">
        <li><a href="#applications"><span className="is-grow">Yeni başvuru</span><strong>{data.newApplications}</strong></a></li>
        <li><a href="#applications"><span className="is-grow">İncelemedeki başvuru</span><strong>{data.reviewing}</strong></a></li>
        <li><a href="#events"><span className="is-grow">Tarihi geçmiş, tamamlanmamış etkinlik</span><strong>{data.pastScheduled}</strong></a></li>
        <li><a href="#events"><span className="is-grow">Yaklaşan etkinlik</span><strong>{data.upcomingCount}</strong></a></li>
      </ul></Card>
      <Card title="Yaklaşan Etkinlikler">{data.upcoming.length === 0 ? <Status empty="Planlanmış etkinlik yok." /> : <ul className="coord-list">{data.upcoming.map(event => {
        const date = new Date(event.startsAt);
        return <li key={event.id}><a href="#events"><span className="coord-date"><b>{date.getDate()}</b>{date.toLocaleDateString('tr-TR', { month: 'short' })}</span><span className="is-grow"><strong>{event.name}</strong><small>{event.type === 'ONLINE' ? 'Online' : event.address} · {date.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })} · {event.participants}{event.capacity ? `/${event.capacity}` : ''} kayıt</small></span></a></li>;
      })}</ul>}</Card>
    </div>}
  </div>;
}
