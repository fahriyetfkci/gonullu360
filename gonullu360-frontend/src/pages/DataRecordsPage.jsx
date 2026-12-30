import React, { useEffect, useMemo, useRef, useState } from "react";
import { G360Dialog } from "../components/G360PageShell";
import MenuIcon from "../components/MenuIcon";
import Navbar from "../components/Navbar";
import Sidebar, { normalizedPanelRole } from "../components/Sidebar";
import { getDataEntryProvincesApi, getStoredUser } from "../services/api";
import {
  addReportTask,
  errorMessage,
  getDataUploadWithRows,
  getDataUploads,
  getReportTasks,
  isReportOverdue,
  loadDataUploads,
  loadReportTasks,
  removeDataUpload,
  removeReportTask,
  STORE_CHANGE_EVENT,
  updateDataUpload,
  updateReportTask,
} from "../services/localStore";
import "./DataRecordsPage.css";

const REPORT_TYPES = ["Haftalık Rapor", "Aylık Etkinlik Raporu", "Gönüllü Takibi Raporu", "Birim Raporu", "Bölge Faaliyet Raporu"];
const PREVIEW_PAGE_SIZE = 50;

const formatDate = (value) => {
  if (!value) return "—";
  const date = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("tr-TR");
};
const formatSize = (bytes = 0) => (bytes > 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

function useStoreData(includeUploads) {
  const [uploads, setUploads] = useState(() => (includeUploads ? getDataUploads() : []));
  const [tasks, setTasks] = useState(() => getReportTasks());
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    const refresh = () => {
      if (!active) return;
      if (includeUploads) setUploads(getDataUploads());
      setTasks(getReportTasks());
    };
    window.addEventListener(STORE_CHANGE_EVENT, refresh);
    const loaders = [loadReportTasks(), ...(includeUploads ? [loadDataUploads()] : [])];
    Promise.all(loaders)
      .then(() => { if (active) { refresh(); setLoading(false); } })
      .catch(() => { if (active) setLoading(false); });
    return () => {
      active = false;
      window.removeEventListener(STORE_CHANGE_EVENT, refresh);
    };
  }, [includeUploads]);
  return { uploads, tasks, loading };
}

