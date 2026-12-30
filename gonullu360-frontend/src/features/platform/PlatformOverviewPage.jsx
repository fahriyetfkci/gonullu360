import React, { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { PlatformIcon } from './PlatformSidebar';
import { errorMessage, getPlatformOverview } from './platformApi';
import { TICKET_STATUS, StatusBadge, daysUntil, formatDate, formatMoney, formatNumber, relativeTime } from './platformUi';

// STK anasayfasındaki grafik renkleri
const COLORS = ['#00b894', '#6c5ce7', '#0984e3', '#e84393', '#e08a00'];
const TOOLTIP_STYLE = { border: '1px solid #eee', borderRadius: 8, fontSize: 13, color: '#333', boxShadow: '0 4px 12px rgba(0,0,0,0.08)' };

const PERMISSIONS = [
  { label: 'STK oluşturma, askıya alma ve silme', roles: ['SUPER'] },
  { label: 'Paket ve abonelik yönetimi', roles: ['SUPER'] },
  { label: 'Tüm STK kullanıcılarını yönetme', roles: ['SUPER'] },
  { label: 'Destek taleplerini yanıtlama', roles: ['SUPER'] },
  { label: 'Kurum paneli: gönüllü, etkinlik, form, başvuru', roles: ['ADMIN'] },
  { label: 'Kendi kurumu adına destek talebi açma', roles: ['ADMIN'] },
  { label: 'Gönüllü olarak etkinliklere kayıt', roles: ['VOLUNTEER'] },
];

function Kpi({ label, value, icon, tone = 'teal', onClick }) {
  return (
    <button type="button" className="pf-kpi" onClick={onClick} disabled={!onClick}>
      <span className={`pf-tile pf-tile--${tone}`}><PlatformIcon name={icon} size={16} /></span>
      <span className="pf-kpi-text"><small>{label}</small><strong>{value}</strong></span>
    </button>
  );
}

export default function PlatformOverviewPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    getPlatformOverview()
      .then(result => { if (active) setData(result); })
      .catch(err => { if (active) setError(errorMessage(err, 'Platform özeti alınamadı.')); });
    return () => { active = false; };
  }, []);

  const heading = <h2 className="pf-dash-title">Platform Özeti <span>| Hoş Geldin!</span></h2>;
  if (error) return <>{heading}<div className="g360-alert g360-alert--error">{error}</div></>;
  if (!data) return <>{heading}<div className="g360-empty">Platform özeti yükleniyor…</div></>;

  const { kpis, volunteersByOrganization, planDistribution, renewals, latestTickets } = data;
  const totalOrgs = kpis.organizations || 0;
  const go = page => () => { window.location.hash = page; };

  return (
    <>
      {heading}
      <div className="pf-dash">
      <div className="pf-kpi-grid">
        <Kpi label="Kayıtlı STK" value={formatNumber(kpis.organizations)} icon="building" onClick={go('orgs')} />
        <Kpi label="Aktif abonelik" value={formatNumber(kpis.activeSubscriptions)} icon="check" tone="green" onClick={go('plans')} />
        <Kpi label="Deneme sürecinde" value={formatNumber(kpis.trials)} icon="history" tone="blue" onClick={go('orgs')} />
        <Kpi label="Toplam gönüllü" value={formatNumber(kpis.totalVolunteers)} icon="users" tone="orange" />
        <Kpi label="Toplam kullanıcı" value={formatNumber(kpis.totalUsers)} icon="key" tone="gray" onClick={go('allusers')} />
        <Kpi label="Yıllık gelir" value={formatMoney(kpis.yearlyRevenue)} icon="wallet" tone="green" />
      </div>

      <div className="pf-grid-2">
        <section className="g360-card">
          <div className="g360-card-head"><h2>STK başına gönüllü</h2></div>
          {volunteersByOrganization.length ? (
            <div style={{ width: '100%', height: 280 }}>
              <ResponsiveContainer>
                <BarChart data={volunteersByOrganization} margin={{ top: 8, right: 8, left: -12, bottom: 8 }}>
                  <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#6b7280' }} tickLine={false} axisLine={false} interval={0}
                    angle={-30} textAnchor="end" height={64} tickFormatter={name => (name.length > 14 ? `${name.slice(0, 13)}…` : name)} />
                  <YAxis tick={{ fontSize: 11, fill: '#6b7280' }} tickLine={false} axisLine={false} allowDecimals={false} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: 'rgba(0,184,148,.06)' }} formatter={value => [formatNumber(value), 'Gönüllü']} />
                  <Bar dataKey="value" fill={COLORS[0]} radius={[4, 4, 0, 0]} maxBarSize={56} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : <div className="g360-empty">Henüz STK yok.</div>}
        </section>

        <section className="g360-card">
          <div className="g360-card-head"><h2>Paket dağılımı</h2></div>
          <div className="pf-donut">
            <div className="pf-donut-chart">
              <ResponsiveContainer>
                <PieChart>
                  <Pie data={planDistribution.filter(item => item.value > 0)} dataKey="value" nameKey="name" innerRadius="70%" outerRadius="100%" paddingAngle={1} stroke="none">
                    {planDistribution.filter(item => item.value > 0).map(item => (
                      <Cell key={item.id} fill={COLORS[planDistribution.indexOf(item) % COLORS.length]} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <div className="pf-donut-center"><strong>{totalOrgs}</strong><small>STK</small></div>
            </div>
            <ul className="pf-legend">
              {planDistribution.map((item, index) => (
                <li key={item.id}>
                  <i style={{ background: COLORS[index % COLORS.length] }} />
                  <span>{item.name}</span>
                  <b>{item.value}</b>
                  <em>%{totalOrgs ? Math.round((item.value / totalOrgs) * 100) : 0}</em>
                </li>
              ))}
              {!planDistribution.length && <li className="pf-muted">Henüz paket tanımlanmadı.</li>}
            </ul>
          </div>
        </section>

        <section className="g360-card">
          <div className="g360-card-head"><h2>Yenilemesi yaklaşanlar</h2></div>
          <div className="g360-table-wrap">
            <table className="g360-table">
              <thead><tr><th>STK</th><th>Paket</th><th>Bitiş</th></tr></thead>
              <tbody>
                {renewals.map(item => (
                  <tr key={item.id}>
                    <td>{item.name}</td>
                    <td>{item.planName}</td>
                    <td className={daysUntil(item.endsAt) < 15 ? 'pf-danger-text' : ''}>{formatDate(item.endsAt)} ({relativeTime(item.endsAt)})</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!renewals.length && <div className="g360-empty">60 gün içinde biten abonelik yok.</div>}
          </div>
        </section>

        <section className="g360-card">
          <div className="g360-card-head">
            <h2>Son açılan destek talepleri</h2>
            <button type="button" className="g360-btn g360-btn--sm" onClick={go('tickets')}>Tümü</button>
          </div>
          {latestTickets.map(ticket => (
            <button key={ticket.id} type="button" className="pf-task" onClick={go('tickets')}>
              <span className="pf-tile pf-tile--blue"><PlatformIcon name="support" size={16} /></span>
              <span className="pf-task-text"><b>{ticket.subject}</b><small>{ticket.organizationName} · {relativeTime(ticket.createdAt)}</small></span>
              <StatusBadge map={TICKET_STATUS} value={ticket.status} />
            </button>
          ))}
          {!latestTickets.length && <div className="g360-empty">Talep yok.</div>}
        </section>
      </div>

      <section className="g360-card">
        <div className="g360-card-head">
          <div><h2>Rol ve yetki matrisi</h2><p className="g360-card-sub">Yetkiler sunucu tarafında da denetlenir</p></div>
        </div>
        <div className="g360-table-wrap">
          <table className="g360-table pf-matrix">
            <thead><tr><th>Yetki</th><th>Süper Admin</th><th>STK Yöneticisi</th><th>Gönüllü</th></tr></thead>
            <tbody>
              {PERMISSIONS.map(row => (
                <tr key={row.label}>
                  <td>{row.label}</td>
                  {['SUPER', 'ADMIN', 'VOLUNTEER'].map(role => (
                    <td key={role}>{row.roles.includes(role) ?<span className="pf-yes">✓</span> : <span className="pf-no">—</span>}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      </div>
    </>
  );
}
