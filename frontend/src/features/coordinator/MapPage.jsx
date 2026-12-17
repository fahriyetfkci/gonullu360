import { useMemo, useState } from 'react';
import { PROVINCE_SHAPES } from '../stk/turkeyShapes';
import { groupByProvince, groupByRegion, provinces } from './turkey';
import { Bars, Card, Page, Stats, Status, useApi } from './ui';

const WIDTH = 800, WEST = 25.6, EAST = 45, SOUTH = 35.7, NORTH = 42.2;
const HEIGHT = Math.round(WIDTH * (NORTH - SOUTH) / ((EAST - WEST) * Math.cos(39 * Math.PI / 180)));
const x = lng => (lng - WEST) / (EAST - WEST) * WIDTH;
const y = lat => (NORTH - lat) / (NORTH - SOUTH) * HEIGHT;
const path = rings => rings.map(ring => `M${ring.map(([lat, lng]) => `${x(lng).toFixed(1)},${y(lat).toFixed(1)}`).join('L')}Z`).join('');
// İl sınırları bir kez SVG yoluna çevrilir.
const shapes = new Map(Object.entries(PROVINCE_SHAPES).map(([name, rings]) => [name, path(rings)]));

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
            {provinces.map(({ name }) => {
              const count = values.get(name)?.[field] || 0;
              const select = () => setSelected(name);
              // Yoğunluk karekökle ölçeklenir; tek büyük il diğerlerini soldurmaz.
              const strength = count ? 0.18 + Math.sqrt(count / max) * 0.82 : 0;
              return <g key={name} role="button" tabIndex={0} aria-label={`${name}: ${count} gönüllü`} aria-pressed={selected === name} onClick={select} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); select(); } }}>
                <title>{`${name}: ${count} gönüllü`}</title>
                <path className={`province${selected === name ? ' on' : ''}`} d={shapes.get(name)} style={count ? { '--strength': strength } : undefined} data-empty={count ? undefined : ''} />
              </g>;
            })}
            {provinces.filter(({ name }) => labelled.has(name) || selected === name).map(({ name, lat, lng }) => <text key={name} x={x(lng)} y={y(lat) + 4}>{name}</text>)}
          </svg>
          <div className="coord-map-legend" aria-hidden="true"><span>Az</span><i /><span>Çok gönüllü</span></div>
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