export default function DataRecordsPage() {
  const isProvinceManager = normalizedPanelRole(getStoredUser()?.role) === "IL_SORUMLUSU";
  const { uploads, tasks, loading } = useStoreData(!isProvinceManager);
  const [tab, setTab] = useState(() => {
    const storedTab = sessionStorage.getItem("gonullu360.data-records.tab") || "todo";
    return isProvinceManager && storedTab === "rejected" ? "todo" : storedTab;
  });
  const [showAllTodo, setShowAllTodo] = useState(false);
  const [creating, setCreating] = useState(false);
  const [previewUpload, setPreviewUpload] = useState(null);
  const [reportingTask, setReportingTask] = useState(null);
  const [message, setMessage] = useState("");
  const [actionError, setActionError] = useState("");
  const flashTimer = useRef(null);

  useEffect(() => { sessionStorage.setItem("gonullu360.data-records.tab", tab); }, [tab]);

  const todoTasks = tasks.filter((task) => task.status === "todo");
  const overdueTasks = todoTasks.filter(isReportOverdue);
  const upcomingTasks = todoTasks.filter((task) => !isReportOverdue(task)).sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)));
  const pendingUploads = isProvinceManager ? [] : uploads.filter((item) => item.status === "pending");
  const pendingTasks = tasks.filter((task) => task.status === "pending");
  const approvedUploads = isProvinceManager ? [] : uploads.filter((item) => item.status === "approved");
  const approvedTasks = tasks.filter((task) => task.status === "approved");
  const rejectedUploads = isProvinceManager ? [] : uploads.filter((item) => item.status === "rejected");

  const flash = (text) => { setMessage(text); window.clearTimeout(flashTimer.current); flashTimer.current = window.setTimeout(() => setMessage(""), 3500); };
  useEffect(() => () => window.clearTimeout(flashTimer.current), []);
  // Sunucu işlemlerini çalıştırır; başarıda mesaj, hatada uyarı gösterir.
  const act = async (operation, successText) => {
    setActionError("");
    try { await operation(); flash(successText); } catch (error) { setActionError(errorMessage(error)); }
  };

  const taskMeta = (task) => [task.region, task.period, task.responsible].filter(Boolean).join(" · ");

  const renderTaskRow = (task, { overdue = false, actions } = {}) => (
    <li className={`records-row${overdue ? " is-overdue" : ""}`} key={task.id}>
      <span className="records-row-icon" aria-hidden="true"><MenuIcon name="file" size={17} /></span>
      <div className="records-row-body">
        <strong>{task.title}</strong>
        <small>{taskMeta(task) || "—"}</small>
        {overdue && <small className="records-row-warning">Rapor teslim tarihi geçti. Sorumlu kişiyle iletişime geçin.</small>}
        {task.summary && <small title={task.summary}>Rapor: {task.summary}</small>}
      </div>
      <div className="records-row-side">
        {task.dueDate && (overdue
          ? <span className="records-date is-overdue"><em>SÜRESİ GEÇTİ</em>{formatDate(task.dueDate)}</span>
          : <span className="records-date">{formatDate(task.dueDate)}</span>)}
        {actions && <div className="records-row-actions">{actions}</div>}
      </div>
    </li>
  );

  const renderUploadRow = (upload, actions) => (
    <li className="records-row" key={upload.id}>
      <span className="records-row-icon is-success" aria-hidden="true"><MenuIcon name="upload" size={17} /></span>
      <div className="records-row-body">
        <strong>{upload.fileName}</strong>
        <small>{formatDate(upload.createdAt)} · {formatSize(upload.size)} · {upload.rowCount || 0} kayıt{upload.note ? ` · ${upload.note}` : ""}</small>
      </div>
      <div className="records-row-side">
        {actions && <div className="records-row-actions">{actions}</div>}
      </div>
    </li>
  );

  return (
    <div className="records-shell">
      <Sidebar />
      <div className="records-content">
        <Navbar />
        <main className="records-main">
          <header className="records-head">
            <div>
              <h1>Veri Girişi</h1>
              <p>{isProvinceManager ? "Kendi ilinize ait dönemsel rapor girişleri" : "Dönemsel faaliyet raporları ve toplu gönüllü yükleme"}</p>
            </div>
            {!isProvinceManager && (
              <div className="records-actions">
                <button type="button" className="g360-btn" onClick={() => { window.location.hash = "data-entry"; }}><MenuIcon name="upload" size={15} />Gönüllü listesi yükle</button>
                <button type="button" className="g360-btn g360-btn--primary" onClick={() => setCreating(true)}><MenuIcon name="plus" size={15} />Rapor görevi oluştur</button>
              </div>
            )}
          </header>

          <div className="records-tabs" role="tablist" aria-label="Veri girişi görünümü">
            <button type="button" role="tab" aria-selected={tab === "todo"} className={`records-tab ${tab === "todo" ? "active" : ""}`} onClick={() => setTab("todo")}>Girilecek <span>{loading ? "…" : todoTasks.length}</span></button>
            <button type="button" role="tab" aria-selected={tab === "pending"} className={`records-tab ${tab === "pending" ? "active" : ""}`} onClick={() => setTab("pending")}>Onay bekleyen <span>{loading ? "…" : pendingUploads.length + pendingTasks.length}</span></button>
            <button type="button" role="tab" aria-selected={tab === "approved"} className={`records-tab ${tab === "approved" ? "active" : ""}`} onClick={() => setTab("approved")}>Onaylanan <span>{loading ? "…" : approvedUploads.length + approvedTasks.length}</span></button>
            {!isProvinceManager && rejectedUploads.length > 0 && (
              <button type="button" role="tab" aria-selected={tab === "rejected"} className={`records-tab ${tab === "rejected" ? "active" : ""}`} onClick={() => setTab("rejected")}>Reddedilen <span>{rejectedUploads.length}</span></button>
            )}
          </div>

          {message && <div className="records-alert records-alert--success" role="status">{message}</div>}
          {actionError && <div className="records-alert records-alert--error" role="alert">{actionError}</div>}

          {tab === "todo" && <>
            {overdueTasks.length > 0 && (
              <section className="records-panel records-panel--danger">
                <div className="records-panel-head"><h2>Süresi geçmiş giriş</h2></div>
                <ul className="records-rows">
                  {overdueTasks.map((task) => renderTaskRow(task, {
                    overdue: true,
                    actions: <>
                      <span className="g360-badge g360-badge--danger">● Gecikti</span>
                      <button type="button" className="g360-btn g360-btn--sm" onClick={() => setReportingTask(task)}>Rapor gir</button>
                    </>,
                  }))}
                </ul>
              </section>
            )}

            <section className="records-panel">
              <div className="records-panel-head"><h2>Girilecek raporlar</h2></div>
              {upcomingTasks.length === 0 ? (
                <div className="records-empty" aria-busy={loading || undefined}>
                  {loading ? (
                    <strong>Raporlar yükleniyor…</strong>
                  ) : (
                    <>
                      <strong>Girilecek rapor bulunmuyor.</strong>
                      {isProvinceManager ? "İlinize atanmış girilecek rapor görevi bulunmuyor." : "“Rapor görevi oluştur” ile yeni bir rapor görevi tanımlayabilirsiniz."}
                    </>
                  )}
                </div>
              ) : (
                <>
                  <ul className="records-rows">
                    {(showAllTodo ? upcomingTasks : upcomingTasks.slice(0, 6)).map((task) => renderTaskRow(task, {
                      actions: <>
                        <span className="g360-badge g360-badge--warning">● Bekliyor</span>
                        <button type="button" className="g360-btn g360-btn--sm" onClick={() => setReportingTask(task)}>Rapor gir</button>
                      </>,
                    }))}
                  </ul>
                  {upcomingTasks.length > 6 && (
                    <div className="records-more">
                      <button type="button" className="records-linkbtn" onClick={() => setShowAllTodo((value) => !value)}>
                        {showAllTodo ? "Daha az göster ↑" : "Detay görüntüle ↓"}
                      </button>
                    </div>
                  )}
                </>
              )}
            </section>

            {!isProvinceManager && (
              <section className="records-panel records-upload-cta">
                <div className="records-cta">
                  <span className="records-row-icon is-success" aria-hidden="true"><MenuIcon name="upload" size={17} /></span>
                  <div className="records-row-body">
                    <strong>Gönüllü listenizi toplu yükleyin</strong>
                    <small>Excel (.xlsx) ya da CSV dosyasını yükleyin; yüklenen dosyalar onaylandıktan sonra burada listelenir.</small>
                  </div>
                  <button type="button" className="g360-btn" onClick={() => { window.location.hash = "data-entry"; }}>Dosya seç</button>
                </div>
              </section>
            )}
          </>}

          {tab === "pending" && <>
            {!isProvinceManager && (
              <section className="records-panel">
                <div className="records-panel-head"><div><h2>Onay bekleyen veri yüklemeleri</h2><p>Veri Yükle sayfasından gönderilen dosyalar</p></div></div>
                {pendingUploads.length === 0 ? <div className="records-empty">Onay bekleyen veri yüklemesi yok.</div> : (
                  <ul className="records-rows">
                    {pendingUploads.map((upload) => renderUploadRow(upload, <>
                      <span className="g360-badge g360-badge--warning">Onay bekliyor</span>
                      <button type="button" className="g360-btn g360-btn--sm" onClick={() => setPreviewUpload(upload)}>Görüntüle</button>
                      <button type="button" className="g360-btn g360-btn--sm g360-btn--danger" onClick={() => act(() => updateDataUpload(upload.id, { status: "rejected" }), "Veri yüklemesi reddedildi.")}>Reddet</button>
                      <button type="button" className="g360-btn g360-btn--sm g360-btn--primary" onClick={() => act(() => updateDataUpload(upload.id, { status: "approved" }), "Veri yüklemesi onaylandı.")}>Onayla</button>
                    </>))}
                  </ul>
                )}
              </section>
            )}
            <section className="records-panel">
              <div className="records-panel-head"><h2>Onay bekleyen raporlar</h2></div>
              {pendingTasks.length === 0 ? <div className="records-empty" aria-busy={loading || undefined}>{loading ? <strong>Raporlar yükleniyor…</strong> : "Onay bekleyen rapor yok."}</div> : (
                <ul className="records-rows">
                  {pendingTasks.map((task) => renderTaskRow(task, {
                    actions: isProvinceManager
                      ? <span className="g360-badge g360-badge--warning">Onay bekliyor</span>
                      : <>
                          <button type="button" className="g360-btn g360-btn--sm" onClick={() => act(() => updateReportTask(task.id, { status: "todo" }), "Rapor düzeltme için geri gönderildi.")}>Geri gönder</button>
                          <button type="button" className="g360-btn g360-btn--sm g360-btn--primary" onClick={() => act(() => updateReportTask(task.id, { status: "approved" }), "Rapor onaylandı.")}>Onayla</button>
                        </>,
                  }))}
                </ul>
              )}
            </section>
          </>}

          {tab === "approved" && <>
            {!isProvinceManager && (
              <section className="records-panel">
                <div className="records-panel-head"><h2>Onaylanan veri yüklemeleri</h2></div>
                {approvedUploads.length === 0 ? <div className="records-empty">Henüz onaylanan veri yüklemesi yok.</div> : (
                  <ul className="records-rows">
                    {approvedUploads.map((upload) => renderUploadRow(upload, <>
                      <span className="g360-badge g360-badge--success">Onaylandı</span>
                      <button type="button" className="g360-btn g360-btn--sm" onClick={() => setPreviewUpload(upload)}>Görüntüle</button>
                    </>))}
                  </ul>
                )}
              </section>
            )}
            <section className="records-panel">
              <div className="records-panel-head"><h2>Onaylanan raporlar</h2></div>
              {approvedTasks.length === 0 ? <div className="records-empty" aria-busy={loading || undefined}>{loading ? <strong>Raporlar yükleniyor…</strong> : "Henüz onaylanan rapor yok."}</div> : (
                <ul className="records-rows">
                  {approvedTasks.map((task) => renderTaskRow(task, {
                    actions: <span className="g360-badge g360-badge--success">Onaylandı</span>,
                  }))}
                </ul>
              )}
            </section>
          </>}

          {tab === "rejected" && !isProvinceManager && (
            <section className="records-panel">
              <div className="records-panel-head"><h2>Reddedilen veri yüklemeleri</h2></div>
              {rejectedUploads.length === 0 ? <div className="records-empty">Reddedilen veri yüklemesi yok.</div> : (
                <ul className="records-rows">
                  {rejectedUploads.map((upload) => renderUploadRow(upload, <>
                    <button type="button" className="g360-btn g360-btn--sm" onClick={() => setPreviewUpload(upload)}>Görüntüle</button>
                    <button type="button" className="g360-btn g360-btn--sm" onClick={() => act(() => updateDataUpload(upload.id, { status: "pending" }), "Yükleme yeniden onaya alındı.")}>Yeniden değerlendir</button>
                    <button type="button" className="g360-btn g360-btn--sm g360-btn--danger" onClick={() => { if (window.confirm(`“${upload.fileName}” kaydını silmek istiyor musunuz?`)) act(() => removeDataUpload(upload.id), "Yükleme silindi."); }}>Sil</button>
                  </>))}
                </ul>
              )}
            </section>
          )}
        </main>
      </div>

      {creating && <CreateTaskDialog onClose={() => setCreating(false)} onCreated={() => { setCreating(false); setTab("todo"); flash("Rapor görevi oluşturuldu."); }} />}
      {reportingTask && <SubmitReportDialog task={reportingTask} allowDelete={!isProvinceManager} onClose={() => setReportingTask(null)} onSubmitted={() => { setReportingTask(null); flash("Rapor onaya gönderildi."); }} />}
      {previewUpload && <UploadPreviewDialog upload={previewUpload} onClose={() => setPreviewUpload(null)} />}
    </div>
  );
}

