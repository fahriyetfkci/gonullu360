import { useEffect, useMemo, useRef, useState } from "react";
import StkIcon from "../stk/StkIcon";
import EventCalendar from "./EventCalendar";
import {
  createEvent,
  createEventGroup,
  getEventApiErrorMessage,
  getEventOptions,
  uploadEventPoster,
} from "./services/eventApi";

const initialDate = (() => {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
})();

const emptyForm = {
  name: "",
  slug: "",
  date: initialDate,
  startTime: "09:00",
  endTime: "10:00",
  type: "IN_PERSON",
  address: "",
  capacity: "",
  registrationFormId: "",
  contactInfo: "",
  description: "",
};

function slugify(value) {
  return value
    .trim()
    .toLocaleLowerCase("tr-TR")
    .replaceAll("ı", "i")
    .replaceAll("ğ", "g")
    .replaceAll("ü", "u")
    .replaceAll("ş", "s")
    .replaceAll("ö", "o")
    .replaceAll("ç", "c")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

function turkeyIso(date, time) {
  return new Date(`${date}T${time}:00+03:00`).toISOString();
}

export default function EventForm({ onSaved, onCancel }) {
  const [form, setForm] = useState(emptyForm);
  const [groups, setGroups] = useState([]);
  const [forms, setForms] = useState([]);
  const [selectedGroupIds, setSelectedGroupIds] = useState([]);
  const [posterFile, setPosterFile] = useState(null);
  const [posterPreview, setPosterPreview] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [loadingOptions, setLoadingOptions] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [showNewGroup, setShowNewGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState("");
  const [addingGroup, setAddingGroup] = useState(false);
  const fileInputRef = useRef(null);

  useEffect(() => {
    let active = true;
    getEventOptions()
      .then((options) => {
        if (!active) return;
        const nextGroups = options?.groups || [];
        setGroups(nextGroups);
        setForms(options?.forms || []);
        if (nextGroups[0]) setSelectedGroupIds([nextGroups[0].id]);
      })
      .catch((error) => active && setMessage(getEventApiErrorMessage(error)))
      .finally(() => active && setLoadingOptions(false));
    return () => { active = false; };
  }, []);

  useEffect(() => () => {
    if (posterPreview) URL.revokeObjectURL(posterPreview);
  }, [posterPreview]);

  const selectedDateLabel = useMemo(
    () => new Date(`${form.date}T12:00:00`).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" }),
    [form.date],
  );

  function changeField(event) {
    const { name, value } = event.target;
    setForm((current) => {
      const next = { ...current, [name]: value };
      if (name === "name" && !slugTouched) next.slug = slugify(value);
      return next;
    });
    setMessage("");
  }

  function toggleGroup(id) {
    setSelectedGroupIds((current) => (
      current.includes(id) ? current.filter((groupId) => groupId !== id) : [...current, id]
    ));
  }

  function choosePoster(file) {
    if (!file) return;
    if (!["image/png", "image/jpeg"].includes(file.type)) {
      setMessage("Afiş PNG veya JPEG formatında olmalıdır.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setMessage("Afiş dosyası en fazla 5 MB olabilir.");
      return;
    }
    if (posterPreview) URL.revokeObjectURL(posterPreview);
    setPosterFile(file);
    setPosterPreview(URL.createObjectURL(file));
    setMessage("");
  }

  function validateForm() {
    if (selectedGroupIds.length === 0) return "En az bir grup seçin.";
    if (form.name.trim().length < 2) return "Etkinlik adını girin.";
    if (form.slug.length < 3) return "En az 3 karakterli bir kısa URL girin.";
    if (turkeyIso(form.date, form.endTime) <= turkeyIso(form.date, form.startTime)) {
      return "Bitiş saati başlangıç saatinden sonra olmalıdır.";
    }
    if (form.type === "IN_PERSON" && !form.address.trim()) return "Fiziksel etkinlik adresini girin.";
    return null;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const validationMessage = validateForm();
    if (validationMessage) {
      setMessage(validationMessage);
      return;
    }

    setSubmitting(true);
    setMessage("");
    try {
      const poster = posterFile ? await uploadEventPoster(posterFile) : null;
      const saved = await createEvent({
        name: form.name.trim(),
        slug: form.slug,
        type: form.type,
        startsAt: turkeyIso(form.date, form.startTime),
        endsAt: turkeyIso(form.date, form.endTime),
        timezone: "Europe/Istanbul",
        address: form.type === "IN_PERSON" ? form.address.trim() : null,
        capacity: form.capacity ? Number(form.capacity) : null,
        registrationFormId: form.registrationFormId || null,
        contactInfo: form.contactInfo.trim() || null,
        description: form.description.trim() || null,
        posterUrl: poster?.posterUrl || null,
        posterStorageKey: poster?.posterStorageKey || null,
        groupIds: selectedGroupIds,
      });
      onSaved(saved);
    } catch (error) {
      setMessage(getEventApiErrorMessage(error));
      setSubmitting(false);
    }
  }

  async function handleAddGroup(event) {
    event.preventDefault();
    if (newGroupName.trim().length < 2) return;
    setAddingGroup(true);
    try {
      const group = await createEventGroup({ name: newGroupName.trim(), color: "#00a99d" });
      setGroups((current) => [...current, group]);
      setSelectedGroupIds((current) => [...current, group.id]);
      setNewGroupName("");
      setShowNewGroup(false);
    } catch (error) {
      setMessage(getEventApiErrorMessage(error));
    } finally {
      setAddingGroup(false);
    }
  }

  return (
    <form className="ev-form" onSubmit={handleSubmit} noValidate aria-labelledby="ev-form-title">
      <div className="ev-form__main">
        <section className="stk-card">
          <div className="stk-card__head">
            <div>
              <h3 id="ev-form-title">Yeni etkinlik</h3>
              <p>Yıldızlı alanlar zorunludur</p>
            </div>
          </div>

          <div className="ev-grid">
            <div className="ev-field">
              <label htmlFor="ev-name">Etkinlik Adı *</label>
              <input id="ev-name" name="name" className="stk-input" value={form.name} onChange={changeField} maxLength={160} autoFocus />
            </div>
            <div className="ev-field">
              <label htmlFor="ev-slug">Kısa URL *</label>
              <div className="ev-affix">
                <span aria-hidden="true">/</span>
                <input
                  id="ev-slug"
                  name="slug"
                  value={form.slug}
                  onChange={(event) => { setSlugTouched(true); changeField(event); }}
                  placeholder="gonullu-bulusmasi"
                  maxLength={80}
                />
              </div>
            </div>

            <fieldset className="ev-field ev-type">
              <legend>Etkinlik Tipi *</legend>
              <div className="ev-segments">
                <label className={form.type === "IN_PERSON" ? "is-active" : ""}>
                  <input type="radio" name="type" value="IN_PERSON" checked={form.type === "IN_PERSON"} onChange={changeField} /> Fiziksel
                </label>
                <label className={form.type === "ONLINE" ? "is-active" : ""}>
                  <input type="radio" name="type" value="ONLINE" checked={form.type === "ONLINE"} onChange={changeField} /> Online
                </label>
              </div>
            </fieldset>
            <div className="ev-field">
              <label htmlFor="ev-address">Etkinlik Adresi{form.type === "IN_PERSON" ? " *" : ""}</label>
              <input
                id="ev-address"
                name="address"
                className="stk-input"
                value={form.address}
                onChange={changeField}
                disabled={form.type === "ONLINE"}
                placeholder={form.type === "ONLINE" ? "Online etkinlikte adres gerekmez" : "Adres girin"}
              />
            </div>

            <div className="ev-field">
              <label htmlFor="ev-capacity">Kontenjan</label>
              <div className="ev-affix ev-affix--end">
                <input id="ev-capacity" type="number" min="1" name="capacity" value={form.capacity} onChange={changeField} placeholder="Sınırsız" />
                <span>Kişi</span>
              </div>
            </div>
            <div className="ev-field">
              <label htmlFor="ev-contact">İletişim Bilgisi</label>
              <input id="ev-contact" name="contactInfo" className="stk-input" value={form.contactInfo} onChange={changeField} maxLength={250} />
            </div>

            <div className="ev-field ev-field--wide">
              <label htmlFor="ev-registration">Kayıt Formu</label>
              <select id="ev-registration" name="registrationFormId" className="stk-select" value={form.registrationFormId} onChange={changeField}>
                <option value="">Kayıt formu olmadan</option>
                {forms.map((publishedForm) => (
                  <option key={publishedForm.id} value={publishedForm.id}>{publishedForm.title}</option>
                ))}
              </select>
              <small>Yalnızca yayımlanmış formlar gösterilir.</small>
            </div>

            <div className="ev-field ev-field--wide">
              <label htmlFor="ev-description">Açıklama</label>
              <textarea id="ev-description" name="description" className="stk-input ev-textarea" value={form.description} onChange={changeField} rows="5" maxLength={5000} placeholder="Etkinlik hakkında açıklama yazın" />
            </div>

            <div className="ev-field ev-field--wide">
              <span className="ev-label">Etkinlik Afişi</span>
              <div
                className="ev-poster"
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => { event.preventDefault(); choosePoster(event.dataTransfer.files[0]); }}
              >
                {posterPreview
                  ? <img src={posterPreview} alt="Etkinlik afişi önizlemesi" />
                  : <span className="ev-poster__empty"><StkIcon name="upload" size={24} /></span>}
                <div>
                  <strong>{posterFile ? posterFile.name : "Afişi buraya sürükleyin"}</strong>
                  <small>PNG veya JPG, en fazla 5 MB</small>
                  <button type="button" className="stk-btn stk-btn--ghost" onClick={() => fileInputRef.current?.click()}>
                    {posterFile ? "Başka dosya seç" : "Dosya seç"}
                  </button>
                </div>
                <input ref={fileInputRef} type="file" accept="image/png,image/jpeg" hidden onChange={(event) => choosePoster(event.target.files[0])} />
              </div>
            </div>
          </div>
        </section>
      </div>

      <aside className="ev-form__side" aria-label="Tarih ve gruplar">
        <section className="stk-card">
          <EventCalendar value={form.date} onChange={(date) => setForm((current) => ({ ...current, date }))} />
          <p className="ev-selected-date">{selectedDateLabel}</p>
          <div className="ev-times">
            <div className="ev-field">
              <label htmlFor="ev-start">Başlangıç *</label>
              <input id="ev-start" type="time" name="startTime" className="stk-input" value={form.startTime} onChange={changeField} />
            </div>
            <div className="ev-field">
              <label htmlFor="ev-end">Bitiş *</label>
              <input id="ev-end" type="time" name="endTime" className="stk-input" value={form.endTime} onChange={changeField} />
            </div>
          </div>
        </section>

        <section className="stk-card">
          <div className="stk-card__head"><div><h3>Gruplar *</h3><p>Etkinliğe davet edilecek gruplar</p></div></div>
          {loadingOptions && <p className="ev-muted">Gruplar yükleniyor...</p>}
          {!loadingOptions && groups.length === 0 && <p className="ev-muted">Henüz grup yok. Devam etmek için bir grup ekleyin.</p>}
          <div className="ev-groups">
            {groups.map((group) => (
              <label className="ev-group" key={group.id}>
                <input type="checkbox" checked={selectedGroupIds.includes(group.id)} onChange={() => toggleGroup(group.id)} />
                <i style={{ background: group.color }} aria-hidden="true" />
                <span>{group.name}</span>
                <small>{group.memberCount}</small>
              </label>
            ))}
          </div>
          {showNewGroup ? (
            <div className="ev-new-group">
              <input
                className="stk-input"
                value={newGroupName}
                onChange={(event) => setNewGroupName(event.target.value)}
                onKeyDown={(event) => { if (event.key === "Enter") handleAddGroup(event); }}
                placeholder="Grup adı"
                aria-label="Yeni grup adı"
                autoFocus
              />
              <button type="button" className="stk-btn" onClick={handleAddGroup} disabled={addingGroup}>{addingGroup ? "Ekleniyor" : "Ekle"}</button>
            </div>
          ) : (
            <button type="button" className="stk-btn stk-btn--ghost ev-add-group" onClick={() => setShowNewGroup(true)}>Yeni grup</button>
          )}
        </section>
      </aside>

      <div className="ev-form__footer">
        {message && <div role="alert" className="stk-alert"><StkIcon name="info" size={18} /><span>{message}</span></div>}
        <button type="button" className="stk-btn stk-btn--ghost" onClick={onCancel} disabled={submitting}>Vazgeç</button>
        <button type="submit" className="stk-btn" disabled={submitting || loadingOptions}>{submitting ? "Kaydediliyor..." : "Kaydet"}</button>
      </div>
    </form>
  );
}
