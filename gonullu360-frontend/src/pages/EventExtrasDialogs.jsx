import React, { useEffect, useMemo, useRef, useState } from "react";
import { G360Dialog } from "../components/G360PageShell";
import MenuIcon from "../components/MenuIcon";
import { getForms } from "../services/api";
import { addEventExtra, addEventPhotoFile, errorMessage, getEventExtras, getEventPhotoUrl, removeEventExtra, STORE_CHANGE_EVENT } from "../services/localStore";

const STAFF_ROLES = ["Koordinatör", "Saha Sorumlusu", "Kayıt Masası", "Lojistik", "İlk Yardım", "Fotoğraf / Medya", "Diğer"];
const EXPENSE_CATEGORIES = ["Ulaşım", "Yemek / İkram", "Malzeme", "Basım / Tanıtım", "Mekân Kirası", "Diğer"];
const currency = new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" });
const today = () => new Date().toISOString().slice(0, 10);
const formatDate = (value) => (value ? new Date(value.length === 10 ? `${value}T00:00:00` : value).toLocaleDateString("tr-TR") : "—");

function useEventExtras(eventId, kind) {
  const [items, setItems] = useState(() => getEventExtras(eventId, kind));
  useEffect(() => {
    const refresh = () => setItems(getEventExtras(eventId, kind));
    window.addEventListener(STORE_CHANGE_EVENT, refresh);
    return () => window.removeEventListener(STORE_CHANGE_EVENT, refresh);
  }, [eventId, kind]);
  return items;
}

// Fotoğraflar yüklemeden önce en fazla 1600px'e küçültülür (JPEG).
function resizeImage(file, maxSize = 1600) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`${file.name} okunamadı.`));
    reader.onload = () => {
      const image = new Image();
      image.onerror = () => reject(new Error(`${file.name} bir görsel değil.`));
      image.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(image.width, image.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(image.width * scale);
        canvas.height = Math.round(image.height * scale);
        canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error(`${file.name} işlenemedi.`))), "image/jpeg", 0.85);
      };
      image.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export default function EventExtrasDialog({ type, event, onClose }) {
  if (type === "Fotoğraflar") return <PhotosDialog event={event} onClose={onClose} />;
  if (type === "Görevliler") return <StaffDialog event={event} onClose={onClose} />;
  if (type === "Harcamalar") return <ExpensesDialog event={event} onClose={onClose} />;
  if (type === "Formlar") return <FormsDialog event={event} onClose={onClose} />;
  return null;
}

/* ---------------- Fotoğraflar ---------------- */
// Fotoğraf dosyaları yetkili istekle alınır (herkese açık adresi yoktur).
function PhotoImage({ photo, style }) {
  const [url, setUrl] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    getEventPhotoUrl(photo).then((value) => { if (active) setUrl(value); }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [photo]);
  const placeholder = { ...style, display: "flex", alignItems: "center", justifyContent: "center", color: "var(--g360-text-placeholder)", fontSize: 12 };
  if (failed) return <span style={placeholder}>Yüklenemedi</span>;
  if (!url) return <span style={placeholder}>…</span>;
  return <img src={url} alt={photo.name} style={style} />;
}