function CreateTaskDialog({ onClose, onCreated }) {
  const [form, setForm] = useState({ title: REPORT_TYPES[0], region: "", period: "", responsible: "", dueDate: "", provinceId: "" });
  const [provinces, setProvinces] = useState([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const change = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));

  useEffect(() => {
    let active = true;
    getDataEntryProvincesApi()
      .then((items) => { if (active) setProvinces(Array.isArray(items) ? items : []); })
      .catch(() => { if (active) setProvinces([]); });
    return () => { active = false; };
  }, []);

  const submit = async () => {
    if (!form.title.trim() || !form.dueDate) return setError("Rapor türü ve teslim tarihi zorunludur.");
    setSaving(true);
    try {
      await addReportTask({
        ...form,
        title: form.title.trim(),
        provinceId: form.provinceId ? Number(form.provinceId) : null,
      });
      onCreated();
    } catch (storeError) { setError(errorMessage(storeError, "Rapor görevi oluşturulamadı.")); }
    finally { setSaving(false); }
  };

  return (
    <G360Dialog
      eyebrow="VERİ GİRİŞİ"
      title="Rapor görevi oluştur"
      onClose={onClose}
      footer={<><span className="g360-feedback" style={{ color: "var(--g360-danger-text)" }}>{error}</span><button type="button" className="g360-btn" onClick={onClose}>Vazgeç</button><button type="button" className="g360-btn g360-btn--primary" disabled={saving} onClick={submit}>{saving ? "Kaydediliyor…" : "Oluştur"}</button></>}
    >
      <div className="g360-form-grid">
        <label className="g360-field">Rapor türü
          <input className="g360-input" list="g360-report-types" value={form.title} onChange={change("title")} />
          <datalist id="g360-report-types">{REPORT_TYPES.map((type) => <option key={type} value={type} />)}</datalist>
        </label>
        <label className="g360-field">İl (atanacak)
          <select className="g360-input" value={form.provinceId} onChange={change("provinceId")}>
            <option value="">Tüm kurum / il atanmadı</option>
            {provinces.map((province) => <option key={province.id} value={province.id}>{province.name}</option>)}
          </select>
        </label>
        <label className="g360-field">Bölge / Birim<input className="g360-input" value={form.region} onChange={change("region")} placeholder="ör. İstanbul" /></label>
        <label className="g360-field">Dönem<input className="g360-input" value={form.period} onChange={change("period")} placeholder="ör. Kasım 2026" /></label>
        <label className="g360-field">Sorumlu<input className="g360-input" value={form.responsible} onChange={change("responsible")} placeholder="Ad Soyad" /></label>
        <label className="g360-field">Teslim tarihi<input className="g360-input" type="date" value={form.dueDate} onChange={change("dueDate")} /></label>
      </div>
    </G360Dialog>
  );
}

