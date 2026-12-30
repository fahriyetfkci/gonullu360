import React, { useEffect, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, Clock3, Ellipsis, MapPin, Pencil, Send } from "lucide-react";
import { panelApi } from "./api";
import { Card, DataState, formatDate, longDate, usePanelData } from "./shared";
import { initials, VolunteerAvatar } from "./volunteer-identity";
import "./volunteer-detail.css";

const tabs = ["Genel Bilgiler", "Etkinlik Katılımı", "Yönetici Notları", "İletişim Geçmişi", "KVKK"];
const numericDate = new Intl.DateTimeFormat("tr-TR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Istanbul" });
const relativeTime = new Intl.RelativeTimeFormat("tr-TR", { numeric: "auto" });
const editFields = [["name", "Ad soyad", "text", 150], ["phone", "Telefon", "tel", 40], ["email", "E-posta", "email", 254],
  ["gender", "Cinsiyet", "text", 50], ["education", "Eğitim", "text", 120]];

function ageFor(person) {
  if (!person.profile?.birthDate) return person.age;
  const birth = person.profile.birthDate.slice(0, 10);
  const now = new Date().toISOString().slice(0, 10);
  return Number(now.slice(0, 4)) - Number(birth.slice(0, 4)) - Number(now.slice(5) < birth.slice(5));
}

function timeAgo(date) {
  const days = Math.max(0, Math.floor((Date.now() - new Date(date).getTime()) / 86400000));
  if (days >= 365) return relativeTime.format(-Math.floor(days / 365), "year");
  if (days >= 30) return relativeTime.format(-Math.floor(days / 30), "month");
  return relativeTime.format(-days, "day");
}

function ProfileEdit({ person, onDismiss, onSave }) {
  const dialog = useRef(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { dialog.current.showModal(); }, []);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const changes = Object.fromEntries(editFields.map(([field]) => [field, form.get(field).trim() || null]));
    try {
      await onSave(changes);
      onDismiss();
    } catch (error) {
      setError(error.message);
      setBusy(false);
    }
  }

  return <dialog className="profile-dialog card" ref={dialog} onClose={onDismiss} aria-labelledby="profile-edit-title">
    <form className="stack" onSubmit={submit}>
      <h2 id="profile-edit-title">Gönüllüyü düzenle</h2>
      {editFields.map(([field, label, type, maxLength]) => <label key={field}>{label}
        <input name={field} type={type} maxLength={maxLength} defaultValue={person[field] || ""} required={field === "name"} />
      </label>)}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="profile-actions">
        <button type="button" className="outline-button" onClick={onDismiss}>Vazgeç</button>
        <button className="primary-button" disabled={busy}>Kaydet</button>
      </div>
    </form>
  </dialog>;
}

function ProfileInfo({ person }) {
  const profile = person.profile;
  return <dl className="profile-fields">
    {[
      ["Telefon", person.phone], ["E-posta", person.email], ["Cinsiyet", person.gender],
      ["Eğitim", person.education], ["Üniversite / okul", profile?.university], ["Bölüm", profile?.department],
      ["Meslek", profile?.profession], ["Kayıt kaynağı", profile?.source], ["Kayıt tarihi", numericDate.format(new Date(person.createdAt))],
      ["Kaydı oluşturan", profile?.createdBy],
    ].map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value || "—"}</dd></div>)}
    <div className="profile-interests"><dt>İlgi alanları</dt>
      <dd className="profile-chips">{profile?.interests.length ? profile.interests.map(interest =>
        <span className="profile-chip interest-chip" key={interest}>{interest}</span>) : "—"}</dd>
    </div>
  </dl>;
}

function Attendance({ events }) {
  return <div className="table-scroll"><table>
    <thead><tr><th>Etkinlik</th><th>Tarih</th><th>Durum</th><th>Saat</th></tr></thead>
    <tbody>{events.map(event => <tr key={event.id}>
      <td>{event.name}</td><td>{formatDate(event.date)}</td>
      <td><span className={"profile-chip " + (event.attended ? "interest-chip" : "")}>
        {event.attended ? "Katıldı" : event.status === "COMPLETED" ? "Katılmadı" : "Kayıtlı"}
      </span></td><td>{event.attended ? event.hours : "—"}</td>
    </tr>)}</tbody>
  </table>{!events.length && <p className="empty">Henüz etkinlik katılımı yok.</p>}</div>;
}

