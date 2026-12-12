import React, { useEffect, useState } from "react";
import { ArrowRight, Clock3, Layers3, MapPin, Search, Users } from "lucide-react";
import { DataState, formatNumber, usePanelData } from "./shared";
import { VolunteerAvatar, volunteerProfileHref } from "./volunteer-identity";
import "./volunteer-search.css";

export function VolunteerSearch() {
  const [query, setQuery] = useState("");
  const [term, setTerm] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setTerm(query.trim()), 150);
    return () => clearTimeout(timer);
  }, [query]);
  const overview = usePanelData("/search");
  const matches = usePanelData(term.length >= 2 ? "/search?q=" + encodeURIComponent(term) : null);
  const showMatches = query.trim().length >= 2;
  const stats = overview.data?.stats;
  return <div className="search-page">
    <section className="search-center">
      <h1>Gönüllü Ara</h1>
      <label className="search-box"><Search size={17} aria-hidden="true" />
        <input type="search" maxLength={120} aria-label="Gönüllü ara" value={query} autoFocus
          placeholder="ID, isim soyisim, telefon numarası…" onChange={event => setQuery(event.target.value)} />
      </label>
      {showMatches && <div className="search-results" aria-live="polite">
        {query.trim() === term && <DataState {...matches}>{({ results }) =>
          results.length ? <ul className="plain-list">{results.map(person =>
            <li key={person.id}><a href={volunteerProfileHref(person.id)}>
              <VolunteerAvatar volunteer={person} className="search-avatar" />
              <span><strong>{person.name}</strong><small>{[person.code || person.id, person.district].filter(Boolean).join(" · ")}</small></span>
              <ArrowRight size={17} />
            </a></li>
          )}</ul> : <p className="empty">Eşleşen gönüllü bulunamadı.</p>
        }</DataState>}
      </div>}
    </section>
    <div className="search-metrics">
      {[[Users, "teal", "Aktif gönüllü", stats ? formatNumber(stats.active) : "—"],
        [MapPin, "lime", "En fazla gönüllü", stats?.total ? stats.province : "—", stats ? formatNumber(stats.total) + " gönüllü" : undefined],
        [Clock3, "blue", "Ortalama yaş", stats?.averageAge != null ? formatNumber(Math.round(stats.averageAge * 10) / 10) : "—"],
        [Layers3, "amber", "En fazla gönüllü grubu", stats?.largestGroup ?? "—"]].map(([Icon, tone, label, value, detail]) =>
        <div className="card search-metric" key={label}>
          <span className="search-metric-icon" data-tone={tone} aria-hidden="true"><Icon size={18} strokeWidth={1.75} /></span>
          <div><span>{label}</span><strong>{value}</strong>{detail && <small>{detail}</small>}</div>
        </div>
      )}
    </div>
  </div>;
}