function SubmitReportDialog({ task, allowDelete = true, onClose, onSubmitted }) {
  const [summary, setSummary] = useState(task.summary || "");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const submit = async () => {
    if (!summary.trim()) return setError("Lütfen rapor özetini yazın.");
    setSaving(true);
    try {
      await updateReportTask(task.id, { status: "pending", summary: summary.trim() });
      onSubmitted();
    } catch (storeError) { setError(errorMessage(storeError, "Rapor gönderilemedi.")); }
    finally { setSaving(false); }
  };
  return (
    <G360Dialog
      eyebrow="RAPOR GİRİŞİ"
      title={task.title}
      subtitle={[task.region, task.period].filter(Boolean).join(" · ")}
      onClose={onClose}
      footer={<>
        <span className="g360-feedback" style={{ color: "var(--g360-danger-text)" }}>{error}</span>
        {allowDelete && <button type="button" className="g360-btn g360-btn--danger" onClick={async () => {
          if (!window.confirm("Bu rapor görevini silmek istiyor musunuz?")) return;
          try { await removeReportTask(task.id); onClose(); } catch (storeError) { setError(errorMessage(storeError, "Görev silinemedi.")); }
        }}>Görevi sil</button>}
        <button type="button" className="g360-btn" onClick={onClose}>Vazgeç</button>
        <button type="button" className="g360-btn g360-btn--primary" disabled={saving} onClick={submit}><MenuIcon name="send" size={14} />{saving ? "Gönderiliyor…" : "Onaya gönder"}</button>
      </>}
    >
      <label className="g360-field">Rapor özeti
        <textarea className="g360-textarea" rows={6} value={summary} onChange={(event) => setSummary(event.target.value)} placeholder="Dönem içindeki faaliyetleri, katılımcı sayılarını ve önemli gelişmeleri yazın…" />
      </label>
    </G360Dialog>
  );
}