function ProfileNotes({ notes, addNote }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await addNote(text);
      setText("");
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }
  return <div className="profile-notes">
    <form onSubmit={submit}>
      <textarea rows={2} placeholder="Gönüllüyle ilgili not ekleyin (yalnızca yöneticiler görür)"
        aria-label="Yönetici notu" value={text} maxLength={2000} onChange={event => setText(event.target.value)} />
      <button className="primary-button" disabled={busy || !text.trim()}>Ekle</button>
    </form>
    {error && <p className="error" role="alert">{error}</p>}
    {notes.length ? <ul className="plain-list">{notes.map(note =>
      <li key={note.id}><span className="note-avatar">{initials(note.author)}</span><div>
        <p>{note.text}</p><small>{note.author} · {formatDate(note.createdAt)}</small>
      </div></li>)}</ul> : <p className="empty">Not yok.</p>}
  </div>;
}

function Privacy({ person }) {
  return <dl className="profile-fields">
    <div><dt>Açık rıza</dt><dd><span className={"profile-chip " + (person.kvkkConsent ? "interest-chip" : "")}>
      {person.kvkkConsent === true ? "Alındı" : person.kvkkConsent === false ? "Yok" : "Kayıt yok"}
    </span></dd></div>
    <div><dt>Rıza tarihi</dt><dd>{person.profile?.consentAt ? formatDate(person.profile.consentAt) : "—"}</dd></div>
    {ageFor(person) != null && ageFor(person) < 18 &&
      <div><dt>Veli onayı</dt><dd>{person.profile?.guardianConsent ? "Alındı" : "Bekleniyor"}</dd></div>}
  </dl>;
}

function ProfileSummary({ stats }) {
  return <aside className="profile-side">
    <section className="card profile-scores" aria-label="Gönüllü puanları">
      {[["Gönüllülük puanı", stats.score], ["Katılım skoru", stats.rate]].map(([label, number], index) => {
        const angle = number * Math.PI / 50;
        return <div key={label}>
          <div className={"ring profile-ring" + (index ? " ring-lime" : "")} data-has-progress={number > 0}
            style={{ "--value": number + "%", "--cap-x": (50 + Math.sin(angle) * 45) + "%", "--cap-y": (50 - Math.cos(angle) * 45) + "%" }}>
            <div className="ring-inner"><strong>%{number}</strong></div>
          </div>
          <span>{label}</span>
        </div>;
      })}
    </section>
    <div className="profile-mini">
      {[[CalendarDays, "Katıldığı etkinlik", stats.attended], [Clock3, "Gönüllülük saati", stats.hours]].map(([Icon, label, number]) =>
        <div key={label}><span className="mini-icon"><Icon size={18} /></span><div><small>{label}</small><strong>{number}</strong></div></div>)}
    </div>
    <Card title="Son katıldığı etkinlik">
      {stats.last ? <div className="profile-last">
        <span className="profile-code">#{stats.last.id}</span>
        <strong>{stats.last.name}</strong>
        <small>{longDate(stats.last.date)} · {timeAgo(stats.last.date)}</small>
      </div> : <p className="empty">Henüz katılım yok.</p>}
    </Card>
  </aside>;
}

