import { useMemo, useState } from 'react';
import { groupByProvince, groupByRegion, landOutline, provinces, seaOutline } from './turkey';
import { Bars, Card, Page, Stats, Status, useApi } from './ui';

const WIDTH = 800, WEST = 25.6, EAST = 45, SOUTH = 35.7, NORTH = 42.2;
const HEIGHT = Math.round(WIDTH * (NORTH - SOUTH) / ((EAST - WEST) * Math.cos(39 * Math.PI / 180)));
const x = lng => (lng - WEST) / (EAST - WEST) * WIDTH;
const y = lat => (NORTH - lat) / (NORTH - SOUTH) * HEIGHT;
const points = outline => outline.map(([lat, lng]) => `${x(lng)},${y(lat)}`).join(' ');

export default function MapPage() {
  const { data, loading, error, reload } = useApi('/coordination/report');
  const [field, setField] = useState('total'), [selected, setSelected] = useState(null);
  const places = useMemo(() => groupByProvince(data?.cities), [data]);
  const values = new Map(places.map(place => [place.name, place]));
  const ranked = [...places].filter(place => place[field] > 0).sort((a, b) => b[field] - a[field]);
  const labelled = new Set(ranked.slice(0, 5).map(place => place.name));
  const max = ranked[0]?.[field] || 1;
  const unknown = places.filter(place => !place.province);
  const detail = selected && (values.get(selected) || { name: selected, total: 0, active: 0, participations: 0, region: provinces.find(item => item.name === selected).region });

  return <Page title="Gönüllü Haritası" subtitle="Türkiye geneli gönüllü dağılımı">
    <Status loading={loading && !data} error={error} onRetry={reload} />
    {data && <div className="coord-wide">
      <div className="coord-stack">
        <Card title="İllere göre dağılım" subtitle="Ayrıntı için bir il seçin" action={<select className="coord-input" aria-label="Gösterilen gönüllüler" value={field} onChange={event => setField(event.target.value)}><option value="total">Tüm gönüllüler</option><option value="active">Aktif gönüllüler</option></select>}>
          <svg className="coord-map" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="group" aria-label="Türkiye gönüllü haritası">
            <polygon className="land" points={points(landOutline)} /><polygon className="sea" points={points(seaOutline)} />
            {provinces.map(({ name, lat, lng }) => {
              const count = values.get(name)?.[field] || 0;
              const radius = count ? 5 + Math.sqrt(count / max) * 22 : 3;
              const select = () => setSelected(name);
              return <g key={name} role="button" tabIndex={0} aria-label={`${name}: ${count} gönüllü`} aria-pressed={selected === name} onClick={select} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); select(); } }}>
                <title>{`${name}: ${count} gönüllü`}</title>
                <circle cx={x(lng)} cy={y(lat)} r={Math.max(radius, 10)} fill="transparent" />
                <circle className={`dot${count ? ' has' : ''}${selected === name ? ' on' : ''}`} cx={x(lng)} cy={y(lat)} r={radius} />
                {(labelled.has(name) || selected === name) && <text x={x(lng)} y={y(lat) + radius + 13}>{name}</text>}
              </g>;
            })}
          </svg>
          <p className="coord-message" style={{ padding: '8px 0 0' }}>{ranked.filter(place => place.province).length} ilde gönüllü var.{unknown.length > 0 && ` İl olarak tanınmayan kayıtlar: ${unknown.map(place => `${place.name} (${place.total})`).join(', ')}.`}</p>
        </Card>
        {detail && <Card title={detail.name} subtitle={`${detail.region} Bölgesi`}><Stats items={[{ label: 'Gönüllü', value: detail.total }, { label: 'Aktif', value: detail.active }, { label: 'Son 12 ay katılım', value: detail.participations }]} /></Card>}
      </div>
      <div className="coord-stack">
        <Card title="İl sıralaması" subtitle="En çok gönüllüsü olan iller"><Bars items={ranked.slice(0, 12).map(place => ({ label: place.name, value: place[field] }))} /></Card>
        <Card title="Bölgeler"><Bars items={groupByRegion(places).map(region => ({ label: region.name, value: region[field] }))} /></Card>
      </div>
    </div>}
  </Page>;
}