function UploadPreviewDialog({ upload: summary, onClose }) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [detail, setDetail] = useState(null);
  const [loadError, setLoadError] = useState("");
  useEffect(() => {
    let active = true;
    getDataUploadWithRows(summary.id)
      .then((data) => { if (active) setDetail(data); })
      .catch((error) => { if (active) setLoadError(errorMessage(error, "Yüklenen veri alınamadı.")); });
    return () => { active = false; };
  }, [summary.id]);
  const upload = detail || { ...summary, columns: [], rows: [] };
  const rows = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("tr-TR");
    const all = upload.rows || [];
    return query ? all.filter((row) => row.some((cell) => String(cell).toLocaleLowerCase("tr-TR").includes(query))) : all;
  }, [upload, search]);
  const totalPages = Math.max(1, Math.ceil(rows.length / PREVIEW_PAGE_SIZE));
  const visible = rows.slice((page - 1) * PREVIEW_PAGE_SIZE, page * PREVIEW_PAGE_SIZE);

  return (
    <G360Dialog wide eyebrow="YÜKLENEN VERİ" title={upload.fileName} subtitle={`${formatDate(upload.createdAt)} · ${upload.rowCount || 0} kayıt`} onClose={onClose}>
      {upload.note && <div className="g360-alert g360-alert--info">{upload.note}</div>}
      {loadError && <div className="g360-alert g360-alert--error">{loadError}</div>}
      {!detail && !loadError ? <div className="g360-empty">Veriler yükleniyor…</div> : (upload.columns || []).length === 0 ? (
        <div className="g360-empty">Bu dosya için görüntülenebilir veri bulunmuyor.</div>
      ) : <>
        <input className="g360-input" style={{ maxWidth: 280, marginBottom: 12 }} value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Kayıtlarda ara…" />
        <div className="g360-table-wrap" style={{ maxHeight: 420, overflowY: "auto", border: "1px solid var(--g360-neutral-soft)", borderRadius: 10 }}>
          <table className="g360-table">
            <thead><tr><th>#</th>{upload.columns.map((column, index) => <th key={`${column}-${index}`}>{column}</th>)}</tr></thead>
            <tbody>
              {visible.map((row, rowIndex) => (
                <tr key={rowIndex}><td style={{ color: "var(--g360-text-placeholder)" }}>{(page - 1) * PREVIEW_PAGE_SIZE + rowIndex + 1}</td>{row.map((cell, cellIndex) => <td key={cellIndex}>{cell}</td>)}</tr>
              ))}
            </tbody>
          </table>
          {!visible.length && <div className="g360-empty">Aramayla eşleşen kayıt yok.</div>}
        </div>
        <div className="g360-pagination">
          <span>{rows.length} kayıt</span>
          {totalPages > 1 && <div>
            <button type="button" className="g360-btn g360-btn--sm" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>‹</button>
            <span>{page} / {totalPages}</span>
            <button type="button" className="g360-btn g360-btn--sm" disabled={page >= totalPages} onClick={() => setPage((value) => value + 1)}>›</button>
          </div>}
        </div>
      </>}
    </G360Dialog>
  );
}
