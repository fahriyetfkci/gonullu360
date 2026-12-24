import { useEffect, useMemo, useState } from 'react';
import StkLayout from '../features/stk/StkLayout';
import StkIcon from '../features/stk/StkIcon';
import { getAllVolunteers } from '../features/stk/stkApi';
import { PROVINCES, REGIONS, findProvince } from '../features/stk/turkey';
import { MAP_VIEWBOX, PROVINCE_SHAPES } from '../features/stk/stkMapShapes';
import './VolunteerMapPage.css';

const STATUS_OPTIONS = [
  { value: 'all', label: 'Tüm durumlar' },
  { value: 'active', label: 'Aktif' },
  { value: 'passive', label: 'Pasif' },
];
const GENDER_OPTIONS = [
  { value: 'all', label: 'Tüm cinsiyetler' },
  { value: 'Kadın', label: 'Kadın' },
  { value: 'Erkek', label: 'Erkek' },
];
// Yaş grupları backend'deki ageRange değerleriyle aynıdır.
const AGE_GROUPS = [
  { value: 'all', label: 'Tüm yaşlar' },
  { value: '17-25', label: '17–25', min: 17, max: 25 },
  { value: '26-35', label: '26–35', min: 26, max: 35 },
  { value: '36-45', label: '36–45', min: 36, max: 45 },
  { value: '46+', label: '46 ve üzeri', min: 46, max: Infinity },
];
const CLASS_COUNT = 5;

const isActive = volunteer => Number(volunteer.active) === 1 || volunteer.active === true;
const formatNumber = value => new Intl.NumberFormat('tr-TR').format(value);
const interestsOf = volunteer => (Array.isArray(volunteer.interests) ? volunteer.interests.map(String) : []);

function ageGroupLabel(age) {
  const group = AGE_GROUPS.find(item => item.min !== undefined && age >= item.min && age <= item.max);
  return group ? group.label : '—';
}

function initials(name = '') {
  return name.trim().split(/\s+/).slice(0, 2).map(part => part.charAt(0).toLocaleUpperCase('tr-TR')).join('');
}

// /api/volunteers/map endpoint'inin vereceği sonucu tarayıcıda üretir:
// il başına yalnızca toplam ve aktif sayısı (adres veya kişisel bilgi içermez).
// Backend'e endpoint eklendiğinde bu hesaplama sunucuya taşınabilir.
function aggregateByProvince(volunteers) {
  const byProvince = new Map();
  let unmatched = 0;
  volunteers.forEach(volunteer => {
    const province = findProvince(volunteer.city);
    if (!province) { unmatched += 1; return; }
    if (!byProvince.has(province.key)) byProvince.set(province.key, { province, total: 0, active: 0, volunteers: [] });
    const entry = byProvince.get(province.key);
    entry.total += 1;
    if (isActive(volunteer)) entry.active += 1;
    entry.volunteers.push(volunteer);
  });
  return { byProvince, unmatched };
}

// Renk sınıfları: en yüksek il değerine göre eşit aralıklı en fazla 5 sınıf.
function buildClasses(max) {
  if (!max) return [];
  const step = Math.max(1, Math.ceil(max / CLASS_COUNT));
  const classes = [];
  for (let index = 0; index < CLASS_COUNT; index += 1) {
    const from = index * step + 1;
    if (from > max) break;
    classes.push({ index: index + 1, from, to: Math.min((index + 1) * step, max) });
  }
  return classes;
}

const classOf = (count, classes) => (count ? (classes.find(item => count <= item.to)?.index || classes.length) : 0);

