import { useEffect, useMemo, useRef, useState } from "react";
import EventStkLayout from "../../components/EventStkLayout";
import MenuIcon from "../../components/MenuIcon";
import EventCalendar from "./EventCalendar";
import {
  createEvent,
  createEventGroup,
  getEventApiErrorMessage,
  getEventOptions,
  updateEvent,
  uploadEventPoster,
} from "./services/eventApi";
import { getEventDetail, getManagedEvents, getStoredUser } from "../../services/api";
import "./event-management.css";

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
  timezone: "Europe/Istanbul",
  type: "IN_PERSON",
  address: "",
  capacity: "",
  registrationFormId: "",
  contactInfo: "",
  description: "",
};

const TIMEZONES = ["Europe/Istanbul", "Europe/Berlin", "Europe/London", "UTC"];

function zonedParts(isoValue, timeZone) {
  const date = new Date(isoValue);
  if (Number.isNaN(date.getTime())) return null;
  const ymd = new Intl.DateTimeFormat("en-CA", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit",
  }).format(date);
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone, hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(date);
  return { date: ymd, time };
}

function zonedIso(date, time, timeZone) {
  const guess = new Date(`${date}T${time}:00Z`);
  const offsetPart = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "longOffset" })
    .formatToParts(guess)
    .find((part) => part.type === "timeZoneName")?.value || "GMT+03:00";
  const offset = offsetPart.replace("GMT", "") || "+00:00";
  return new Date(`${date}T${time}:00${offset}`).toISOString();
}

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

