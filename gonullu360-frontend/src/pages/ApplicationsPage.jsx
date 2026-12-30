import React, { useEffect, useState } from "react";
import G360PageShell from "../components/G360PageShell";
import { countApplications, getApplications, getStoredUser } from "../services/api";

const PAGE_SIZE = 20;
const TIME_FILTERS = [
  { value: "tümü", label: "Tümü" },
  { value: "hafta", label: "Son 7 gün" },
  { value: "ay", label: "Son 30 gün" },
];
// Backend'in başvuru durumu olarak ürettiği ve filtrelediği değerler:
// "İşlem Bekliyor", "Reddedildi". "Aktif Gönüllü" onaylı başvurular silindiği için
// burada bir başvuru durumu olarak yer almaz; "İncelemede" için backend desteği yoktur.
const STATUS_FILTERS = ["Tümü", "İşlem Bekliyor", "Reddedildi"];

const statusClass = (status) => {
  if (status === "Reddedildi") return "g360-badge--danger";
  return "g360-badge--warning";
};

const formatDate = (value) => {
  if (!value) return "—";
  const [year, month, day] = String(value).slice(0, 10).split("-");
  return year && month && day ? `${day}.${month}.${year}` : String(value);
};

const formatDateTime = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return formatDate(value);
  return date.toLocaleString("tr-TR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const initials = (name = "") =>
  name.split(" ").filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toLocaleUpperCase("tr-TR");

export default function ApplicationsPage() {
  const normalizedRole = String(getStoredUser()?.role || "").trim().toUpperCase();
  const canReview = normalizedRole === "ADMIN" || normalizedRole === "YÖNETİCİ";
  const [applications, setApplications] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [timeFilter, setTimeFilter] = useState("tümü");
  const [statusFilter, setStatusFilter] = useState("Tümü");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => { setDebouncedSearch(search.trim()); setPage(1); }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  // Üstteki kartlar için tüm başvurulardaki gerçek sayılar. Üçü de aynı kapsamdadır:
  // zaman filtresi, arama ve durum filtresinden bağımsız genel toplamlar.
  const [counts, setCounts] = useState({ total: null, pending: null, rejected: null });
  useEffect(() => {
    let active = true;
    Promise.all([
      countApplications(""),
      countApplications("İşlem Bekliyor"),
      countApplications("Reddedildi"),
    ])
      .then(([total, pending, rejected]) => { if (active) setCounts({ total, pending, rejected }); })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    // Durum filtresi sunucuda uygulanır; böylece sayfalama ve toplam sayı filtreyle uyumlu olur.
    getApplications(page, PAGE_SIZE, encodeURIComponent(debouncedSearch), timeFilter, statusFilter === "Tümü" ? "" : statusFilter)
      .then((data) => {
        if (!active) return;
        setApplications(data?.applications || []);
        setPagination(data?.pagination || { total: 0, totalPages: 1 });
      })
      .catch(() => { if (active) setError("Başvurular yüklenemedi. Backend bağlantısını kontrol edin."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [page, debouncedSearch, timeFilter, statusFilter]);

  const visible = applications;
  const showCount = (value) => (value === null || value === undefined ? "…" : value);

  return (
    <G360PageShell
      title="Başvurular"
      subtitle={canReview
        ? "Yeni başvuran gönüllüleri inceleyin, onaylayın veya reddedin"
        : "İlinize yapılan başvuruları inceleyin"}
      actions={<a className="g360-btn g360-btn--primary" href="#data-entry">Yeni Başvuru</a>}
    >
      <div className="g360-stat-grid">
        <div className="g360-stat"><small>Toplam başvuru</small><strong>{showCount(counts.total)}</strong></div>
        <div className="g360-stat"><small>İşlem Bekliyor</small><strong>{showCount(counts.pending)}</strong></div>
        <div className="g360-stat"><small>Reddedilen</small><strong>{showCount(counts.rejected)}</strong></div>
      </div>

      <section className="g360-card">
        <div className="g360-card-head" style={{ flexWrap: "wrap" }}>
          <div className="g360-segment" role="tablist" aria-label="Zaman filtresi">
            {TIME_FILTERS.map((filter) => (
              <button key={filter.value} type="button" className={timeFilter === filter.value ? "active" : ""} onClick={() => { setTimeFilter(filter.value); setPage(1); }}>
                {filter.label}
              </button>
            ))}
          </div>
          <input className="g360-input" style={{ maxWidth: 260 }} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="İsim ara…" aria-label="Başvuru ara" />
        </div>

        <div className="g360-chips" style={{ marginBottom: 12 }}>
          {STATUS_FILTERS.map((status) => (
            <button key={status} type="button" className={`g360-chip ${statusFilter === status ? "active" : ""}`} onClick={() => { setStatusFilter(status); setPage(1); }}>{status}</button>
          ))}
        </div>

        {error && <div className="g360-alert g360-alert--error" role="alert">{error}</div>}

        <div className="g360-table-wrap">
          <table className="g360-table g360-app-table">
            <thead><tr><th>Başvuru No</th><th>Ad Soyad</th><th>Telefon</th><th>Şehir</th><th>Eğitim</th><th>Başvuru Tarihi</th><th>Durum</th><th /></tr></thead>
            <tbody>
              {!loading && visible.map((item) => (
                <tr key={item.id} style={{ cursor: "pointer" }} onClick={() => { window.location.hash = `application/${item.id}`; }}>
                  <td data-label="Başvuru No" style={{ color: "var(--g360-text-soft)" }}>#{String(item.id).padStart(5, "0")}</td>
                  <td data-label="Ad Soyad">
                    <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                      <span aria-hidden="true" style={{ width: 32, height: 32, flexShrink: 0, borderRadius: "50%", background: "var(--g360-brand-soft)", color: "var(--g360-brand-text)", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 11.5, fontWeight: 700 }}>{initials(item.name)}</span>
                      <a className="g360-app-link" href={`#application/${item.id}`} onClick={(event) => { event.stopPropagation(); window.location.hash = `application/${item.id}`; }} style={{ fontWeight: 600 }}>{item.name}</a>
                    </div>
                  </td>
                  <td data-label="Telefon" style={{ whiteSpace: "nowrap" }}>{item.phone || "—"}</td>
                  <td data-label="Şehir">{item.city || item.provinceName || "—"}</td>
                  <td data-label="Eğitim">{item.education || "—"}</td>
                  <td data-label="Başvuru Tarihi" style={{ whiteSpace: "nowrap" }}>{formatDateTime(item.applicationDate || item.created_at)}</td>
                  <td data-label="Durum"><span className={`g360-badge ${statusClass(item.status)}`}>{item.status}</span></td>
                  <td data-label="" style={{ textAlign: "right" }}>
                    <a className="g360-btn g360-btn--sm" href={`#application/${item.id}`} onClick={(event) => { event.stopPropagation(); window.location.hash = `application/${item.id}`; }} aria-label={`${item.name} başvurusunu incele`}>İncele</a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {loading && <div className="g360-empty">Başvurular yükleniyor…</div>}
          {!loading && !visible.length && !error && (
            <div className="g360-empty"><strong>Başvuru bulunamadı.</strong>Arama veya filtre seçeneklerini değiştirin.</div>
          )}
        </div>

        <div className="g360-pagination">
          <span>{visible.length} kayıt gösteriliyor · Toplam {pagination.total ?? 0} başvuru</span>
          {pagination.totalPages > 1 && (
            <div>
              <button type="button" className="g360-btn g360-btn--sm" disabled={page <= 1 || loading} onClick={() => setPage((value) => value - 1)}>‹ Önceki</button>
              <span>{page} / {pagination.totalPages}</span>
              <button type="button" className="g360-btn g360-btn--sm" disabled={page >= pagination.totalPages || loading} onClick={() => setPage((value) => value + 1)}>Sonraki ›</button>
            </div>
          )}
        </div>
      </section>
    </G360PageShell>
  );
}
