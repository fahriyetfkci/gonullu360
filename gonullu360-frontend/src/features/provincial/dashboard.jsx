import React, { useMemo, useState } from "react";
import { ArrowRight, Calendar, ChevronLeft, ChevronRight, ClipboardList, Inbox, MapPin, Send, UserPlus } from "lucide-react";
import { Card, DataState, SeriesChart, Tabs, dateKey, formatNumber, longDate, usePanelData } from "./shared";
import { VolunteerAvatar, volunteerProfileHref } from "./volunteer-identity";
import "./dashboard.css";

const quickLinks = [
  [UserPlus, "Gönüllü ekle", "volunteers/new"], [Calendar, "Etkinlik oluştur", "events/new"],
  [Send, "Bildirim gönder", "messages"], [ClipboardList, "Veri girişi", "dataentry"],
];
const emptyMonthly = { labels: [], total: [], women: [], men: [] };
const attendanceColors = ["#0b978d", "#e9951e", "#5969de", "#c84d7b", "#72ac13"];
const monthBadge = new Intl.DateTimeFormat("tr-TR", { month: "short", timeZone: "Europe/Istanbul" });
const numericDate = new Intl.DateTimeFormat("tr-TR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Istanbul" });

function Ring({ value, accent = false, children }) {
  const angle = value * Math.PI / 50;
  return <div className={"ring dash-ring" + (accent ? " ring-lime" : "")} data-progress={value > 0}
    style={{ "--value": value + "%", "--cap-x": (50 + Math.sin(angle) * 46) + "%", "--cap-y": (50 - Math.cos(angle) * 46) + "%" }}>
    <div className="ring-inner">{children}</div>
  </div>;
}

function EventsCalendar({ events, today }) {
  const [year, month, date] = today.split("-").map(Number);
  const [shown, setShown] = useState(new Date(year, month - 1, 1));
  const [selected, setSelected] = useState(dateKey(year, month - 1, date));
  const y = shown.getFullYear();
  const m = shown.getMonth();
  const start = (new Date(y, m, 1).getDay() + 6) % 7;
  const count = new Date(y, m + 1, 0).getDate();
  const selectedEvents = events.filter(event => event.date.startsWith(selected));
  return <Card title="Etkinlik Takvimi" className="dash-calendar">
    <div className="calendar-control">
      <strong aria-live="polite">{new Intl.DateTimeFormat("tr-TR", { month: "long", year: "numeric" }).format(shown)}</strong>
      <div>
        <button className="icon-button" aria-label="Önceki ay" onClick={() => setShown(new Date(y, m - 1, 1))}><ChevronLeft size={17} /></button>
        <button className="icon-button" aria-label="Sonraki ay" onClick={() => setShown(new Date(y, m + 1, 1))}><ChevronRight size={17} /></button>
      </div>
    </div>
    <div className="calendar-grid">
      {["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"].map(label => <span key={label}>{label}</span>)}
      {Array.from({ length: start }, (_, i) => <span key={"empty" + i} />)}
      {Array.from({ length: count }, (_, i) => {
        const value = dateKey(y, m, i + 1);
        const hasEvent = events.some(event => event.date.startsWith(value));
        return <button key={value} className={hasEvent ? "day-with-event" : undefined}
          aria-label={longDate(value)} aria-current={value === today ? "date" : undefined}
          aria-pressed={selected === value} onClick={() => setSelected(value)}>
          {i + 1}{hasEvent && <i />}
        </button>;
      })}
    </div>
    <ul className="plain-list calendar-events">
      {selectedEvents.length ? selectedEvents.map(event => <li key={event.id}>{event.name}</li>) : <li>Seçili günde etkinlik yok.</li>}
    </ul>
  </Card>;
}