function Profile({ person, refresh }) {
  const [tab, setTab] = useState(0);
  const [editing, setEditing] = useState(false);
  const [changing, setChanging] = useState(false);
  const [error, setError] = useState("");
  const path = "/volunteers/" + person.id;
  const age = ageFor(person);

  async function update(body) {
    await panelApi(path, { method: "PATCH", body });
    refresh();
  }

  async function changeStatus(event) {
    event.currentTarget.closest("details").open = false;
    setChanging(true);
    setError("");
    try { await update({ active: !person.active }); }
    catch (error) { setError(error.message); }
    finally { setChanging(false); }
  }

  const tabPanels = [
    <ProfileInfo person={person} />,
    <Attendance events={person.attendance} />,
    <ProfileNotes notes={person.profileNotes} addNote={async text => {
      await panelApi(path + "/notes", { method: "POST", body: { text } });
      refresh();
    }} />,
    <p className="empty">İletişim geçmişi ortak Bildirim ve İletişim modülüyle bağlandığında burada görünür.</p>,
    <Privacy person={person} />,
  ];
  return <div className="profile-columns">
    <section className="card profile-main">
      <div className="profile-head">
        <VolunteerAvatar volunteer={person} className="profile-avatar" />
        <div className="profile-id">
          <span className={"profile-status" + (person.active ? " is-active" : "")}>{person.active ? "Aktif" : "Pasif"} Gönüllü</span>
          <h1>{person.name}</h1>
          <div className="profile-meta">
            <span className="profile-code">#{person.code || person.id}</span>
            <span><MapPin size={14} />{[person.city, person.district].filter(Boolean).join(" / ")}</span>
            {age != null && <span><CalendarDays size={14} />
              {person.profile?.birthDate ? numericDate.format(new Date(person.profile.birthDate)) + " (" + age + " yaşında)" : age + " yaşında"}
            </span>}
          </div>
          {!!person.profile?.groups.length && <div className="profile-chips">{person.profile.groups.map(group =>
            <span key={group} className="profile-chip group-chip">{group}</span>)}</div>}
        </div>
        <div className="profile-actions">
          <button className="outline-button" onClick={() => setEditing(true)}><Pencil size={16} /> Düzenle</button>
          <button className="outline-button" disabled title="Ortak Bildirim ve İletişim modülü bağlantısı gerekli"><Send size={16} /> Mesaj</button>
          <details className="profile-more">
            <summary className="icon-button" aria-label="Diğer işlemler"><Ellipsis size={20} /></summary>
            <div className="profile-dropdown"><button disabled={changing} onClick={changeStatus}>{person.active ? "Pasif yap" : "Aktif yap"}</button></div>
          </details>
        </div>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="profile-tabs" role="tablist" aria-label="Gönüllü bilgileri"
        onKeyDown={event => {
          if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
          event.preventDefault();
          const next = (tab + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
          setTab(next);
          event.currentTarget.querySelectorAll("[role=tab]")[next]?.focus();
        }}>
        {tabs.map((label, index) => <button key={label} role="tab" id={"profile-tab-" + index}
          aria-selected={tab === index} aria-controls="profile-tabpanel" tabIndex={tab === index ? 0 : -1} onClick={() => setTab(index)}>
          {label}{index === 1 && <span>{person.attendance.length}</span>}{index === 2 && <span>{person.profileNotes.length}</span>}
        </button>)}
      </div>
      <div className="profile-tab-body" id="profile-tabpanel" role="tabpanel" aria-labelledby={"profile-tab-" + tab}>{tabPanels[tab]}</div>
      {editing && <ProfileEdit person={person} onSave={update} onDismiss={() => setEditing(false)} />}
    </section>
    <ProfileSummary stats={person.stats} />
  </div>;
}

export function VolunteerDetail({ route }) {
  const [pathname, query] = route.split("?");
  const id = pathname.split("/")[1] ?? "";
  const fromTracking = new URLSearchParams(query).get("from") === "tracking";
  const [revision, setRevision] = useState(0);
  const result = usePanelData("/volunteers/" + encodeURIComponent(id), revision);
  return <div className="stack">
    <a className="profile-back" href={fromTracking ? "#reports/volunteers" : "#search"}>
      <ChevronLeft size={17} /> {fromTracking ? "Gönüllü Takip Raporu" : "Gönüllü Ara"}
    </a>
    <DataState {...result}>{person => <Profile key={person.id} person={person} refresh={() => setRevision(value => value + 1)} />}</DataState>
  </div>;
}
