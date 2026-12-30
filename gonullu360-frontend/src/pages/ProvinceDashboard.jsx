import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import Sidebar from '../components/Sidebar';
import Navbar from '../components/Navbar';
import MenuIcon from '../components/MenuIcon';
import { countApplications, getProvinceDashboard, getReportTasksApi, getStoredUser } from '../services/api';
import { useTheme } from '../features/theme/ThemeProvider';
import './ProvinceDashboard.css';

const MONTH_NAMES = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const WEEK_DAYS = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
const LIGHT_CHART = {
  grid: '#eef1f3',
  axis: '#7a8790',
  axisStrong: '#5a6770',
  tooltipBg: '#ffffff',
  tooltipBorder: '#e8ebef',
  tooltipText: '#1f2937',
  legend: '#4b5563',
  registrations: '#6c5ce7',
  attended: '#00b894',
  newVolunteers: '#00b894',
  cumulative: '#0f9f8a',
  education: '#00b894',
  gender: { Kadın: '#e84393', Erkek: '#0984e3' },
  otherGender: '#6c5ce7',
  status: { Aktif: '#00b894', Pasif: '#94a3b8' },
};

const DARK_CHART = {
  grid: '#26323a',
  axis: '#87949c',
  axisStrong: '#cbd5da',
  tooltipBg: '#161d22',
  tooltipBorder: '#27323a',
  tooltipText: '#e6edf0',
  legend: '#cbd5da',
  registrations: '#a78bfa',
  attended: '#2dd4bf',
  newVolunteers: '#2dd4bf',
  cumulative: '#5eead4',
  education: '#2dd4bf',
  gender: { Kadın: '#f472b6', Erkek: '#60a5fa' },
  otherGender: '#a78bfa',
  status: { Aktif: '#2dd4bf', Pasif: '#64748b' },
};

function Kpi({ label, value, emptyText, tone = '', meta = '' }) {
  const hasValue = value !== null && value !== undefined;
  return (
    <div className={`pd-kpi ${tone}`}>
      <span className="pd-kpi-label">{label}</span>
      {hasValue
        ? <strong className="pd-kpi-value">{value}</strong>
        : <span className="pd-kpi-empty">{emptyText}</span>}
      {hasValue && meta && <small className="pd-kpi-meta">{meta}</small>}
    </div>
  );
}

function EmptyState({ title, detail }) {
  return (
    <div className="pd-empty" role="status">
      <span aria-hidden="true">📭</span>
      <strong>{title}</strong>
      {detail && <small>{detail}</small>}
    </div>
  );
}

const initials = (name) => String(name || '')
  .trim()
  .split(' ')
  .filter(Boolean)
  .slice(0, 2)
  .map((part) => part.charAt(0).toLocaleUpperCase('tr-TR'))
  .join('');

const formatDate = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('tr-TR');
};

const formatEventTime = (event) => {
  if (event?.time) return event.time;
  if (!event?.startsAt) return '—';
  const date = new Date(event.startsAt);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
};

const parseDateParts = (value) => {
  const match = String(value || '').slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  return { year: Number(match[1]), month: Number(match[2]) - 1, day: Number(match[3]) };
};

const isTaskOverdue = (task) => {
  if (task?.status !== 'todo' || !task?.dueDate) return false;
  const due = new Date(`${task.dueDate}T23:59:59`);
  return !Number.isNaN(due.getTime()) && due.getTime() < Date.now();
};

