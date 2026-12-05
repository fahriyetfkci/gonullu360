import React, { useEffect, useMemo, useRef, useState } from "react";
import G360PageShell, { G360Dialog } from "../components/G360PageShell";
import MenuIcon from "../components/MenuIcon";
import {
  addReportTask,
  errorMessage,
  getDataUploadWithRows,
  getDataUploads,
  getReportTasks,
  isReportOverdue,
  removeDataUpload,
  removeReportTask,
  STORE_CHANGE_EVENT,
  updateDataUpload,
  updateReportTask,
} from "../services/localStore";

const REPORT_TYPES = ["Haftalık Rapor", "Aylık Etkinlik Raporu", "Gönüllü Takibi Raporu", "Birim Raporu", "Bölge Faaliyet Raporu"];
const PREVIEW_PAGE_SIZE = 50;

const formatDate = (value) => {
  if (!value) return "—";
  const date = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("tr-TR");
};
const formatSize = (bytes = 0) => (bytes > 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

function useStoreData() {
  const [uploads, setUploads] = useState(() => getDataUploads());
  const [tasks, setTasks] = useState(() => getReportTasks());
  useEffect(() => {
    const refresh = () => { setUploads(getDataUploads()); setTasks(getReportTasks()); };
    window.addEventListener(STORE_CHANGE_EVENT, refresh);
    return () => window.removeEventListener(STORE_CHANGE_EVENT, refresh);
  }, []);
  return { uploads, tasks };
}

export default function DataRecordsPage() {
  const { uploads, tasks } = useStoreData();
  const [tab, setTab] = useState(() => sessionStorage.getItem("gonullu360.data-records.tab") || "todo");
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
  const pendingUploads = uploads.filter((item) => item.status === "pending");
  const pendingTasks = tasks.filter((task) => task.status === "pending");
  const approvedUploads = uploads.filter((item) => item.status === "approved");
  const approvedTasks = tasks.filter((task) => task.status === "approved");
  const rejectedUploads = uploads.filter((item) => item.status === "rejected");

  const flash = (text) => { setMessage(text); window.clearTimeout(flashTimer.current); flashTimer.current = window.setTimeout(() => setMessage(""), 3500); };
  useEffect(() => () => window.clearTimeout(flashTimer.current), []);
  // Sunucu işlemlerini çalıştırır; başarıda mesaj, hatada uyarı gösterir.
  const act = async (operation, successText) => {
    setActionError("");
    try { await operation(); flash(successText); } catch (error) { setActionError(errorMessage(error)); }
  };

  const taskMeta = (task) => [task.region, task.period, task.responsible].filter(Boolean).join(" · ");

  const renderTaskRow = (task, { overdue = false, actions } = {}) => (
    <div className="g360-list-row" key={task.id}>
      <span className={`g360-list-icon ${overdue ? "g360-list-icon--danger" : ""}`}><MenuIcon name="file" size={16} /></span>
      <div className="g360-list-body">
        <strong>{task.title}</strong>
        <small>{taskMeta(task) || "—"}</small>
        {overdue && <small className="g360-error-text">Rapor teslim tarihi geçti. Sorumlu kişiyle iletişime geçin.</small>}
        {task.summary && <small title={task.summary}>Rapor: {task.summary}</small>}
      </div>
      {task.dueDate && (overdue
        ? <span className="g360-date-pill g360-date-pill--danger"><em>SÜRESİ GEÇTİ</em>{formatDate(task.dueDate)}</span>
        : <span className="g360-date-pill">{formatDate(task.dueDate)}</span>)}
      {actions}
    </div>
  );

  const renderUploadRow = (upload, actions) => (
    <div className="g360-list-row" key={upload.id}>
      <span className="g360-list-icon g360-list-icon--success"><MenuIcon name="upload" size={16} /></span>
      <div className="g360-list-body">
        <strong>{upload.fileName}</strong>
        <small>{formatDate(upload.createdAt)} · {formatSize(upload.size)} · {upload.rowCount || 0} kayıt{upload.note ? ` · ${upload.note}` : ""}</small>
      </div>
      {actions}
    </div>
  );

  return (
    <G360PageShell
      title="Veri Girişi"
      subtitle="Dönemsel faaliyet raporları ve toplu gönüllü yükleme"
      actions={<>
        <button type="button" className="g360-btn" onClick={() => { window.location.hash = "data-entry"; }}><MenuIcon name="upload" size={15} />Gönüllü listesi yükle</button>
        <button type="button" className="g360-btn g360-btn--primary" onClick={() => setCreating(true)}><MenuIcon name="plus" size={15} />Rapor görevi oluştur</button>
      </>}
    >
      <div className="g360-tabs" role="tablist">
        <button type="button" role="tab" className={`g360-tab ${tab === "todo" ? "active" : ""}`} onClick={() => setTab("todo")}>Girilecek <span className="g360-count">{todoTasks.length}</span></button>
        <button type="button" role="tab" className={`g360-tab ${tab === "pending" ? "active" : ""}`} onClick={() => setTab("pending")}>Onay bekleyen <span className="g360-count">{pendingUploads.length + pendingTasks.length}</span></button>
        <button type="button" role="tab" className={`g360-tab ${tab === "approved" ? "active" : ""}`} onClick={() => setTab("approved")}>Onaylanan <span className="g360-count">{approvedUploads.length + approvedTasks.length}</span></button>
        {rejectedUploads.length > 0 && (
          <button type="button" role="tab" className={`g360-tab ${tab === "rejected" ? "active" : ""}`} onClick={() => setTab("rejected")}>Reddedilen <span className="g360-count">{rejectedUploads.length}</span></button>
        )}
      </div>

      {message && <div className="g360-alert g360-alert--success" role="status">{message}</div>}
      {actionError && <div className="g360-alert g360-alert--error" role="alert">{actionError}</div>}

      {tab === "todo" && <>
        {overdueTasks.length > 0 && (
          <section className="g360-card g360-card--danger">
            <div className="g360-card-head"><h2>Süresi geçmiş giriş</h2></div>
            {overdueTasks.map((task) => renderTaskRow(task, {
              overdue: true,
              actions: <>
                <span className="g360-badge g360-badge--danger">● Gecikti</span>
                <button type="button" className="g360-btn g360-btn--sm" onClick={() => setReportingTask(task)}>Rapor gir</button>
              </>,
            }))}
          </section>
        )}

        <section className="g360-card">
          <div className="g360-card-head"><h2>Girilecek raporlar</h2></div>
          {upcomingTasks.length === 0 ? (
            <div className="g360-empty">
              <strong>Girilecek rapor bulunmuyor.</strong>
              “Rapor görevi oluştur” ile yeni bir rapor görevi tanımlayabilirsiniz.
            </div>
          ) : (
            <>
              {(showAllTodo ? upcomingTasks : upcomingTasks.slice(0, 6)).map((task) => renderTaskRow(task, {
                actions: <>
                  <span className="g360-badge g360-badge--warning">● Bekliyor</span>
                  <button type="button" className="g360-btn g360-btn--sm" onClick={() => setReportingTask(task)}>Rapor gir</button>
                </>,
              }))}
              {upcomingTasks.length > 6 && (
                <div style={{ textAlign: "center", marginTop: 10 }}>
                  <button type="button" className="g360-btn g360-btn--sm" style={{ border: "none", color: "#0f8f7a" }} onClick={() => setShowAllTodo((value) => !value)}>
                    {showAllTodo ? "Daha az göster ↑" : "Detay görüntüle ↓"}
                  </button>
                </div>
              )}
            </>
          )}
        </section>

        <section className="g360-card">
          <div className="g360-list-row" style={{ border: "none", padding: 0 }}>
            <span className="g360-list-icon g360-list-icon--success"><MenuIcon name="upload" size={16} /></span>
            <div className="g360-list-body">
              <strong>Gönüllü listenizi toplu yükleyin</strong>
              <small>Excel (.xlsx) ya da CSV dosyasını yükleyin; yüklenen dosyalar onaylandıktan sonra burada listelenir.</small>
            </div>
            <button type="button" className="g360-btn" onClick={() => { window.location.hash = "data-entry"; }}>Dosya seç</button>
          </div>
        </section>
      </>}

      {tab === "pending" && <>
        <section className="g360-card">
          <div className="g360-card-head"><div><h2>Onay bekleyen veri yüklemeleri</h2><p className="g360-card-sub">Veri Yükle sayfasından gönderilen dosyalar</p></div></div>
          {pendingUploads.length === 0 ? <div className="g360-empty">Onay bekleyen veri yüklemesi yok.</div> : pendingUploads.map((upload) => renderUploadRow(upload, <>
            <span className="g360-badge g360-badge--warning">Onay bekliyor</span>
            <button type="button" className="g360-btn g360-btn--sm" onClick={() => setPreviewUpload(upload)}>Görüntüle</button>
            <button type="button" className="g360-btn g360-btn--sm g360-btn--danger" onClick={() => act(() => updateDataUpload(upload.id, { status: "rejected" }), "Veri yüklemesi reddedildi.")}>Reddet</button>
            <button type="button" className="g360-btn g360-btn--sm g360-btn--primary" onClick={() => act(() => updateDataUpload(upload.id, { status: "approved" }), "Veri yüklemesi onaylandı.")}>Onayla</button>
          </>))}
        </section>
        <section className="g360-card">
          <div className="g360-card-head"><h2>Onay bekleyen raporlar</h2></div>
          {pendingTasks.length === 0 ? <div className="g360-empty">Onay bekleyen rapor yok.</div> : pendingTasks.map((task) => renderTaskRow(task, {
            actions: <>
              <button type="button" className="g360-btn g360-btn--sm" onClick={() => act(() => updateReportTask(task.id, { status: "todo" }), "Rapor düzeltme için geri gönderildi.")}>Geri gönder</button>
              <button type="button" className="g360-btn g360-btn--sm g360-btn--primary" onClick={() => act(() => updateReportTask(task.id, { status: "approved" }), "Rapor onaylandı.")}>Onayla</button>
            </>,
          }))}
        </section>
      </>}

      {tab === "approved" && <>
        <section className="g360-card">
          <div className="g360-card-head"><h2>Onaylanan veri yüklemeleri</h2></div>
          {approvedUploads.length === 0 ? <div className="g360-empty">Henüz onaylanan veri yüklemesi yok.</div> : approvedUploads.map((upload) => renderUploadRow(upload, <>
            <span className="g360-badge g360-badge--success">Onaylandı</span>
            <button type="button" className="g360-btn g360-btn--sm" onClick={() => setPreviewUpload(upload)}>Görüntüle</button>
          </>))}
        </section>
        <section className="g360-card">
          <div className="g360-card-head"><h2>Onaylanan raporlar</h2></div>
          {approvedTasks.length === 0 ? <div className="g360-empty">Henüz onaylanan rapor yok.</div> : approvedTasks.map((task) => renderTaskRow(task, {
            actions: <span className="g360-badge g360-badge--success">Onaylandı</span>,
          }))}
        </section>
      </>}

      {tab === "rejected" && (
        <section className="g360-card">
          <div className="g360-card-head"><h2>Reddedilen veri yüklemeleri</h2></div>
          {rejectedUploads.length === 0 && <div className="g360-empty">Reddedilen veri yüklemesi yok.</div>}
          {rejectedUploads.map((upload) => renderUploadRow(upload, <>
            <button type="button" className="g360-btn g360-btn--sm" onClick={() => setPreviewUpload(upload)}>Görüntüle</button>
            <button type="button" className="g360-btn g360-btn--sm" onClick={() => act(() => updateDataUpload(upload.id, { status: "pending" }), "Yükleme yeniden onaya alındı.")}>Yeniden değerlendir</button>
            <button type="button" className="g360-btn g360-btn--sm g360-btn--danger" onClick={() => { if (window.confirm(`“${upload.fileName}” kaydını silmek istiyor musunuz?`)) act(() => removeDataUpload(upload.id), "Yükleme silindi."); }}>Sil</button>
          </>))}
        </section>
      )}

      {creating && <CreateTaskDialog onClose={() => setCreating(false)} onCreated={() => { setCreating(false); setTab("todo"); flash("Rapor görevi oluşturuldu."); }} />}
      {reportingTask && <SubmitReportDialog task={reportingTask} onClose={() => setReportingTask(null)} onSubmitted={() => { setReportingTask(null); flash("Rapor onaya gönderildi."); }} />}
      {previewUpload && <UploadPreviewDialog upload={previewUpload} onClose={() => setPreviewUpload(null)} />}
    </G360PageShell>
  );
}

function CreateTaskDialog({ onClose, onCreated }) {
  const [form, setForm] = useState({ title: REPORT_TYPES[0], region: "", period: "", responsible: "", dueDate: "" });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const change = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));

  const submit = async () => {
    if (!form.title.trim() || !form.dueDate) return setError("Rapor türü ve teslim tarihi zorunludur.");
    setSaving(true);
    try { await addReportTask({ ...form, title: form.title.trim() }); onCreated(); }
    catch (storeError) { setError(errorMessage(storeError, "Rapor görevi oluşturulamadı.")); }
    finally { setSaving(false); }
  };

  return (
    <G360Dialog
      eyebrow="VERİ GİRİŞİ"
      title="Rapor görevi oluştur"
      onClose={onClose}
      footer={<><span className="g360-feedback" style={{ color: "#b42318" }}>{error}</span><button type="button" className="g360-btn" onClick={onClose}>Vazgeç</button><button type="button" className="g360-btn g360-btn--primary" disabled={saving} onClick={submit}>{saving ? "Kaydediliyor…" : "Oluştur"}</button></>}
    >
      <div className="g360-form-grid">
        <label className="g360-field">Rapor türü
          <input className="g360-input" list="g360-report-types" value={form.title} onChange={change("title")} />
          <datalist id="g360-report-types">{REPORT_TYPES.map((type) => <option key={type} value={type} />)}</datalist>
        </label>
        <label className="g360-field">Bölge / Birim<input className="g360-input" value={form.region} onChange={change("region")} placeholder="ör. İstanbul" /></label>
        <label className="g360-field">Dönem<input className="g360-input" value={form.period} onChange={change("period")} placeholder="ör. Kasım 2026" /></label>
        <label className="g360-field">Sorumlu<input className="g360-input" value={form.responsible} onChange={change("responsible")} placeholder="Ad Soyad" /></label>
        <label className="g360-field">Teslim tarihi<input className="g360-input" type="date" value={form.dueDate} onChange={change("dueDate")} /></label>
      </div>
    </G360Dialog>
  );
}

function SubmitReportDialog({ task, onClose, onSubmitted }) {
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
        <span className="g360-feedback" style={{ color: "#b42318" }}>{error}</span>
        <button type="button" className="g360-btn g360-btn--danger" onClick={async () => {
          if (!window.confirm("Bu rapor görevini silmek istiyor musunuz?")) return;
          try { await removeReportTask(task.id); onClose(); } catch (storeError) { setError(errorMessage(storeError, "Görev silinemedi.")); }
        }}>Görevi sil</button>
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
        <div className="g360-table-wrap" style={{ maxHeight: 420, overflowY: "auto", border: "1px solid #eef1f4", borderRadius: 10 }}>
          <table className="g360-table">
            <thead><tr><th>#</th>{upload.columns.map((column, index) => <th key={`${column}-${index}`}>{column}</th>)}</tr></thead>
            <tbody>
              {visible.map((row, rowIndex) => (
                <tr key={rowIndex}><td style={{ color: "#9ca3af" }}>{(page - 1) * PREVIEW_PAGE_SIZE + rowIndex + 1}</td>{row.map((cell, cellIndex) => <td key={cellIndex}>{cell}</td>)}</tr>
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