export default function VolunteerMapPage() {
  const [volunteers, setVolunteers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [filters, setFilters] = useState({ status: 'all', gender: 'all', age: 'all', interest: 'all' });
  const [selectedKey, setSelectedKey] = useState(null);
  const [hoverKey, setHoverKey] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    getAllVolunteers()
      .then(list => { if (active) setVolunteers(list); })
      .catch(() => { if (active) setError('Gönüllü verileri yüklenemedi. Bağlantınızı kontrol edip tekrar deneyin.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [reloadKey]);

  // İlgi alanı seçenekleri veriden çıkarılır; liste endpoint'i ilgi alanı göndermiyorsa filtre pasif kalır.
  const interestOptions = useMemo(() => [...new Set(volunteers.flatMap(interestsOf))].sort((a, b) => a.localeCompare(b, 'tr')), [volunteers]);

  const filtered = useMemo(() => {
    const ageGroup = AGE_GROUPS.find(item => item.value === filters.age);
    return volunteers.filter(item => {
      if (filters.status === 'active' && !isActive(item)) return false;
      if (filters.status === 'passive' && isActive(item)) return false;
      if (filters.gender !== 'all' && item.gender !== filters.gender) return false;
      if (ageGroup?.min !== undefined) {
        const age = Number(item.age);
        if (!(age >= ageGroup.min && age <= ageGroup.max)) return false;
      }
      if (filters.interest !== 'all' && !interestsOf(item).includes(filters.interest)) return false;
      return true;
    });
  }, [volunteers, filters]);

  const { byProvince, unmatched } = useMemo(() => aggregateByProvince(filtered), [filtered]);

  const ranking = useMemo(() => [...byProvince.values()]
    .sort((a, b) => b.total - a.total || a.province.name.localeCompare(b.province.name, 'tr')), [byProvince]);

  const regions = useMemo(() => Object.entries(REGIONS).map(([code, name]) => {
    const entries = [...byProvince.values()].filter(entry => entry.province.region === code);
    return {
      code, name, provinceCount: entries.length,
      total: entries.reduce((sum, entry) => sum + entry.total, 0),
      active: entries.reduce((sum, entry) => sum + entry.active, 0),
    };
  }).sort((a, b) => b.total - a.total), [byProvince]);

  const maxCount = ranking[0]?.total || 0;
  const classes = useMemo(() => buildClasses(maxCount), [maxCount]);
  const totalActive = filtered.filter(isActive).length;
  const activeFilterCount = Object.values(filters).filter(value => value !== 'all').length;

  const selected = selectedKey ? byProvince.get(selectedKey) : null;
  const selectedProvince = selectedKey ? PROVINCES.find(item => item.key === selectedKey) : null;
  const focusKey = hoverKey || selectedKey;
  const focusProvince = focusKey ? PROVINCES.find(item => item.key === focusKey) : null;

  const setFilter = (name, value) => setFilters(current => ({ ...current, [name]: value }));
  const selectProvince = key => setSelectedKey(current => (current === key ? null : key));

  const selectedStats = useMemo(() => {
    if (!selected) return null;
    const ages = selected.volunteers.map(item => Number(item.age)).filter(age => age > 0);
    return {
      women: selected.volunteers.filter(item => item.gender === 'Kadın').length,
      men: selected.volunteers.filter(item => item.gender === 'Erkek').length,
      avgAge: ages.length ? ages.reduce((sum, age) => sum + age, 0) / ages.length : 0,
    };
  }, [selected]);

  return (
    <StkLayout activePage="volunteer-map" title="Gönüllü Haritası">
      <div className="stk-page-head">
        <div>
          <h2>Gönüllü Haritası</h2>
          <p>İllerdeki gönüllü sayısı renk yoğunluğuyla gösterilir</p>
        </div>
      </div>

      <section className="stk-card vmap-filterbar" aria-label="Filtreler">
        <div className="vmap-filterbar__field">
          <label htmlFor="vmap-gender">Cinsiyet</label>
          <select id="vmap-gender" className="stk-select" value={filters.gender} onChange={event => setFilter('gender', event.target.value)}>
            {GENDER_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </div>
        <div className="vmap-filterbar__field">
          <label htmlFor="vmap-age">Yaş grubu</label>
          <select id="vmap-age" className="stk-select" value={filters.age} onChange={event => setFilter('age', event.target.value)}>
            {AGE_GROUPS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </div>
        <div className="vmap-filterbar__field">
          <label htmlFor="vmap-status">Durum</label>
          <select id="vmap-status" className="stk-select" value={filters.status} onChange={event => setFilter('status', event.target.value)}>
            {STATUS_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </div>
        <div className="vmap-filterbar__field">
          <label htmlFor="vmap-interest">İlgi alanı</label>
          <select
            id="vmap-interest"
            className="stk-select"
            value={filters.interest}
            disabled={!interestOptions.length}
            title={interestOptions.length ? undefined : 'İlgi alanı bilgisi /api/volunteers/map endpoint’i eklendiğinde gelecek'}
            onChange={event => setFilter('interest', event.target.value)}
          >
            <option value="all">{interestOptions.length ? 'Tüm ilgi alanları' : 'Veri yok'}</option>
            {interestOptions.map(option => <option key={option} value={option}>{option}</option>)}
          </select>
        </div>
        <button
          type="button"
          className="stk-btn stk-btn--ghost vmap-filterbar__clear"
          disabled={!activeFilterCount}
          onClick={() => setFilters({ status: 'all', gender: 'all', age: 'all', interest: 'all' })}
        >
          Filtreleri temizle{activeFilterCount ? ` (${activeFilterCount})` : ''}
        </button>
      </section>

      {error && (
        <div className="stk-alert" role="alert">
          <StkIcon name="info" size={18} />
          <span style={{ flex: 1 }}>{error}</span>
          <button type="button" className="stk-btn stk-btn--ghost" onClick={() => setReloadKey(key => key + 1)}>Tekrar dene</button>
        </div>
      )}

      <section className="stk-stats" aria-label="Özet">
        <div className="stk-stat">
          <span className="stk-stat__icon"><StkIcon name="users" /></span>
          <div><small>Gönüllü</small><strong>{loading ? '…' : formatNumber(filtered.length)}</strong>{!loading && activeFilterCount > 0 && <span className="stk-stat__sub">filtreye uyan</span>}</div>
        </div>
        <div className="stk-stat">
          <span className="stk-stat__icon stk-stat__icon--success"><StkIcon name="map" /></span>
          <div><small>Gönüllü olan il</small><strong>{loading ? '…' : `${ranking.length} / 81`}</strong></div>
        </div>
        <div className="stk-stat">
          <span className="stk-stat__icon stk-stat__icon--warning"><StkIcon name="pin" /></span>
          <div><small>En yoğun il</small><strong>{loading ? '…' : ranking[0]?.province.name || '—'}</strong>{!loading && ranking[0] && <span className="stk-stat__sub">{ranking[0].total} gönüllü</span>}</div>
        </div>
        <div className="stk-stat">
          <span className="stk-stat__icon"><StkIcon name="activity" /></span>
          <div><small>Aktiflik oranı</small><strong>{loading ? '…' : filtered.length ? `%${Math.round((totalActive / filtered.length) * 100)}` : '—'}</strong>{!loading && filtered.length > 0 && <span className="stk-stat__sub">{totalActive} aktif · {filtered.length - totalActive} pasif</span>}</div>
        </div>
      </section>

      <div className="vmap-grid">
        <section className="stk-card vmap-map-card">
          <div className="stk-card__head">
            <div>
              <h3>Türkiye geneli gönüllü yoğunluğu</h3>
              <p>Bir ile tıklayarak o ildeki gönüllüleri görün</p>
            </div>
            <span className="vmap-hover" aria-live="polite">
              {focusProvince ? <><strong>{focusProvince.name}</strong> · {byProvince.get(focusProvince.key)?.total || 0} gönüllü</> : ' '}
            </span>
          </div>

          {loading ? (
            <div className="stk-skeleton vmap-map-skeleton" aria-label="Harita yükleniyor" />
          ) : (
            <svg className="vmap-svg" viewBox={MAP_VIEWBOX} role="img" aria-label="Türkiye il haritası, illerin rengi gönüllü sayısını gösterir">
              {PROVINCES.map(province => {
                const entry = byProvince.get(province.key);
                const count = entry?.total || 0;
                const level = classOf(count, classes);
                const isSelected = province.key === selectedKey;
                const label = `${province.name}: ${count} gönüllü`;
                return (
                  <path
                    key={province.key}
                    d={PROVINCE_SHAPES[province.key]}
                    className={`vmap-province vmap-c${level}${isSelected ? ' is-selected' : ''}${province.key === hoverKey ? ' is-hover' : ''}`}
                    tabIndex={count ? 0 : -1}
                    role={count ? 'button' : undefined}
                    aria-label={label}
                    aria-pressed={count ? isSelected : undefined}
                    onClick={() => selectProvince(province.key)}
                    onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); selectProvince(province.key); } }}
                    onMouseEnter={() => setHoverKey(province.key)}
                    onMouseLeave={() => setHoverKey(null)}
                    onFocus={() => setHoverKey(province.key)}
                    onBlur={() => setHoverKey(null)}
                  >
                    <title>{label}</title>
                  </path>
                );
              })}
              {/* Seçili il en üstte çizilir ki kalın çerçevesi komşu illerin altında kalmasın */}
              {selectedKey && <path d={PROVINCE_SHAPES[selectedKey]} className="vmap-outline" />}
            </svg>
          )}

          <div className="vmap-legend" aria-label="Renk açıklaması">
            <span className="vmap-legend__title">Gönüllü sayısı</span>
            <span className="vmap-legend__item"><i className="vmap-c0" /> 0</span>
            {classes.map(item => (
              <span key={item.index} className="vmap-legend__item">
                <i className={`vmap-c${item.index}`} /> {item.from === item.to ? item.from : `${item.from}–${item.to}`}
              </span>
            ))}
          </div>
          <p className="stk-note vmap-privacy">
            <StkIcon name="shield" size={16} />
            Gizlilik: haritada adres kullanılmaz, yalnızca il bazında toplam gönüllü sayıları gösterilir.
            {unmatched > 0 && ` ${unmatched} gönüllünün ili tanınmadığı için haritaya eklenmedi.`}
          </p>
        </section>

        <aside className="stk-card vmap-detail" aria-live="polite">
          {!selectedProvince ? (
            <div className="vmap-detail__empty">
              <span className="stk-stat__icon"><StkIcon name="pin" /></span>
              <h3>İl seçin</h3>
              <p>Haritadan veya il sıralamasından bir il seçtiğinizde o ildeki gönüllülerin listesi burada açılır.</p>
            </div>
          ) : (
            <>
              <div className="stk-card__head">
                <div>
                  <h3>{selectedProvince.name}</h3>
                  <p>{selectedProvince.regionName}</p>
                </div>
                <button type="button" className="stk-icon-btn" aria-label="Seçimi kaldır" onClick={() => setSelectedKey(null)}>
                  <StkIcon name="x" size={18} />
                </button>
              </div>

              <div className="vmap-mini-stats">
                <div><small>Gönüllü</small><strong>{selected?.total || 0}</strong></div>
                <div><small>Aktif</small><strong>{selected?.active || 0}</strong></div>
                <div><small>Ort. yaş</small><strong>{selectedStats?.avgAge ? selectedStats.avgAge.toFixed(1).replace('.', ',') : '—'}</strong></div>
              </div>

              {selected && (
                <div className="vmap-gender">
                  <div className="vmap-gender__bar" role="img" aria-label={`Kadın ${selectedStats.women}, Erkek ${selectedStats.men}`}>
                    <span className="is-women" style={{ flexGrow: selectedStats.women }} />
                    <span className="is-men" style={{ flexGrow: selectedStats.men }} />
                  </div>
                  <div className="vmap-gender__legend">
                    <span><i className="is-women" /> Kadın {selectedStats.women}</span>
                    <span><i className="is-men" /> Erkek {selectedStats.men}</span>
                  </div>
                </div>
              )}

              <h4 className="vmap-detail__subtitle">Gönüllüler ({selected?.total || 0})</h4>
              {!selected ? (
                <p className="stk-empty">Bu filtrelerle bu ilde gönüllü yok.</p>
              ) : (
                <ul className="vmap-people">
                  {selected.volunteers.map(person => (
                    <li key={person.id}>
                      <a href={`#profile/${person.id}`}>
                        <span className="vmap-people__avatar">{initials(person.name)}</span>
                        <span className="vmap-people__name">
                          {person.name}
                          <small>{[person.gender, person.age ? `${ageGroupLabel(Number(person.age))} yaş` : ''].filter(Boolean).join(' · ')}</small>
                        </span>
                        <span className={`stk-badge${isActive(person) ? ' stk-badge--success' : ''}`}>{isActive(person) ? 'Aktif' : 'Pasif'}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </aside>
      </div>

      <div className="vmap-grid vmap-grid--bottom">
        <section className="stk-card">
          <div className="stk-card__head"><div><h3>İl sıralaması</h3><p>En çok gönüllüsü olan iller</p></div></div>
          {loading ? (
            <div className="stk-skeleton" style={{ height: 220 }} />
          ) : ranking.length === 0 ? (
            <p className="stk-empty">{activeFilterCount ? 'Bu filtrelere uyan gönüllü yok.' : 'Henüz gönüllü kaydı yok. Başvurular kabul edildikçe iller burada listelenecek.'}</p>
          ) : (
            <ol className="vmap-rank">
              {ranking.slice(0, 12).map(({ province, total }) => (
                <li key={province.key}>
                  <button type="button" className={province.key === selectedKey ? 'is-selected' : ''} onClick={() => selectProvince(province.key)}>
                    <span className="vmap-rank__name">{province.name}</span>
                    <span className="vmap-rank__bar"><span className={`vmap-c${classOf(total, classes)}`} style={{ width: `${(total / maxCount) * 100}%` }} /></span>
                    <span className="vmap-rank__count">{total}</span>
                  </button>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="stk-card">
          <div className="stk-card__head"><div><h3>Bölgeler</h3><p>Coğrafi bölgelere göre gönüllü sayıları</p></div></div>
          <div className="stk-table-wrap">
            <table className="stk-table">
              <thead>
                <tr><th scope="col">Bölge</th><th scope="col" className="is-num">İl</th><th scope="col" className="is-num">Gönüllü</th><th scope="col" className="is-num">Aktif</th></tr>
              </thead>
              <tbody>
                {regions.map(region => (
                  <tr key={region.code}>
                    <td>{region.name}</td>
                    <td className="is-num">{loading ? '…' : region.provinceCount}</td>
                    <td className="is-num"><strong>{loading ? '…' : region.total}</strong></td>
                    <td className="is-num">{loading ? '…' : region.active}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </StkLayout>
  );
}