export default function ProvinceDashboard() {
  const { effectiveTheme } = useTheme();
  const chart = effectiveTheme === 'dark' ? DARK_CHART : LIGHT_CHART;
  const currentYear = new Date().getFullYear();
  const sessionUser = getStoredUser() || {};
  const displayName = String(sessionUser.name || 'İl Sorumlusu').trim();
  const firstName = displayName.split(/\s+/)[0] || 'İl Sorumlusu';
  const todayLabel = new Date().toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });

  const [year, setYear] = useState(currentYear);
  const [refreshKey, setRefreshKey] = useState(0);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [applications, setApplications] = useState(null);
  const [applicationsError, setApplicationsError] = useState('');
  const [tasks, setTasks] = useState(null);
  const [tasksError, setTasksError] = useState('');
  const [pendingRefreshKey, setPendingRefreshKey] = useState(0);
  const [calendarMonth, setCalendarMonth] = useState(() => new Date().getMonth());

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    getProvinceDashboard(year)
      .then((result) => {
        if (!active) return;
        setData(result);
      })
      .catch(() => {
        if (!active) return;
        setData(null);
        setError('İl paneli verileri alınamadı. Lütfen tekrar deneyin.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [year, refreshKey]);

  useEffect(() => {
    if (!data?.year) return;
    setCalendarMonth(data.year === currentYear ? new Date().getMonth() : 0);
  }, [data?.year, currentYear]);

  useEffect(() => {
    let active = true;
    setApplicationsError('');
    setTasksError('');
    Promise.all([countApplications(), countApplications('İşlem Bekliyor')])
      .then(([total, pending]) => {
        if (active) setApplications({ total: Number(total || 0), pending: Number(pending || 0) });
      })
      .catch(() => {
        if (!active) return;
        setApplications(null);
        setApplicationsError('Başvuru sayıları yüklenemedi.');
      });
    getReportTasksApi()
      .then((list) => {
        if (active) setTasks(Array.isArray(list) ? list : []);
      })
      .catch(() => {
        if (!active) return;
        setTasks(null);
        setTasksError('Rapor görevleri yüklenemedi.');
      });
    return () => { active = false; };
  }, [pendingRefreshKey]);

  const safeData = data || {};
  const volunteers = safeData.volunteers || { total: 0, active: 0, passive: 0 };
  const eventsData = safeData.events || { total: 0, completed: 0, upcoming: 0, upcomingList: [] };
  const participation = safeData.participation || {
    registrations: 0,
    volunteers: 0,
    events: 0,
    attended: 0,
    attendedVolunteers: 0,
    attendedEvents: 0,
    totalAttendanceHours: 0,
    attendanceRate: null,
    averagePerEvent: null,
  };
  const monthlyParticipation = Array.isArray(safeData.monthlyParticipation) ? safeData.monthlyParticipation : [];
  const educationDistribution = Array.isArray(safeData.educationDistribution) ? safeData.educationDistribution : [];
  const genderDistribution = Array.isArray(safeData.genderDistribution) ? safeData.genderDistribution : [];
  const statusDistribution = Array.isArray(safeData.statusDistribution) ? safeData.statusDistribution : [];
  const volunteerGrowth = Array.isArray(safeData.volunteerGrowth) ? safeData.volunteerGrowth : [];
  const latestVolunteers = Array.isArray(safeData.latestVolunteers) ? safeData.latestVolunteers : [];
  const calendarEvents = Array.isArray(safeData.calendarEvents) ? safeData.calendarEvents : [];
  const upcomingEvents = Array.isArray(eventsData.upcomingList) ? eventsData.upcomingList : [];

  const hasVolunteers = Boolean(volunteers.total);
  const hasEvents = Boolean(eventsData.total);
  const hasParticipation = Boolean(participation.registrations);
  const monthlyHasData = monthlyParticipation.some((item) => Number(item.registrations || 0) > 0 || Number(item.attended || 0) > 0);
  const growthHasData = volunteerGrowth.some((item) => Number(item.newVolunteers || 0) > 0 || Number(item.cumulative || 0) > 0);
  const genderTotal = genderDistribution.reduce((total, item) => total + Number(item.count || 0), 0);
  const statusTotal = statusDistribution.reduce((total, item) => total + Number(item.count || 0), 0);
  const activeRate = volunteers.total > 0 ? Math.round((volunteers.active / volunteers.total) * 100) : null;
  const eventCompletionRate = eventsData.total > 0 ? Math.round((eventsData.completed / eventsData.total) * 100) : null;

  const todoTasks = (tasks || []).filter((task) => task.status === 'todo');
  const pendingTasks = (tasks || []).filter((task) => task.status === 'pending');
  const overdueTasks = todoTasks.filter(isTaskOverdue);

  const yearOptions = [...new Set([currentYear, currentYear - 1, currentYear - 2, currentYear - 3, currentYear - 4, year, safeData.year].filter((value) => Number.isInteger(value)))].sort((a, b) => b - a);
  const calendarYear = safeData.year || year;

  const buildCalendarCells = () => {
    const firstDay = new Date(calendarYear, calendarMonth, 1);
    const leadingDays = (firstDay.getDay() + 6) % 7;
    const daysInMonth = new Date(calendarYear, calendarMonth + 1, 0).getDate();
    const previousMonthDays = new Date(calendarYear, calendarMonth, 0).getDate();
    const cells = [];
    for (let index = leadingDays - 1; index >= 0; index -= 1) {
      cells.push({ day: previousMonthDays - index, muted: true, events: [], key: `prev-${index}` });
    }
    for (let day = 1; day <= daysInMonth; day += 1) {
      const dayEvents = calendarEvents.filter((event) => {
        const parts = parseDateParts(event.date);
        return parts && parts.year === calendarYear && parts.month === calendarMonth && parts.day === day;
      });
      cells.push({ day, muted: false, events: dayEvents, key: `day-${day}` });
    }
    let nextDay = 1;
    while (cells.length < 42) {
      cells.push({ day: nextDay, muted: true, events: [], key: `next-${nextDay}` });
      nextDay += 1;
    }
    return cells;
  };
  const calendarCells = buildCalendarCells();

  const goTo = (hash) => { window.location.hash = hash; };

  return (
    <div className="province-dashboard">
      <Sidebar />
      <div className="province-dashboard-content">
        <Navbar />
        <main className="province-dashboard-main">
          <header className="pd-header">
            <div>
              <p className="pd-eyebrow">
                {safeData.province?.name ? `${safeData.province.name.toLocaleUpperCase('tr-TR')} · ` : ''}
                {todayLabel}
              </p>
              <h1>Anasayfa <span>| Hoş geldin, {firstName}!</span></h1>
              <p>{safeData.province?.name ? `${safeData.province.name} ili gönüllü özeti` : 'İl gönüllü özeti'}</p>
            </div>
            <div className="pd-header-actions">
              <button type="button" className="pd-action-button pd-action-button--primary" onClick={() => goTo('volunteers')}>
                <MenuIcon name="users" size={15} />Gönüllü Ekle
              </button>
              <button type="button" className="pd-action-button" onClick={() => goTo('events/new')}>
                <MenuIcon name="calendar" size={15} />Etkinlik Oluştur
              </button>
              <button type="button" className="pd-action-button" onClick={() => goTo('data-entry/records')}>
                <MenuIcon name="upload" size={15} />Veri Girişi
              </button>
              <label className="pd-year-filter">
                <span>Yıl</span>
                <select
                  aria-label="Yıl Seç"
                  value={year}
                  onChange={(event) => { setYear(Number(event.target.value)); }}
                >
                  {yearOptions.map((option) => <option key={option} value={option}>{option}</option>)}
                </select>
              </label>
            </div>
          </header>

          {loading && !data && (
            <div className="pd-loading" role="status" aria-label="Dashboard verileri yükleniyor">
              <div className="pd-skeleton-grid">
                {Array.from({ length: 6 }).map((_, index) => <div className="pd-skeleton pd-skeleton-kpi" key={index} />)}
              </div>
              <div className="pd-skeleton pd-skeleton-chart" />
              <div className="pd-skeleton pd-skeleton-table" />
            </div>
          )}

          {error && !data && (
            <div className="pd-error" role="alert">
              <span>{error}</span>
              <button type="button" className="pd-link-button" onClick={() => setRefreshKey((key) => key + 1)}>Tekrar Dene</button>
            </div>
          )}

          {data && (
            <>
              <section className="pd-kpi-grid" aria-label="Gönüllü ve etkinlik özeti">
                <Kpi label="Toplam Gönüllü" value={hasVolunteers ? volunteers.total : null} emptyText="Henüz gönüllü kaydı yok" />
                <Kpi label="Aktif Gönüllü" value={hasVolunteers ? volunteers.active : null} emptyText="Henüz gönüllü kaydı yok" tone="pd-kpi-green" meta={activeRate !== null ? `Aktif oranı %${activeRate}` : ''} />
                <Kpi label="Pasif Gönüllü" value={hasVolunteers ? volunteers.passive : null} emptyText="Henüz gönüllü kaydı yok" tone="pd-kpi-gray" />
                <Kpi label="Toplam Etkinlik" value={hasEvents ? eventsData.total : null} emptyText="Henüz etkinlik kaydı yok" />
                <Kpi label="Tamamlanan Etkinlik" value={hasEvents ? eventsData.completed : null} emptyText="Henüz etkinlik kaydı yok" tone="pd-kpi-green" meta={eventCompletionRate !== null ? `Tamamlanma oranı %${eventCompletionRate}` : ''} />
                <Kpi label="Yaklaşan Etkinlik" value={hasEvents ? eventsData.upcoming : null} emptyText="Henüz etkinlik kaydı yok" tone="pd-kpi-blue" />
              </section>

              <p className="pd-note">
                Not: Katılım kayıtları etkinliklere kaydedilen katılımcı kayıtlarını gösterir. Gerçek katılan sayısı yalnızca yoklaması alınmış kayıtlardan, toplam saat ise kayıtlı katılım saatlerinden hesaplanır.
              </p>

              <section className="pd-grid pd-grid-main">
<div className="pd-card pd-chart-card">
                  <div className="pd-card-head">
                    <div>
                      <h2>Aylık Gönüllü Katılımı</h2>
                      <p>{data.year} yılı katılım kayıtları ve gerçek yoklama sayıları</p>
                    </div>
                  </div>
                  {monthlyHasData ? (
                    <div className="pd-chart">
                      <ResponsiveContainer width="100%" height={280}>
                        <BarChart data={monthlyParticipation} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={chart.grid} />
                          <XAxis dataKey="month" tick={{ fontSize: 11, fill: chart.axis }} tickLine={false} axisLine={false} interval={0} angle={-20} textAnchor="end" height={52} />
                          <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: chart.axis }} tickLine={false} axisLine={false} />
                          <Tooltip contentStyle={{ backgroundColor: chart.tooltipBg, border: `1px solid ${chart.tooltipBorder}`, borderRadius: 8, color: chart.tooltipText }} labelStyle={{ color: chart.tooltipText }} itemStyle={{ color: chart.tooltipText }} />
                          <Legend wrapperStyle={{ fontSize: 12, color: chart.legend }} />
                          <Bar dataKey="registrations" name="Katılım Kaydı" fill={chart.registrations} radius={[4, 4, 0, 0]} />
                          <Bar dataKey="attended" name="Gerçek Katılan" fill={chart.attended} radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <EmptyState title="Henüz katılım verisi yok" detail="Etkinliklere katılımcı kaydedildiğinde burada görünür." />
                  )}
                </div>

<div className="pd-card pd-pending-card" aria-label="Bekleyen İşler">
                  <div className="pd-card-head">
                    <div>
                      <h2>Bekleyen İşler</h2>
                      <p>Girişinizi veya takibinizi bekleyen kayıtlar</p>
                    </div>
                    <button type="button" className="pd-icon-button" aria-label="Bekleyen işleri yenile" title="Yenile" onClick={() => setPendingRefreshKey((key) => key + 1)}>
                      ↻
                    </button>
                  </div>
                  <div className="pd-pending-list">
                    <button type="button" className="pd-pending-item" onClick={() => goTo('applications')}>
                      <span className="pd-pending-icon pd-pending-icon--blue"><MenuIcon name="inbox" size={17} /></span>
                      <span className="pd-pending-body">
                        {applicationsError
                          ? applicationsError
                          : applications
                            ? <><strong>{applications.pending}</strong> başvuru incelemede · {applications.total} toplam başvuru</>
                            : 'Başvurular yükleniyor…'}
                      </span>
                      <MenuIcon name="chevronRight" size={15} />
                    </button>
                    <button type="button" className="pd-pending-item" onClick={() => goTo('data-entry/records')}>
                      <span className="pd-pending-icon pd-pending-icon--orange"><MenuIcon name="file" size={17} /></span>
                      <span className="pd-pending-body">
                        {tasksError
                          ? tasksError
                          : tasks
                            ? <>
                                <strong>{todoTasks.length}</strong> girilecek rapor
                                {overdueTasks.length > 0 && <span className="pd-danger-text"> · {overdueTasks.length} gecikmiş</span>}
                                {pendingTasks.length > 0 && <span> · {pendingTasks.length} onay bekliyor</span>}
                              </>
                            : 'Rapor görevleri yükleniyor…'}
                      </span>
                      <MenuIcon name="chevronRight" size={15} />
                    </button>
                    <button type="button" className="pd-pending-item" onClick={() => goTo('events')}>
                      <span className="pd-pending-icon pd-pending-icon--green"><MenuIcon name="calendar" size={17} /></span>
                      <span className="pd-pending-body"><strong>{eventsData.upcoming}</strong> yaklaşan etkinlik</span>
                      <MenuIcon name="chevronRight" size={15} />
                    </button>
                  </div>
                </div>
              </section>

              <section className="pd-grid pd-grid-growth">
<section className="pd-card pd-growth-card">
                <div className="pd-card-head">
                  <div>
                    <h2>Gönüllü Büyüme</h2>
                    <p>{data.year} yılı aylık yeni gönüllü ve kümülatif gönüllü sayısı</p>
                  </div>
                </div>
                {growthHasData ? (
                  <div className="pd-chart">
                    <ResponsiveContainer width="100%" height={215}>
                      <ComposedChart data={volunteerGrowth} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={chart.grid} />
                        <XAxis dataKey="month" tick={{ fontSize: 11, fill: chart.axis }} tickLine={false} axisLine={false} interval={0} angle={-20} textAnchor="end" height={52} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: chart.axis }} tickLine={false} axisLine={false} />
                        <Tooltip contentStyle={{ backgroundColor: chart.tooltipBg, border: `1px solid ${chart.tooltipBorder}`, borderRadius: 8, color: chart.tooltipText }} labelStyle={{ color: chart.tooltipText }} itemStyle={{ color: chart.tooltipText }} />
                        <Legend wrapperStyle={{ fontSize: 12, color: chart.legend }} />
                        <Bar dataKey="newVolunteers" name="Yeni Gönüllü" fill={chart.newVolunteers} radius={[4, 4, 0, 0]} />
                        <Line type="monotone" dataKey="cumulative" name="Kümülatif Toplam" stroke={chart.cumulative} strokeWidth={2.5} dot={{ r: 2 }} />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <EmptyState title="Henüz gönüllü büyüme verisi yok" detail="Gönüllü kayıtları eklendiğinde aylık büyüme burada görünür." />
                )}
              </section>

<div className="pd-card pd-summary-card">
                  <div className="pd-card-head">
                    <div>
                      <h2>Gönüllü Katılım İstatistikleri</h2>
                      <p>Kayıt, gerçek yoklama ve gerçek katılım saatleri ayrı gösterilir</p>
                    </div>
                  </div>
                  {hasParticipation ? (
                    <dl className="pd-summary-list">
                      <div><dt>Toplam katılım kaydı</dt><dd>{participation.registrations}</dd></div>
                      <div><dt>Gerçek katılan (yoklama)</dt><dd>{participation.attended}</dd></div>
                      <div><dt>Katılım oranı</dt><dd>{participation.attendanceRate === null || participation.attendanceRate === undefined ? '—' : `%${participation.attendanceRate}`}</dd></div>
                      <div><dt>Kayıtlı katılımcı gönüllü</dt><dd>{participation.volunteers}</dd></div>
                      <div><dt>Katılım kaydı olan etkinlik</dt><dd>{participation.events}</dd></div>
                      <div><dt>Toplam katılım saati</dt><dd>{participation.totalAttendanceHours ?? 0} saat</dd></div>
                      <div><dt>Etkinlik başına ortalama kayıt</dt><dd>{participation.averagePerEvent ?? '—'}</dd></div>
                    </dl>
                  ) : (
                    <EmptyState title="Henüz katılım istatistiği yok" detail="Etkinliklere katılımcı kaydedildiğinde özet burada oluşur." />
                  )}
                </div>
              </section>

              <section className="pd-grid pd-grid-three">
                <div className="pd-card">
                  <div className="pd-card-head">
                    <div>
                      <h2>Eğitim Dağılımı</h2>
                      <p>İlinizdeki gönüllülerin eğitim düzeyleri</p>
                    </div>
                  </div>
                  {educationDistribution.length ? (
                    <div className="pd-chart">
                      <ResponsiveContainer width="100%" height={Math.max(220, educationDistribution.length * 46)}>
                        <BarChart data={educationDistribution} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 4 }}>
                          <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={chart.grid} />
                          <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: chart.axis }} tickLine={false} axisLine={false} />
                          <YAxis type="category" dataKey="education" width={110} tick={{ fontSize: 11, fill: chart.axisStrong }} tickLine={false} axisLine={false} />
                          <Tooltip contentStyle={{ backgroundColor: chart.tooltipBg, border: `1px solid ${chart.tooltipBorder}`, borderRadius: 8, color: chart.tooltipText }} labelStyle={{ color: chart.tooltipText }} itemStyle={{ color: chart.tooltipText }} />
                          <Bar dataKey="count" name="Gönüllü" fill={chart.education} radius={[0, 4, 4, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <EmptyState title="Henüz eğitim verisi yok" detail="Gönüllü kayıtları eklendiğinde dağılım burada görünür." />
                  )}
                </div>

                <div className="pd-card">
                  <div className="pd-card-head">
                    <div>
                      <h2>Cinsiyet Dağılımı</h2>
                      <p>İlinizdeki gönüllülerin cinsiyet dağılımı</p>
                    </div>
                  </div>
                  {genderTotal > 0 ? (
                    <div className="pd-chart">
                      <ResponsiveContainer width="100%" height={240}>
                        <PieChart>
                          <Pie data={genderDistribution} dataKey="count" nameKey="gender" cx="50%" cy="50%" innerRadius={54} outerRadius={86} paddingAngle={2}>
                            {genderDistribution.map((item) => (
                              <Cell key={item.gender} fill={chart.gender[item.gender] || chart.otherGender} />
                            ))}
                          </Pie>
                          <Tooltip contentStyle={{ backgroundColor: chart.tooltipBg, border: `1px solid ${chart.tooltipBorder}`, borderRadius: 8, color: chart.tooltipText }} labelStyle={{ color: chart.tooltipText }} itemStyle={{ color: chart.tooltipText }} />
                          <Legend wrapperStyle={{ fontSize: 12, color: chart.legend }} />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <EmptyState title="Henüz cinsiyet verisi yok" detail="Gönüllü kayıtları eklendiğinde dağılım burada görünür." />
                  )}
                </div>

                <div className="pd-card">
                  <div className="pd-card-head">
                    <div>
                      <h2>Aktif / Pasif Durumu</h2>
                      <p>İlinizdeki gönüllülerin durum dağılımı</p>
                    </div>
                  </div>
                  {statusTotal > 0 ? (
                    <div className="pd-chart">
                      <ResponsiveContainer width="100%" height={240}>
                        <PieChart>
                          <Pie data={statusDistribution} dataKey="count" nameKey="status" cx="50%" cy="50%" innerRadius={54} outerRadius={86} paddingAngle={2}>
                            {statusDistribution.map((item) => (
                              <Cell key={item.status} fill={chart.status[item.status] || chart.axis} />
                            ))}
                          </Pie>
                          <Tooltip contentStyle={{ backgroundColor: chart.tooltipBg, border: `1px solid ${chart.tooltipBorder}`, borderRadius: 8, color: chart.tooltipText }} labelStyle={{ color: chart.tooltipText }} itemStyle={{ color: chart.tooltipText }} />
                          <Legend wrapperStyle={{ fontSize: 12, color: chart.legend }} />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <EmptyState title="Henüz durum verisi yok" detail="Gönüllü kayıtları eklendiğinde dağılım burada görünür." />
                  )}
                </div>
              </section>

              <section className="pd-grid pd-grid-calendar">