function PhotosDialog({ event, onClose }) {
  const photos = useEventExtras(event.id, "photos");
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(null);

  const upload = async (fileList) => {
    const files = [...(fileList || [])].filter((file) => file.type.startsWith("image/"));
    if (!files.length) return setError("Lütfen görsel dosyası seçin.");
    setBusy(true);
    setError("");
    try {
      for (const file of files) {
        const blob = await resizeImage(file);
        await addEventPhotoFile(event.id, blob, `${file.name.replace(/\.[^.]+$/, "")}.jpg`);
      }
    } catch (uploadError) {
      setError(errorMessage(uploadError, "Fotoğraf yüklenemedi."));
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <G360Dialog wide eyebrow="ETKİNLİK FOTOĞRAFLARI" title={event.name} subtitle={`${photos.length} fotoğraf`} onClose={onClose}
      footer={<>
        <span className="g360-feedback" style={{ color: "var(--g360-danger-text)" }}>{error}</span>
        <input ref={inputRef} type="file" accept="image/*" multiple hidden onChange={(changeEvent) => upload(changeEvent.target.files)} />
        <button type="button" className="g360-btn g360-btn--primary" disabled={busy} onClick={() => inputRef.current?.click()}><MenuIcon name="upload" size={14} />{busy ? "Yükleniyor…" : "Fotoğraf yükle"}</button>
      </>}
    >
      {selected ? (
        <div style={{ textAlign: "center" }}>
          <PhotoImage photo={selected} style={{ maxWidth: "100%", maxHeight: "60vh", borderRadius: 10 }} />
          <div style={{ display: "flex", justifyContent: "center", gap: 8, marginTop: 12 }}>
            <button type="button" className="g360-btn" onClick={() => setSelected(null)}>← Tüm fotoğraflar</button>
            <button type="button" className="g360-btn" onClick={async () => {
              try {
                const url = await getEventPhotoUrl(selected);
                const link = document.createElement("a");
                link.href = url;
                link.download = selected.name || "fotograf.jpg";
                link.click();
              } catch (downloadError) { setError(errorMessage(downloadError, "Fotoğraf indirilemedi.")); }
            }}>İndir</button>
            <button type="button" className="g360-btn g360-btn--danger" onClick={async () => {
              if (!window.confirm("Bu fotoğrafı silmek istiyor musunuz?")) return;
              try { await removeEventExtra(event.id, "photos", selected.id); setSelected(null); }
              catch (removeError) { setError(errorMessage(removeError, "Fotoğraf silinemedi.")); }
            }}>Sil</button>
          </div>
        </div>
      ) : photos.length === 0 ? (
        <div
          className="g360-empty"
          style={{ border: "1.5px dashed var(--g360-dashed-border)", borderRadius: 12, cursor: "pointer" }}
          onClick={() => inputRef.current?.click()}
          onDragOver={(dragEvent) => dragEvent.preventDefault()}
          onDrop={(dropEvent) => { dropEvent.preventDefault(); upload(dropEvent.dataTransfer.files); }}
        >
          <strong>Henüz fotoğraf eklenmedi.</strong>Fotoğrafları buraya sürükleyin veya “Fotoğraf yükle” butonunu kullanın.
        </div>
      ) : (
        <div
          style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 10 }}
          onDragOver={(dragEvent) => dragEvent.preventDefault()}
          onDrop={(dropEvent) => { dropEvent.preventDefault(); upload(dropEvent.dataTransfer.files); }}
        >
          {photos.map((photo) => (
            <button key={photo.id} type="button" onClick={() => setSelected(photo)} title={photo.name}
              style={{ padding: 0, border: "1px solid var(--g360-neutral-soft)", borderRadius: 10, overflow: "hidden", background: "var(--g360-bg-page)", cursor: "zoom-in", aspectRatio: "4 / 3" }}>
              <PhotoImage photo={photo} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
            </button>
          ))}
        </div>
      )}
    </G360Dialog>
  );
}

/* ---------------- Görevliler ---------------- */
function StaffDialog({ event, onClose }) {
  const staff = useEventExtras(event.id, "staff");
  const [form, setForm] = useState({ name: "", role: STAFF_ROLES[0], phone: "" });
  const [error, setError] = useState("");
  const volunteerNames = useMemo(() => [...new Set((event.applications || []).map((item) => item.name))], [event.applications]);

  const add = async () => {
    if (form.name.trim().length < 2) return setError("Görevli adını girin.");
    try {
      await addEventExtra(event.id, "staff", { ...form, name: form.name.trim(), phone: form.phone.trim() });
      setForm({ name: "", role: form.role, phone: "" });
      setError("");
    } catch (storeError) { setError(errorMessage(storeError, "Görevli eklenemedi.")); }
  };

  return (
    <G360Dialog eyebrow="ETKİNLİK GÖREVLİLERİ" title={event.name} subtitle={`${staff.length} görevli`} onClose={onClose}>
      <div className="g360-form-grid" style={{ alignItems: "end" }}>
        <label className="g360-field">Ad Soyad
          <input className="g360-input" list="g360-event-volunteers" value={form.name} onChange={(changeEvent) => setForm({ ...form, name: changeEvent.target.value })} placeholder="Gönüllü seçin veya yazın" />
          <datalist id="g360-event-volunteers">{volunteerNames.map((name) => <option key={name} value={name} />)}</datalist>
        </label>
        <label className="g360-field">Görev
          <select className="g360-select" value={form.role} onChange={(changeEvent) => setForm({ ...form, role: changeEvent.target.value })}>{STAFF_ROLES.map((role) => <option key={role}>{role}</option>)}</select>
        </label>
        <label className="g360-field">Telefon<input className="g360-input" value={form.phone} onChange={(changeEvent) => setForm({ ...form, phone: changeEvent.target.value })} placeholder="İsteğe bağlı" /></label>
        <button type="button" className="g360-btn g360-btn--primary" onClick={add}><MenuIcon name="plus" size={14} />Ekle</button>
      </div>
      {error && <p style={{ color: "var(--g360-danger-text)", fontSize: 12.5, margin: "8px 0 0" }}>{error}</p>}

      <div style={{ marginTop: 16 }}>
        {staff.length === 0 ? <div className="g360-empty">Bu etkinlik için henüz görevli atanmadı.</div> : staff.map((person) => (
          <div className="g360-list-row" key={person.id}>
            <span className="g360-list-icon"><MenuIcon name="user" size={16} /></span>
            <div className="g360-list-body"><strong>{person.name}</strong><small>{person.phone || "Telefon eklenmemiş"}</small></div>
            <span className="g360-badge g360-badge--info">{person.role}</span>
            <button type="button" className="g360-btn g360-btn--sm g360-btn--danger" onClick={() => removeEventExtra(event.id, "staff", person.id).catch((removeError) => setError(errorMessage(removeError)))} aria-label={`${person.name} görevlisini kaldır`}>Kaldır</button>
          </div>
        ))}
      </div>
    </G360Dialog>
  );
}