export default function EventManagementFeature() {
  const sessionUser = getStoredUser();
  const normalizedRole = String(sessionUser?.role || '').trim().toUpperCase();
  const isProvinceManager = ['IL_SORUMLUSU', 'İL SORUMLUSU'].includes(normalizedRole);
  const isAdmin = ['ADMIN', 'YÖNETİCİ'].includes(normalizedRole);
  // Etkinlik oluşturma ve düzenleme yalnızca yönetici ve il sorumlusuna açıktır.
  const canManageEvents = isAdmin || isProvinceManager;
  const editMatch = window.location.hash.match(/^#events\/(\d+)\/edit$/);
  const editId = editMatch?.[1] ? Number(editMatch[1]) : null;
  const isEditMode = Boolean(editId);
  const [form, setForm] = useState(emptyForm);
  const [groups, setGroups] = useState([]);
  const [forms, setForms] = useState([]);
  const [selectedGroupIds, setSelectedGroupIds] = useState([]);
  const [posterFile, setPosterFile] = useState(null);
  const [posterPreview, setPosterPreview] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [existingEvent, setExistingEvent] = useState(null);
  const [loadingOptions, setLoadingOptions] = useState(isAdmin);
  const [loadingEvent, setLoadingEvent] = useState(isEditMode && canManageEvents);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState(null);
  const [showNewGroup, setShowNewGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState("");
  const [addingGroup, setAddingGroup] = useState(false);
  const fileInputRef = useRef(null);

  useEffect(() => {
    let active = true;

      if (!canManageEvents) {
      setLoadingOptions(false);
      setLoadingEvent(false);
      return () => { active = false; };
    }

    async function load() {
      // ADMIN etkinlik formunda grup ve yayımlanmış form seçeneklerini kullanır.
      if (isAdmin) {
        try {
          const options = await getEventOptions();
          if (!active) return;
          const nextGroups = options?.groups || [];
          setGroups(nextGroups);
          setForms(options?.forms || []);
          if (!isEditMode && nextGroups[0]) setSelectedGroupIds([nextGroups[0].id]);
        } catch (error) {
          if (active) setMessage({ type: "error", text: getEventApiErrorMessage(error) });
        } finally {
          if (active) setLoadingOptions(false);
        }
      } else {
        setLoadingOptions(false);
      }

      if (!isEditMode) return;

      try {
        const event = await getEventDetail(String(editId));
        if (!active || !event) return;
        const timezone = event.timezone || "Europe/Istanbul";
        const start = event.startsAt
          ? zonedParts(event.startsAt, timezone)
          : { date: String(event.date).slice(0, 10), time: event.time || "09:00" };
        const end = event.endsAt
          ? zonedParts(event.endsAt, timezone)
          : { date: String(event.date).slice(0, 10), time: event.endTime || start.time };
        setForm((current) => ({
          ...current,
          name: event.name || "",
          slug: event.slug || "",
          date: start?.date || current.date,
          startTime: start?.time || current.startTime,
          endTime: end?.time || current.endTime,
          timezone,
          type: event.type || "IN_PERSON",
          address: event.address || "",
          capacity: event.capacity ?? "",
          contactInfo: event.contactInfo || "",
          description: event.description || "",
        }));

        // ADMIN düzenlemesinde grup, kayıt formu ve afiş bilgileri liste kaydından tamamlanır.
        if (isAdmin) {
          try {
            const managed = await getManagedEvents({ page: 1, limit: 100 });
            const record = managed?.items?.find((item) => Number(item.id) === Number(editId));
            if (active && record) {
              setExistingEvent(record);
              setSelectedGroupIds((record.groups || []).map((group) => group.id));
              setForm((current) => ({
                ...current,
                registrationFormId: record.registrationForm ? String(record.registrationForm.id) : "",
              }));
            }
          } catch {
            // Liste kaydı alınamazsa düzenleme mevcut alanlarla devam eder.
          }
        }
      } catch (error) {
        if (active) setMessage({ type: "error", text: getEventApiErrorMessage(error) });
      } finally {
        if (active) setLoadingEvent(false);
      }
    }

    load();
    return () => { active = false; };
  }, [editId, isEditMode, isAdmin, canManageEvents]);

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
    setMessage(null);
  }

  function toggleGroup(id) {
    setSelectedGroupIds((current) => (
      current.includes(id) ? current.filter((groupId) => groupId !== id) : [...current, id]
    ));
  }

  function choosePoster(file) {
    if (!file) return;
    if (!["image/png", "image/jpeg"].includes(file.type)) {
      setMessage({ type: "error", text: "Afiş PNG veya JPEG formatında olmalıdır." });
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setMessage({ type: "error", text: "Afiş dosyası en fazla 5 MB olabilir." });
      return;
    }
    if (posterPreview) URL.revokeObjectURL(posterPreview);
    setPosterFile(file);
    setPosterPreview(URL.createObjectURL(file));
    setMessage(null);
  }

  function validateForm() {
    if (form.name.trim().length < 2) return "Etkinlik adını girin.";
    if (zonedIso(form.date, form.endTime, form.timezone) <= zonedIso(form.date, form.startTime, form.timezone)) {
      return "Bitiş saati başlangıç saatinden sonra olmalıdır.";
    }
    if (isProvinceManager) {
      if (!form.address.trim()) return "Etkinlik adresini girin.";
      return null;
    }
    if (selectedGroupIds.length === 0) return "En az bir grup seçin.";
    if (form.slug.length < 3) return "En az 3 karakterli bir kısa URL girin.";
    if (form.type === "IN_PERSON" && !form.address.trim()) return "Fiziksel etkinlik adresini girin.";
    return null;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const validationMessage = validateForm();
    if (validationMessage) {
      setMessage({ type: "error", text: validationMessage });
      return;
    }

    setSubmitting(true);
    setMessage(null);
    try {
      let saved;
      if (isProvinceManager) {
        const payload = {
          name: form.name.trim(),
          startsAt: zonedIso(form.date, form.startTime, form.timezone),
          endsAt: zonedIso(form.date, form.endTime, form.timezone),
          timezone: form.timezone,
          address: form.address.trim(),
          capacity: form.capacity ? Number(form.capacity) : null,
          contactInfo: form.contactInfo.trim() || null,
          description: form.description.trim() || null,
        };
        saved = isEditMode ? await updateEvent(editId, payload) : await createEvent(payload);
      } else {
        const poster = posterFile ? await uploadEventPoster(posterFile) : null;
        const payload = {
          name: form.name.trim(),
          slug: form.slug,
          type: form.type,
          startsAt: zonedIso(form.date, form.startTime, form.timezone),
          endsAt: zonedIso(form.date, form.endTime, form.timezone),
          timezone: form.timezone,
          address: form.type === "IN_PERSON" ? form.address.trim() : null,
          capacity: form.capacity ? Number(form.capacity) : null,
          registrationFormId: form.registrationFormId || null,
          contactInfo: form.contactInfo.trim() || null,
          description: form.description.trim() || null,
          // Yeni afiş yüklenmediyse mevcut afiş bilgileri korunur.
          posterUrl: poster?.posterUrl ?? existingEvent?.imageUrl ?? null,
          posterStorageKey: poster?.posterStorageKey ?? existingEvent?.posterStorageKey ?? null,
          groupIds: selectedGroupIds,
        };
        saved = isEditMode ? await updateEvent(editId, payload) : await createEvent(payload);
      }
      setMessage({ type: "success", text: `“${saved.name}” etkinliği başarıyla kaydedildi.` });
      if (isEditMode) {
        // Düzenlemede form açık kalır; kullanıcı kaydettikten sonra detaya dönebilir.
      } else if (isProvinceManager) {
        setForm(emptyForm);
      } else {
        setForm(emptyForm);
        setSlugTouched(false);
        setPosterFile(null);
        if (posterPreview) URL.revokeObjectURL(posterPreview);
        setPosterPreview("");
      }
    } catch (error) {
      setMessage({ type: "error", text: getEventApiErrorMessage(error) });
    } finally {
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
      setMessage({ type: "error", text: getEventApiErrorMessage(error) });
    } finally {
      setAddingGroup(false);
    }
  }

  function resetForm() {
    if (isEditMode) {
      window.location.hash = `events/${editId}`;
      return;
    }
    setForm(emptyForm);
    setSlugTouched(false);
    setPosterFile(null);
    setPosterPreview("");
    setMessage(null);
  }

  if (!canManageEvents) {
    return (
      <EventStkLayout>
        <div className="stk-page-head">
          <div>
            <h2>Etkinlik Yönetimi</h2>
            <p>Etkinlikleri planlayın, durumlarını ve katılımcılarını takip edin</p>
          </div>
        </div>
        <section className="stk-card">
          <p>Etkinlik oluşturma ve düzenleme yalnızca yönetici ve il sorumluları içindir.</p>
          <a href="#events">← Etkinliklere Dön</a>
        </section>
      </EventStkLayout>
    );
  }

  return (
    <EventStkLayout>
          <div className="stk-page-head">
            <div>
              <h2>Etkinlik Yönetimi</h2>
              <p>Etkinlikleri planlayın, durumlarını ve katılımcılarını takip edin</p>
            </div>
            <a className="stk-btn stk-btn--ghost" href="#events">
              <MenuIcon name="chevronLeft" size={17} /> Etkinliklere dön
            </a>
          </div>

          {loadingEvent && <p className="stk-empty" role="status">Etkinlik yükleniyor...</p>}

          <form className="ev-form" onSubmit={handleSubmit} noValidate aria-labelledby="ev-form-title">
            <div className="ev-form__main">
              <section className="stk-card">
                <div className="stk-card__head">
                  <div>
                    <h3 id="ev-form-title">{isEditMode ? "Etkinliği düzenle" : "Yeni etkinlik"}</h3>
                    <p>Yıldızlı alanlar zorunludur</p>
                  </div>
                </div>

                <div className="ev-grid">
                  <div className={`ev-field${!isAdmin ? " ev-field--wide" : ""}`}>
                    <label htmlFor="ev-name">Etkinlik Adı *</label>
                    <input id="ev-name" name="name" className="stk-input" value={form.name} onChange={changeField} maxLength={160} />
                  </div>

                  {isAdmin && (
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
                  )}

                  {isAdmin && (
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
                  )}

                  <div className={`ev-field${!isAdmin ? " ev-field--wide" : ""}`}>
                    <label htmlFor="ev-address">Etkinlik Adresi{form.type === "IN_PERSON" ? " *" : ""}</label>
                    <input
                      id="ev-address"
                      name="address"
                      className="stk-input"
                      aria-label={`Etkinlik Adresi${form.type === "IN_PERSON" ? " *" : ""}`}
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

                  {isAdmin && (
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
                  )}

                  <div className="ev-field ev-field--wide">
                    <label htmlFor="ev-description">Açıklama</label>
                    <textarea
                      id="ev-description"
                      name="description"
                      className="stk-input ev-textarea"
                      value={form.description}
                      onChange={changeField}
                      rows="5"
                      maxLength={5000}
                      placeholder="Etkinlik hakkında açıklama yazın"
                    />
                  </div>

                  {isAdmin && (
                    <div className="ev-field ev-field--wide">
                      <span className="ev-label">Etkinlik Afişi</span>
                      <div
                        className="ev-poster"
                        onDragOver={(event) => event.preventDefault()}
                        onDrop={(event) => { event.preventDefault(); choosePoster(event.dataTransfer.files[0]); }}
                      >
                        {posterPreview
                          ? <img src={posterPreview} alt="Etkinlik afişi önizlemesi" />
                          : <span className="ev-poster__empty"><MenuIcon name="upload" size={24} /></span>}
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
                  )}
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
                {isProvinceManager && (
                  <div className="ev-field ev-timezone">
                    <label htmlFor="event-timezone">Saat Dilimi *</label>
                    <select id="event-timezone" name="timezone" className="stk-select" value={form.timezone} onChange={changeField}>
                      {TIMEZONES.map((timezone) => <option key={timezone} value={timezone}>{timezone}</option>)}
                    </select>
                  </div>
                )}
              </section>

              {isAdmin && (
                <section className="stk-card">
                  <div className="stk-card__head">
                    <div>
                      <h3>Gruplar *</h3>
                      <p>Etkinliğe davet edilecek gruplar</p>
                    </div>
                  </div>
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
              )}
            </aside>

            <div className="ev-form__footer">
              {message && (
                <div role="alert" className="stk-alert">
                  <MenuIcon name="shield" size={18} />
                  <span>{message.text}</span>
                </div>
              )}
              <button type="button" className="stk-btn stk-btn--ghost" onClick={resetForm} disabled={submitting}>{isEditMode ? "Vazgeç" : "İptal Et"}</button>
              <button type="submit" className="stk-btn" disabled={submitting || loadingOptions || loadingEvent}>
                {submitting ? "Kaydediliyor..." : "Kaydet"}
              </button>
            </div>
          </form>
    </EventStkLayout>
  );
}