<section className="pd-card pd-calendar-card">
                <div className="pd-card-head">
                  <div>
                    <h2>Etkinlik Takvimi</h2>
                    <p>{MONTH_NAMES[calendarMonth]} {calendarYear}</p>
                  </div>
                  <div className="pd-calendar-nav">
                    <button type="button" aria-label="Önceki ay" onClick={() => setCalendarMonth((month) => (month + 11) % 12)}>‹</button>
                    <button type="button" aria-label="Sonraki ay" onClick={() => setCalendarMonth((month) => (month + 1) % 12)}>›</button>
                  </div>
                </div>
                <div className="pd-calendar" aria-label={`${MONTH_NAMES[calendarMonth]} ${calendarYear} etkinlik takvimi`}>
                  {WEEK_DAYS.map((day) => <span className="pd-calendar-weekday" key={day}>{day}</span>)}
                  {calendarCells.map((cell) => {
                    const label = cell.events.map((event) => event.name).join(', ');
                    return (
                      <button
                        type="button"
                        key={cell.key}
                        className={`pd-calendar-day${cell.muted ? ' muted' : ''}${cell.events.length ? ' has-event' : ''}`}
                        disabled={!cell.events.length}
                        title={label || undefined}
                        aria-label={cell.events.length ? `${cell.day}: ${label}` : undefined}
                        onClick={() => { if (cell.events[0]) goTo(`events/${cell.events[0].id}`); }}
                      >
                        <b>{cell.day}</b>
                        {cell.events.length > 0 && (
                          <span className="pd-calendar-dots">
                            {cell.events.slice(0, 3).map((event) => <i key={event.id} />)}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
                {calendarEvents.length === 0 && <p className="pd-calendar-empty">Bu yıl için etkinlik bulunmuyor.</p>}
              </section>

<div className="pd-card pd-upcoming-card" aria-label="Yaklaşan Etkinlikler">
                  <div className="pd-card-head">
                    <div>
                      <h2>Yaklaşan Etkinlikler</h2>
                      <p>{calendarYear} yılı için planlanan etkinlikler</p>
                    </div>
                    <button type="button" className="pd-text-button" onClick={() => goTo('events')}>Tümünü Gör</button>
                  </div>
                  {upcomingEvents.length ? (
                    <div className="pd-upcoming-list">
                      {upcomingEvents.slice(0, 5).map((event) => {
                        const parts = parseDateParts(event.date);
                        return (
                          <button type="button" className="pd-upcoming-item" key={event.id} onClick={() => goTo(`events/${event.id}`)}>
                            <span className="pd-upcoming-date">
                              <strong>{parts ? parts.day : '—'}</strong>
                              <small>{parts ? MONTH_NAMES[parts.month].slice(0, 3) : '—'}</small>
                            </span>
                            <span className="pd-upcoming-body">
                              <strong>{event.name}</strong>
                              <small>
                                {formatEventTime(event)} · {event.address || safeData.province?.name || '—'}
                                {event.capacity ? ` · ${event.participantCount}/${event.capacity} kayıt` : ` · ${event.participantCount} kayıt`}
                              </small>
                            </span>
                            <span className="pd-badge pd-badge-active">Planlandı</span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <EmptyState title="Yaklaşan etkinlik yok" detail={`${calendarYear} yılı için planlanmış yaklaşan etkinlik bulunmuyor.`} />
                  )}
                </div>
              </section>

              <section className="pd-card">
                <div className="pd-card-head">
                  <div>
                    <h2>Son Eklenen Gönüllüler</h2>
                    <p>İlinize en son eklenen gönüllü kayıtları</p>
                  </div>
                  <button type="button" className="pd-link-button" onClick={() => goTo('volunteers')}>Tümünü Gör</button>
                </div>

                {latestVolunteers.length ? (
                  <div className="pd-table-wrap">
                    <table className="pd-table">
                      <thead>
                        <tr>
                          <th>Gönüllü</th>
                          <th>İl</th>
                          <th>Eğitim</th>
                          <th>Cinsiyet</th>
                          <th>Yaş</th>
                          <th>Kayıt Tarihi</th>
                          <th>Durum</th>
                        </tr>
                      </thead>
                      <tbody>
                        {latestVolunteers.map((volunteer) => (
                          <tr key={volunteer.id} onClick={() => { window.location.hash = `#profile/${volunteer.id}`; }}>
                            <td>
                              <span className="pd-volunteer-name">
                                <span className="pd-avatar" aria-hidden="true">{initials(volunteer.name)}</span>
                                {volunteer.name}
                              </span>
                            </td>
                            <td>{volunteer.city || '—'}</td>
                            <td>{volunteer.education}</td>
                            <td>{volunteer.gender}</td>
                            <td>{volunteer.age}</td>
                            <td>{formatDate(volunteer.createdAt)}</td>
                            <td>
                              <span className={`pd-badge ${volunteer.active ? 'pd-badge-active' : 'pd-badge-passive'}`}>
                                {volunteer.active ? 'Aktif' : 'Pasif'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <EmptyState title="Henüz gönüllü kaydı yok" detail="İlinize ilk gönüllü eklendiğinde burada listelenir." />
                )}
              </section>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
