import React, { useState } from "react";
import { Activity, Calendar, Check, Clock3, FileSpreadsheet, FileText, UserRoundPlus, Users } from "lucide-react";
import { panelApi } from "./api";
import { Card, DataState, SeriesChart, formatNumber, usePanelData } from "./shared";
import { VolunteerAvatar, volunteerProfileHref } from "./volunteer-identity";
import "./reports.css";

const views = {
  Genel: ["general", "Genel Rapor"], Etkinlik: ["events", "Etkinlik Raporu"],
  "Gönüllü takibi": ["volunteers", "Gönüllü Takip Raporu"],
};
const dateFormat = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Europe/Istanbul" });
const dateLabel = value => value.split("-").reverse().join(".");
const presets = [["30", "Son 30 gün"], ["90", "Son 90 gün"], ["365", "Son 12 ay"], ["ytd", "Bu yıl"], ["all", "Tüm zamanlar"], ["custom", "Özel aralık"]];
const palette = ["#0b978d", "#e9951e", "#5969de", "#c84d7b", "#739c35", "#6e8a8c"];

function ReportMetrics({ totals }) {
  return <div className="report-metrics">
    {[
      [Users, "Toplam gönüllü", formatNumber(totals.volunteers), "teal"],
      [UserRoundPlus, "Dönemde yeni", formatNumber(totals.newVolunteers), "lime"],
      [Activity, "Aktif oranı", "%" + totals.activeRate, "blue"],
      [Calendar, "Tamamlanan etkinlik", formatNumber(totals.events), "amber"],
      [Check, "Katılım oranı", "%" + totals.rate, "teal", formatNumber(totals.attended) + " / " + formatNumber(totals.registered) + " kayıt"],
      [Clock3, "Gönüllülük saati", formatNumber(totals.hours), "lime"],
    ].map(([Icon, label, value, tone, detail]) => <div className="card report-metric" key={label}>
      <span className="report-metric-icon" data-tone={tone}><Icon size={19} strokeWidth={1.8} /></span>
      <div><span>{label}</span><strong>{value}</strong>{detail && <small>{detail}</small>}</div>
    </div>)}
  </div>;
}

function Breakdown({ groups, center, label }) {
  const total = groups.reduce((sum, row) => sum + row.count, 0);
  let cursor = 0;
  const stops = groups.flatMap((row, index) => {
    if (!row.count || !total) return [];
    const color = palette[index % palette.length];
    const start = cursor;
    cursor += row.count * 100 / total;
    return [color + " " + start + "% " + cursor + "%"];
  });
  const background = stops.length > 1 ? "conic-gradient(" + stops.join(",") + ")" : stops.length ? stops[0].split(" ")[0] : "var(--border)";
  return <div className="report-donut-column">
    <div className="report-donut" style={{ background }} role="img" aria-label={label + ": " + center}>
      <div><strong>{formatNumber(center)}</strong><small>{label}</small></div>
    </div>
    <ul className="plain-list report-donut-legend">
      {groups.map(({ label: name, count }, index) => <li key={name}>
        <span className="legend-dot" style={{ backgroundColor: palette[index % palette.length] }} />
        <span>{name}</span><b>{formatNumber(count)}</b><small>%{total ? Math.round(count * 100 / total) : 0}</small>
      </li>)}
    </ul>
  </div>;
}

function GeneralReport({ data }) {
  const { totals, monthly, gender, education } = data;
  const labels = monthly.map(row => row.name);
  return <div className="cols report-charts">
    <Card title="Aylık yeni gönüllü">
      <SeriesChart labels={labels} series={[{ name: "Yeni gönüllü", values: monthly.map(row => row.volunteers) }]}
        label="Aylık yeni gönüllü" type="bar" maxBarThickness={22} />
    </Card>
    <Card title="Aylık etkinlik katılımı">
      <SeriesChart labels={labels} series={[{ name: "Katılım", values: monthly.map(row => row.attended) }]}
        label="Aylık etkinlik katılımı" showLastPoint />
    </Card>
    <Card title="İllere göre gönüllü">
      <div className="report-province-row">
        <span>{data.province}</span>
        <div className="report-province-track" aria-hidden="true">{totals.volunteers > 0 && <i />}</div>
        <strong>{formatNumber(totals.volunteers)}</strong>
      </div>
    </Card>
    <Card title="Cinsiyet ve eğitim">
      <div className="report-breakdown">
        <Breakdown groups={gender} center={totals.volunteers} label="gönüllü" />
        <Breakdown groups={education} center={education.length} label="grup" />
      </div>
    </Card>
  </div>;
}

function EventsReport({ data }) {
  return <Card title="Etkinlik bazında katılım"><ReportTable
    headings={["Etkinlik", "Tarih", "İl", "Kayıtlı", "Katılan", "Oran", "Harcama"]} empty="Seçili dönemde tamamlanan etkinlik yok."
    rows={data.events.map(row => {
      const rate = row.registered ? Math.round(row.attended * 100 / row.registered) : 0;
      return [row.id, <strong>{row.name}</strong>, dateLabel(row.date), data.province, row.registered, row.attended,
        <span className="report-table-rate"><span aria-hidden="true"><i style={{ width: rate + "%" }} /></span>%{rate}</span>, row.expenses == null ? "—" : "₺" + formatNumber(row.expenses)];
    })} /></Card>;
}

const trackingProfileHref = id => volunteerProfileHref(id) + "?from=tracking";

