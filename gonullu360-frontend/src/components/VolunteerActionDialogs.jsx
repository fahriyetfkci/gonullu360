import React, { useEffect, useState } from "react";
import { G360Dialog } from "./G360PageShell";
import MenuIcon from "./MenuIcon";
import { getVolunteerProfile, updateVolunteer } from "../services/api";
import { errorMessage, sendMessage } from "../services/localStore";
import { analyzeSms, MESSAGE_TEMPLATES } from "../pages/messageUtils";

const formatDate = (value) => {
  if (!value) return "—";
  const [year, month, day] = String(value).slice(0, 10).split("-");
  return year && month && day ? `${day}.${month}.${year}` : String(value);
};

/* ---------------- Düzenle ---------------- */
export function EditVolunteerDialog({ volunteer, cities = [], onClose, onSaved }) {
  const [form, setForm] = useState({
    name: volunteer.name || "",
    city: volunteer.city || "",
    gender: volunteer.gender || "",
    age: volunteer.age ?? "",
    active: volunteer.active === undefined ? true : Boolean(Number(volunteer.active)),
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const change = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.type === "checkbox" ? event.target.checked : event.target.value }));

  const save = async () => {
    if (form.name.trim().length < 2) return setError("Ad soyad en az 2 karakter olmalı.");
    const age = Number(form.age);
    if (!Number.isInteger(age) || age < 10 || age > 100) return setError("Geçerli bir yaş girin.");
    setSaving(true);
    setError("");
    try {
      await updateVolunteer(volunteer.id, { name: form.name.trim(), city: form.city.trim(), gender: form.gender, age, active: form.active });
      onSaved({ ...volunteer, name: form.name.trim(), city: form.city.trim(), gender: form.gender, age, active: form.active ? 1 : 0 });
    } catch (requestError) {
      setError(requestError.response?.status === 401 || requestError.response?.status === 403
        ? "Bu işlem için yönetici yetkisi gerekiyor."
        : requestError.response?.data?.error || "Gönüllü bilgileri kaydedilemedi.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <G360Dialog
      eyebrow="GÖNÜLLÜ DÜZENLE"
      title={volunteer.name}
      subtitle={`#${String(volunteer.id).padStart(5, "0")}`}
      onClose={onClose}
      footer={<>
        <span className="g360-feedback" style={{ color: "#b42318" }}>{error}</span>
        <button type="button" className="g360-btn" onClick={onClose}>Vazgeç</button>
        <button type="button" className="g360-btn g360-btn--primary" disabled={saving} onClick={save}>{saving ? "Kaydediliyor…" : "Kaydet"}</button>
      </>}
    >
      <div className="g360-form-grid">
        <label className="g360-field" style={{ gridColumn: "1 / -1" }}>Ad Soyad<input className="g360-input" value={form.name} onChange={change("name")} /></label>
        <label className="g360-field">Bölge / Şehir
          <input className="g360-input" list="g360-volunteer-cities" value={form.city} onChange={change("city")} />
          <datalist id="g360-volunteer-cities">{cities.map((city) => <option key={city} value={city} />)}</datalist>
        </label>
        <label className="g360-field">Cinsiyet
          <select className="g360-select" value={form.gender} onChange={change("gender")}>
            <option value="">Belirtilmemiş</option><option value="Kadın">Kadın</option><option value="Erkek">Erkek</option>
          </select>
        </label>
        <label className="g360-field">Yaş<input className="g360-input" type="number" min="10" max="100" value={form.age} onChange={change("age")} /></label>
      </div>
      <label className="g360-switch" style={{ marginTop: 16 }}>
        <input type="checkbox" checked={form.active} onChange={change("active")} /><i />Aktif gönüllü
      </label>
    </G360Dialog>
  );
}

/* ---------------- Etkinlik Geçmişi ---------------- */
export function EventHistoryDialog({ volunteer, onClose }) {
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    getVolunteerProfile(volunteer.id)
      .then((data) => { if (active) setProfile(data); })
      .catch(() => { if (active) setError("Etkinlik geçmişi yüklenemedi."); });
    return () => { active = false; };
  }, [volunteer.id]);

  const events = profile?.events || [];
  const completed = events.filter((event) => event.completed).length;

  return (
    <G360Dialog eyebrow="ETKİNLİK GEÇMİŞİ" title={volunteer.name} subtitle="Gönüllünün katıldığı etkinlikler" onClose={onClose}
      footer={<button type="button" className="g360-btn" onClick={() => { localStorage.setItem("selectedVolunteerId", String(volunteer.id)); window.location.hash = `profile/${volunteer.id}`; }}>Profili Gör</button>}
    >
      {error && <div className="g360-alert g360-alert--error">{error}</div>}
      {!profile && !error && <div className="g360-empty">Yükleniyor…</div>}
      {profile && <>
        <div className="g360-stat-grid">
          <div className="g360-stat"><small>Toplam katılım</small><strong>{events.length}</strong></div>
          <div className="g360-stat"><small>Tamamlanan</small><strong>{completed}</strong></div>
          <div className="g360-stat"><small>Katılım skoru</small><strong>%{profile.scores?.participation ?? 0}</strong></div>
        </div>
        {events.length === 0 ? (
          <div className="g360-empty"><strong>Henüz etkinlik katılımı yok.</strong>Gönüllü bir etkinliğe katıldığında burada listelenir.</div>
        ) : events.map((event) => (
          <div className="g360-list-row" key={event.id}>
            <span className="g360-list-icon g360-list-icon--success"><MenuIcon name="calendar" size={16} /></span>
            <div className="g360-list-body"><strong>{event.name}</strong><small>#E{event.id} · {formatDate(event.date)}</small></div>
            <span className={`g360-badge ${event.completed ? "g360-badge--success" : "g360-badge--info"}`}>{event.completed ? "Tamamlandı" : "Planlandı"}</span>
            <button type="button" className="g360-btn g360-btn--sm" onClick={() => { window.location.hash = `events/${event.id}`; }}>Detay</button>
          </div>
        ))}
      </>}
    </G360Dialog>
  );
}

