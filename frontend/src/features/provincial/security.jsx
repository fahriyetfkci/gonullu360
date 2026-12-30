import React, { useEffect, useState } from "react";
import { Database, KeyRound, LockKeyhole, Search, Shield } from "lucide-react";
import { Card, DataState, usePanelData } from "./shared";
import { initials } from "./volunteer-identity";
import "./security.css";

const timestamp = new Intl.DateTimeFormat("tr-TR", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Istanbul" });

export function Security() {
  const [query, setQuery] = useState("");
  const [term, setTerm] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setTerm(query.trim()), 150);
    return () => clearTimeout(timer);
  }, [query]);
  const overview = usePanelData("/security");
  const matches = usePanelData(term ? "/security?q=" + encodeURIComponent(term) : null);
  const logs = term ? matches : overview;
  const summary = [
    [LockKeyhole, "teal", "Bağlantı", overview.data ? overview.data.secure ? "SSL / TLS" : "HTTP" : "—"],
    [KeyRound, "lime", "Parola koruması", overview.data?.passwordProtection ?? "—"],
    [Database, "blue", "Yedekleme", "—"],
    [Shield, "amber", "KVKK rızası", overview.data?.consentRate == null ? "—" : "%" + overview.data.consentRate],
  ];
  return <div className="stack">
    <div className="security-summary">{summary.map(([Icon, tone, label, value]) =>
      <div className="card security-stat" key={label}>
        <span className="security-stat-icon" data-tone={tone} aria-hidden="true"><Icon size={17} strokeWidth={1.75} /></span>
        <div><span>{label}</span><strong>{value}</strong></div>
      </div>
    )}</div>
    <Card className="audit-card" title="İşlem kayıtları" subtitle="Sizin yaptığınız işlemler"
      actions={<label className="audit-search"><Search size={16} aria-hidden="true" /><input type="search" aria-label="İşlem kayıtlarında ara"
        value={query} maxLength={120} placeholder="Ara" onChange={event => setQuery(event.target.value)} /></label>}>
      <DataState {...logs}>{({ audits }) => audits.length ? <div className="table-scroll"><table>
        <thead><tr><th>Zaman</th><th>Kullanıcı</th><th>İşlem</th><th>Kayıt</th></tr></thead>
        <tbody>{audits.map(row => <tr key={row.id}>
          <td><time dateTime={row.createdAt}>{timestamp.format(new Date(row.createdAt))}</time></td>
          <td><span className="audit-person"><span className="audit-avatar" aria-hidden="true">{initials(row.user)}</span>{row.user}</span></td>
          <td>{row.action}</td><td>{row.target ?? "—"}</td>
        </tr>)}</tbody>
      </table></div> : <p className="empty">Kayıt yok.</p>}</DataState>
    </Card>
  </div>;
}