function TrackingPerson({ volunteer, showAvatar = false }) {
  return <a className="report-person-link" href={trackingProfileHref(volunteer.id)}>
    {showAvatar && <VolunteerAvatar volunteer={volunteer} />}
    <span>{volunteer.name}</span>
  </a>;
}

function VolunteersReport({ data }) {
  return <div className="cols">
    <Card className="tracking-card" title="En aktif gönüllüler" subtitle="Gönüllülük saatine göre"><ReportTable
      className="tracking-table active-volunteers" headings={["#", "Gönüllü", "İl", "Etkinlik", "Saat"]}
      rowHref={trackingProfileHref} empty="Bu dönemde etkinlik katılımı yok."
      rows={data.mostActive.map((row, index) => [
        row.id, index + 1, <TrackingPerson volunteer={row} showAvatar />, data.province, row.attended, <strong>{row.hours}</strong>,
      ])} /></Card>
    <Card className="tracking-card" title="Kopma riski" subtitle="Aktif görünen ama 4 aydır etkinliğe katılmayanlar"><ReportTable
      className="tracking-table risk-volunteers" rowHref={trackingProfileHref}
      headings={["Gönüllü", "İl", "Son katılım"]} empty="Kopma riski görülen gönüllü yok."
      rows={data.atRisk.map(row => [row.id, <TrackingPerson volunteer={row} />, data.province, row.lastEvent ? dateLabel(row.lastEvent) : "Hiç katılmadı"])} />
      {data.totals.inactiveRisk > data.atRisk.length && <p className="empty">ve {data.totals.inactiveRisk - data.atRisk.length} gönüllü daha.</p>}
    </Card>
  </div>;
}

function ReportTable({ headings, rows, empty, className, rowHref }) {
  if (!rows.length) return <p className="empty">{empty}</p>;
  return <div className="table-scroll"><table className={className}>
    <thead><tr>{headings.map(heading => <th key={heading}>{heading}</th>)}</tr></thead>
    <tbody>{rows.map(([id, ...cells]) => <tr key={id} onClick={rowHref ? event => {
      if (!event.target.closest("a")) window.location.hash = rowHref(id);
    } : undefined}>{cells.map((cell, index) => <td key={headings[index]}>{cell}</td>)}</tr>)}</tbody>
  </table></div>;
}

export function Reports({ session, route }) {
  const selectedView = route.split("/")[1];
  const tab = Object.keys(views).find(label => views[label][0] === selectedView) ?? "Genel";
  const [preset, setPreset] = useState("365");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [download, setDownload] = useState({ busy: false });
  const now = dateFormat.format(new Date());
  const start = preset === "custom" ? from : preset === "all" ? "1900-01-01" : preset === "ytd"
    ? now.slice(0, 4) + "-01-01" : new Date(new Date(now).getTime() - (Number(preset) - 1) * 86400000).toISOString().slice(0, 10);
  const end = preset === "custom" ? to : now;
  const valid = start && end && start <= end && end <= now && start >= "1900-01-01";
  const [view, title] = views[tab];
  const query = new URLSearchParams({ from: start, to: end, tab: view, period: preset });
  const result = usePanelData(valid ? "/reports?" + query : null);
  const period = preset === "custom" ? valid && dateLabel(start) + " – " + dateLabel(end) : presets.find(([key]) => key === preset)[1];

  async function exportReport(format) {
    setDownload({ busy: true });
    try {
      const { blob, filename } = await panelApi("/reports/export/" + format + "?" + query, { binary: true });
      const href = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = href;
      link.download = filename || result.data.fileStem + "." + format;
      link.click();
      setTimeout(() => URL.revokeObjectURL(href), 1000);
      setDownload({ busy: false });
    } catch (error) {
      setDownload({ busy: false, error: error.message });
    }
  }

  return <div className="stack reports-page">
    <div className="report-hero">
      <div><h1>{title}</h1><p>{session.province}{period && " · " + period}</p></div>
      <div className="report-actions">
        <button className="outline-button" disabled={!result.data || download.busy} onClick={() => exportReport("xlsx")}><FileSpreadsheet size={16} /> Excel indir</button>
        <button className="primary-button" disabled={!result.data || download.busy} onClick={() => exportReport("pdf")}><FileText size={16} /> PDF indir</button>
      </div>
    </div>
    <div className="card report-filters">
      <div className="report-tabs" role="group" aria-label="Rapor türü">
        {Object.keys(views).map(label => <button key={label} aria-pressed={tab === label}
          onClick={() => { window.location.hash = label === "Genel" ? "reports" : "reports/" + views[label][0]; }}>{label}</button>)}
      </div>
      <div className="report-period">
        <select value={preset} aria-label="Rapor dönemi" onChange={event => setPreset(event.target.value)}>
          {presets.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        {preset === "custom" && <>
          <input type="date" aria-label="Başlangıç tarihi" min="1900-01-01" max={now} value={from} onChange={event => setFrom(event.target.value)} />
          <input type="date" aria-label="Bitiş tarihi" min={from || "1900-01-01"} max={now} value={to} onChange={event => setTo(event.target.value)} />
        </>}
      </div>
    </div>
    {download.error && <p className="screen-message error" role="alert">{download.error}</p>}
    {valid ? <DataState {...result}>{data => <>
      <ReportMetrics totals={data.totals} />
      {view === "general" && <GeneralReport data={data} />}
      {view === "events" && <EventsReport data={data} />}
      {view === "volunteers" && <VolunteersReport data={data} />}
    </>}</DataState> : <p className="screen-message">Rapor için geçerli bir tarih aralığı seçin.</p>}
  </div>;
}