/* ---------------- Harcamalar ---------------- */
export function ExpensesPanel({ event }) {
  const expenses = useEventExtras(event.id, "expenses");
  const [form, setForm] = useState({ description: "", category: EXPENSE_CATEGORIES[0], amount: "", date: today() });
  const [error, setError] = useState("");
  const total = expenses.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const byCategory = EXPENSE_CATEGORIES
    .map((category) => ({ category, amount: expenses.filter((item) => item.category === category).reduce((sum, item) => sum + Number(item.amount || 0), 0) }))
    .filter((item) => item.amount > 0);

  const add = async () => {
    const amount = Number(String(form.amount).replace(",", "."));
    if (!form.description.trim()) return setError("Harcama açıklaması girin.");
    if (!Number.isFinite(amount) || amount <= 0) return setError("Geçerli bir tutar girin.");
    try {
      await addEventExtra(event.id, "expenses", { ...form, description: form.description.trim(), amount });
      setForm({ description: "", category: form.category, amount: "", date: form.date });
      setError("");
    } catch (storeError) { setError(errorMessage(storeError, "Harcama eklenemedi.")); }
  };

  return (<>
      <div className="g360-stat-grid">
        <div className="g360-stat"><small>Toplam harcama</small><strong>{currency.format(total)}</strong></div>
        <div className="g360-stat"><small>Katılımcı başına</small><strong>{currency.format(event.activeApplications ? total / event.activeApplications : 0)}</strong></div>
        {byCategory.slice(0, 2).map((item) => <div className="g360-stat" key={item.category}><small>{item.category}</small><strong>{currency.format(item.amount)}</strong></div>)}
      </div>

      <div className="g360-form-grid" style={{ alignItems: "end" }}>
        <label className="g360-field">Açıklama<input className="g360-input" value={form.description} onChange={(changeEvent) => setForm({ ...form, description: changeEvent.target.value })} placeholder="ör. Su ve ikram" /></label>
        <label className="g360-field">Kategori<select className="g360-select" value={form.category} onChange={(changeEvent) => setForm({ ...form, category: changeEvent.target.value })}>{EXPENSE_CATEGORIES.map((category) => <option key={category}>{category}</option>)}</select></label>
        <label className="g360-field">Tutar (₺)<input className="g360-input" inputMode="decimal" value={form.amount} onChange={(changeEvent) => setForm({ ...form, amount: changeEvent.target.value })} placeholder="0,00" /></label>
        <label className="g360-field">Tarih<input className="g360-input" type="date" value={form.date} onChange={(changeEvent) => setForm({ ...form, date: changeEvent.target.value })} /></label>
        <button type="button" className="g360-btn g360-btn--primary" onClick={add}><MenuIcon name="plus" size={14} />Ekle</button>
      </div>
      {error && <p style={{ color: "var(--g360-danger-text)", fontSize: 12.5, margin: "8px 0 0" }}>{error}</p>}

      <div className="g360-table-wrap" style={{ marginTop: 16 }}>
        {expenses.length === 0 ? <div className="g360-empty">Henüz harcama kaydı yok.</div> : (
          <table className="g360-table">
            <thead><tr><th>Tarih</th><th>Açıklama</th><th>Kategori</th><th style={{ textAlign: "right" }}>Tutar</th><th /></tr></thead>
            <tbody>
              {expenses.map((item) => (
                <tr key={item.id}>
                  <td>{formatDate(item.date)}</td>
                  <td>{item.description}</td>
                  <td><span className="g360-badge g360-badge--muted">{item.category}</span></td>
                  <td style={{ textAlign: "right", fontWeight: 600 }}>{currency.format(item.amount)}</td>
                  <td style={{ textAlign: "right" }}><button type="button" className="g360-btn g360-btn--sm g360-btn--danger" onClick={() => removeEventExtra(event.id, "expenses", item.id).catch((removeError) => setError(errorMessage(removeError)))}>Sil</button></td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr><td colSpan={3} style={{ fontWeight: 600, padding: "11px 12px" }}>Toplam</td><td style={{ textAlign: "right", fontWeight: 700, padding: "11px 12px" }}>{currency.format(total)}</td><td /></tr></tfoot>
          </table>
        )}
      </div>
    </>
  );
}

function ExpensesDialog({ event, onClose }) {
  return <G360Dialog wide eyebrow="ETKİNLİK HARCAMALARI" title={event.name} subtitle="Harcama kayıtları" onClose={onClose}><ExpensesPanel event={event} /></G360Dialog>;
}

/* ---------------- Formlar ---------------- */
function FormsDialog({ event, onClose }) {
  const linked = useEventExtras(event.id, "forms");
  const [forms, setForms] = useState([]);
  const [status, setStatus] = useState("loading");
  const [selectedId, setSelectedId] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    getForms("published")
      .then((data) => { if (active) { setForms(data?.forms || []); setStatus("ready"); } })
      .catch(() => { if (active) setStatus("error"); });
    return () => { active = false; };
  }, []);

  const linkedIds = new Set(linked.map((item) => item.formId));
  const available = forms.filter((form) => !linkedIds.has(form.id));

  const link = async () => {
    const form = forms.find((item) => String(item.id) === String(selectedId));
    if (!form) return;
    setError("");
    try {
      await addEventExtra(event.id, "forms", { formId: form.id, title: form.title });
      setSelectedId("");
    } catch (linkError) { setError(errorMessage(linkError, "Form bağlanamadı.")); }
  };

  const openResponses = (form) => {
    sessionStorage.setItem("gonullu360.form-builder.active-view", "responses");
    sessionStorage.setItem("gonullu360.form-builder.selected-form", JSON.stringify(form));
    window.location.hash = "forms";
  };

  return (
    <G360Dialog eyebrow="ETKİNLİK FORMLARI" title={event.name} subtitle="Etkinlikle ilişkili kayıt ve geri bildirim formları" onClose={onClose}>
      {status === "error" && <div className="g360-alert g360-alert--error">Formlar yüklenemedi.</div>}
      {error && <div className="g360-alert g360-alert--error">{error}</div>}
      <div style={{ display: "flex", gap: 10, alignItems: "end", flexWrap: "wrap" }}>
        <label className="g360-field" style={{ flex: "1 1 260px" }}>Yayındaki formlardan ekle
          <select className="g360-select" value={selectedId} onChange={(changeEvent) => setSelectedId(changeEvent.target.value)} disabled={status !== "ready"}>
            <option value="">{status === "loading" ? "Formlar yükleniyor…" : available.length ? "Form seçin" : "Eklenebilecek form yok"}</option>
            {available.map((form) => <option key={form.id} value={form.id}>{form.title}</option>)}
          </select>
        </label>
        <button type="button" className="g360-btn g360-btn--primary" disabled={!selectedId} onClick={link}><MenuIcon name="plus" size={14} />Etkinliğe bağla</button>
        <button type="button" className="g360-btn" onClick={() => { window.location.hash = "forms"; }}>Yeni form oluştur</button>
      </div>

      <div style={{ marginTop: 16 }}>
        {linked.length === 0 ? <div className="g360-empty">Bu etkinliğe bağlı form bulunmuyor.</div> : linked.map((item) => {
          const form = forms.find((candidate) => candidate.id === item.formId);
          return (
            <div className="g360-list-row" key={item.id}>
              <span className="g360-list-icon"><MenuIcon name="form" size={16} /></span>
              <div className="g360-list-body"><strong>{form?.title || item.title}</strong><small>{form ? `${form.submissionCount ?? 0} yanıt` : status === "ready" ? "Form artık yayında değil" : "—"}</small></div>
              {form && <button type="button" className="g360-btn g360-btn--sm" onClick={() => openResponses(form)}>Yanıtları gör</button>}
              <button type="button" className="g360-btn g360-btn--sm g360-btn--danger" onClick={() => removeEventExtra(event.id, "forms", item.id).catch((removeError) => setError(errorMessage(removeError)))}>Kaldır</button>
            </div>
          );
        })}
      </div>
    </G360Dialog>
  );
}