/* ---------------- Mesaj Gönder ---------------- */
export function SendMessageDialog({ volunteer, onClose }) {
  const [channel, setChannel] = useState("sms");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [contact, setContact] = useState(null);
  const [state, setState] = useState({ type: "", text: "" });
  const [sending, setSending] = useState(false);
  const firstName = String(volunteer.name || "").split(" ")[0];

  useEffect(() => {
    let active = true;
    getVolunteerProfile(volunteer.id).then((data) => { if (active) setContact(data?.contact || {}); }).catch(() => { if (active) setContact({}); });
    return () => { active = false; };
  }, [volunteer.id]);

  const target = channel === "sms" ? contact?.phone : contact?.email;
  const sms = analyzeSms(message);

  const applyTemplate = (template) => {
    setSubject(template.subject);
    setMessage(template.text.replaceAll("{ad}", firstName));
  };

  const send = async () => {
    if (!message.trim()) return setState({ type: "error", text: "Lütfen bir mesaj yazın." });
    if (channel === "email" && !subject.trim()) return setState({ type: "error", text: "E-posta için konu girin." });
    if (contact !== null && !target) return setState({ type: "error", text: `Gönüllünün kayıtlı ${channel === "sms" ? "telefon numarası" : "e-posta adresi"} yok.` });
    const channelLabel = channel === "sms" ? "SMS" : "E-posta";
    setSending(true);
    try {
      await sendMessage({
        channel,
        recipients: { type: "volunteer", volunteerId: volunteer.id },
        subject: channel === "email" ? subject.trim() : null,
        message: message.trim(),
        smsCount: channel === "sms" ? sms.segments : 0,
      });
      setState({ type: "success", text: `${channelLabel} gönderimi başlatıldı.` });
      setMessage("");
      setSubject("");
    } catch (error) {
      setState({ type: "error", text: errorMessage(error, "Mesaj gönderilemedi.") });
    } finally {
      setSending(false);
    }
  };

  return (
    <G360Dialog eyebrow="MESAJ GÖNDER" title={volunteer.name} subtitle={contact === null ? "İletişim bilgisi yükleniyor…" : target ? `Alıcı: ${target}` : `Kayıtlı ${channel === "sms" ? "telefon" : "e-posta"} bilgisi yok`} onClose={onClose}
      footer={<>
        <span className="g360-feedback" style={{ color: state.type === "error" ? "#b42318" : "#047857" }}>{state.text}</span>
        <button type="button" className="g360-btn" onClick={onClose}>Kapat</button>
        <button type="button" className="g360-btn g360-btn--primary" disabled={sending} onClick={send}><MenuIcon name="send" size={14} />{sending ? "Gönderiliyor…" : "Gönder"}</button>
      </>}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div className="g360-segment" style={{ alignSelf: "flex-start" }}>
          <button type="button" className={channel === "sms" ? "active" : ""} onClick={() => setChannel("sms")}><MenuIcon name="message" size={14} />SMS</button>
          <button type="button" className={channel === "email" ? "active" : ""} onClick={() => setChannel("email")}><MenuIcon name="mail" size={14} />E-posta</button>
        </div>
        <div className="g360-chips">
          {MESSAGE_TEMPLATES.map((template) => <button key={template.id} type="button" className="g360-chip" onClick={() => applyTemplate(template)}>{template.label}</button>)}
        </div>
        {channel === "email" && <label className="g360-field">Konu<input className="g360-input" value={subject} onChange={(event) => setSubject(event.target.value)} /></label>}
        <label className="g360-field">Mesaj
          <textarea className="g360-textarea" rows={5} value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Mesajınızı yazın" />
        </label>
        {channel === "sms" && <small style={{ color: "#8a94a3", fontSize: 12 }}>{sms.length} karakter · {sms.segments} SMS · {sms.charset}</small>}
      </div>
    </G360Dialog>
  );
}