function Demographics({ records }) {
  const [tab, setTab] = useState("Cinsiyet");
  const education = tab === "Eğitim";
  const bounds = [[0, 17], [18, 24], [25, 34], [35, 44], [45, 54], [55, 120]];
  let labels = bounds.map(([min, max]) => max === 120 ? "55+" : min + "–" + max);
  const byAge = items => bounds.map(([min, max]) => items.filter(row => row.age !== null && row.age >= min && row.age <= max).length);
  let series;
  if (tab === "Eğitim") {
    labels = [...new Set(records.map(row => row.education).filter(Boolean))];
    series = [{ name: "Gönüllü", values: labels.map(label => records.filter(row => row.education === label).length) }];
  } else if (tab === "Durum") {
    series = [{ name: "Aktif", values: byAge(records.filter(row => row.active)) }, { name: "Pasif", values: byAge(records.filter(row => !row.active)) }];
  } else {
    series = ["Kadın", "Erkek"].map((name, index) => ({
      name, color: attendanceColors[index], values: byAge(records.filter(row => row.gender === name)),
    }));
  }
  return <Card title="Demografik Gönüllü Dağılımı" subtitle={education ? "Eğitim düzeyine göre" : "Yaş gruplarına göre"}
    actions={<Tabs label="Demografi" value={tab} options={["Cinsiyet", "Eğitim", "Durum"]} onChange={setTab} />}>
    <SeriesChart labels={labels} series={series} label="Demografik gönüllü dağılımı" type="bar"
      legendAlignment="start" maxBarThickness={20} />
  </Card>;
}

function UpcomingEvents({ events, province }) {
  return <Card title="Yaklaşan Etkinlikler">
    {events.length ? <ul className="plain-list dash-upcoming">
      {events.slice(0, 5).map(event => <li key={event.id}>
        <time className="dash-event-date" dateTime={event.date.slice(0, 10)}>
          <strong>{Number(event.date.slice(8, 10))}</strong>
          <small>{monthBadge.format(new Date(event.date)).toLocaleUpperCase("tr-TR")}</small>
        </time>
        <div><strong>{event.name}</strong><span><MapPin size={12} /> {province}</span></div>
        <span className="dash-event-status">Planlandı</span>
      </li>)}
    </ul> : <p className="empty">Yaklaşan etkinlik yok.</p>}
  </Card>;
}

function PendingItems({ pending, upcoming }) {
  return <Card title="Bekleyen İşler" subtitle="Sizin onayınızı ya da girişinizi bekleyenler">
    <ul className="plain-list dash-tasks">
      <li><a href="#applications">
        <span className="dash-task-icon" data-tone="blue"><Inbox size={17} /></span>
        <span><strong>{formatNumber(pending)}</strong> incelenecek başvuru</span><ChevronRight size={16} />
      </a></li>
      <li><a href="#events">
        <span className="dash-task-icon"><Calendar size={17} /></span>
        <span><strong>{formatNumber(upcoming)}</strong> yaklaşan etkinlik</span><ChevronRight size={16} />
      </a></li>
    </ul>
  </Card>;
}

function RecentVolunteers({ volunteers, province }) {
  return <Card className="dash-recent" title="Son Eklenen Gönüllüler"
    actions={<a className="dash-card-link" href="#volunteers">Tümünü gör <ChevronRight size={15} /></a>}>
    {volunteers.length ? <div className="table-scroll"><table>
      <thead><tr><th>Tarih</th><th>İsim</th><th>İl</th><th>Cinsiyet</th><th>Yaş</th></tr></thead>
      <tbody>{volunteers.map(row => <tr key={row.id}>
        <td>{numericDate.format(new Date(row.createdAt))}</td>
        <td><a className="dash-person" href={volunteerProfileHref(row.id)}>
          <VolunteerAvatar volunteer={row} /><span>{row.name}</span>
        </a></td>
        <td>{province}</td><td>{row.gender || "—"}</td><td>{row.age ?? "—"}</td>
      </tr>)}</tbody>
    </table></div> : <p className="empty">Henüz gönüllü yok.</p>}
  </Card>;
}

function DashboardContent({ session, data }) {
  const [view, setView] = useState("Genel");
  const { monthly = emptyMonthly, attendance } = data;
  const chart = useMemo(() => view === "Genel"
    ? [{ name: "Toplam gönüllü", values: monthly.total }]
    : [{ name: "Kadın", values: monthly.women }, { name: "Erkek", values: monthly.men }], [monthly, view]);
  const doneRate = data.planned ? Math.round(data.completed * 100 / data.planned) : 0;
  const upcoming = data.calendar.filter(event => event.status === "SCHEDULED" && event.date.slice(0, 10) >= data.today);
  const attendanceSeries = [{
    name: "Katılan", values: attendance.map(event => event.count),
    barColors: attendance.map((_, index) => attendanceColors[index % attendanceColors.length]),
  }];
  return <div className="stack dashboard">
    <div className="dash-hero">
      <div><span className="eyebrow">{session.province} · {longDate(data.today)}</span><h1>{session.organization.name}</h1></div>
      <div className="quick">{quickLinks.map(([Icon, label, route]) =>
        <a className="quick-btn" href={"#" + route} key={route}><Icon size={19} strokeWidth={1.8} />{label}</a>
      )}</div>
    </div>
    <div className="dash-top">
      <Card className="kpi-card" title="Aktif Gönüllü">
        <div className="kpi-ring">
          <Ring value={data.total ? data.active * 100 / data.total : 0}>
            <strong>{formatNumber(data.active)}</strong><small>/ {formatNumber(data.total)}</small>
          </Ring>
          <ul className="plain-list kpi-notes">
            <li><b>{formatNumber(data.regular)}</b><span>gönüllü düzenli olarak etkinliklere katılıyor</span></li>
            <li><b>{formatNumber(data.active - data.regular)}</b><span>bir ya da daha az etkinliğe katıldı</span></li>
          </ul>
        </div>
      </Card>
      <Card className="kpi-card" title="Tamamlanmış Etkinlikler">
        <div className="kpi-ring">
          <Ring accent value={doneRate}><strong>%{doneRate}</strong></Ring>
          <div className="metric-note">
            <b>{doneRate === 100 ? "Tamamlandı" : doneRate >= 50 ? "Yolun yarısındasınız" : data.planned ? "İlerleme durumunuz" : "Etkinlik planı"}</b>
            <p>{data.year} için planlanan {data.planned} etkinliğin {data.completed} tanesi tamamlandı.</p>
            <a href="#events">Etkinliklere git <ArrowRight size={14} /></a>
          </div>
        </div>
      </Card>
      <Card className="monthly-card" title="Toplam Gönüllü Sayısı" subtitle="Son 12 ay, kümülatif"
        actions={<Tabs value={view} options={["Genel", "Cinsiyet"]} label="Gönüllü sayısı" onChange={setView} />}>
        <SeriesChart labels={monthly.labels} series={chart} label="Son 12 ayın toplam gönüllü sayısı" showLastPoint />
      </Card>
    </div>
    <div className="dash-attendance-row">
      <Card title="Etkinlik Katılım Oranları" subtitle="Son tamamlanan etkinliklerde katılan gönüllü"
        actions={<a className="dash-card-link" href="#reports/events">Rapor</a>}>
        {attendance.length
          ? <SeriesChart labels={attendance.map(event => event.name)} series={attendanceSeries}
            label="Etkinlik katılımı" type="bar" maxBarThickness={42} />
          : <p className="empty">Henüz tamamlanan etkinlik yok.</p>}
      </Card>
      <PendingItems pending={data.pending} upcoming={upcoming.length} />
    </div>
    <div className="dash-overview-row">
      <Demographics records={data.demographic} />
      <RecentVolunteers volunteers={data.recent} province={session.province} />
    </div>
    <div className="dash-calendar-row">
      <EventsCalendar events={data.calendar} today={data.today} />
      <UpcomingEvents events={upcoming} province={session.province} />
    </div>
  </div>;
}

export function Dashboard({ session }) {
  const result = usePanelData("/dashboard");
  return <DataState {...result}>{data => <DashboardContent session={session} data={data} />}</DataState>;
}
