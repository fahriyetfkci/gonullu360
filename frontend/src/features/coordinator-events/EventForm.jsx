import { useEffect, useMemo, useRef, useState } from "react";
import EventCalendar from "../event-management/EventCalendar";
import {
  CATEGORIES,
  OTHER_VENUE,
  SCOPES,
  SERVICES,
  UNITS,
  VENUES,
  saveEventDetails,
} from "./eventDetails";
import {
  createEvent,
  createEventGroup,
  getEventApiErrorMessage,
  getEventOptions,
  uploadEventPoster,
} from "../event-management/services/eventApi";

const initialDate = (() => {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
})();

const emptyForm = {
  name: "",
  category: "",
  date: initialDate,
  startTime: "09:00",
  endTime: "10:00",
  type: "IN_PERSON",
  venue: "",
  otherAddress: "",
  capacity: "",
  contactInfo: "",
  purpose: "",
  program: "",
  registrationFormId: "",
};

let rowCounter = 0;
const rowKey = () => `row-${++rowCounter}`;
const emptySpeaker = () => ({ key: rowKey(), name: "", organization: "", title: "" });
const emptyPurchase = () => ({ key: rowKey(), item: "", quantity: "1", unit: UNITS[0], note: "" });

// Kısa URL formdan kaldırıldı; sunucu benzersiz bir kısa URL istediği için addan otomatik üretilir.
function makeSlug(value) {
  const base = value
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
    .slice(0, 70)
    .replace(/-+$/, "");
  return `${base || "etkinlik"}-${Math.random().toString(36).slice(2, 7).padEnd(5, "0")}`;
}

function turkeyIso(date, time) {
  return new Date(`${date}T${time}:00+03:00`).toISOString();
}

const filled = (row, keys) => keys.some((key) => String(row[key]).trim());

export default function EventForm({ onSaved, onCancel }) {
  const [form, setForm] = useState(emptyForm);
  const [scope, setScope] = useState({ internal: true, external: false });
  const [speakers, setSpeakers] = useState([]);
  const [services, setServices] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [groups, setGroups] = useState([]);
  const [forms, setForms] = useState([]);
  const [selectedGroupIds, setSelectedGroupIds] = useState([]);
  const [posterFile, setPosterFile] = useState(null);
  const [posterPreview, setPosterPreview] = useState("");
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

  const online = form.type === "ONLINE";
  const groupsTitle = scope.internal ? "Davet edilecek gruplar" : "Düzenleyen gruplar";

  function changeField(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    setMessage("");
  }

  function toggleScope(key) {
    setScope((current) => ({ ...current, [key]: !current[key] }));
    setMessage("");
  }

  function toggleGroup(id) {
    setSelectedGroupIds((current) => (
      current.includes(id) ? current.filter((groupId) => groupId !== id) : [...current, id]
    ));
  }

  function toggleService(service) {
    setServices((current) => (
      current.includes(service) ? current.filter((item) => item !== service) : [...current, service]
    ));
  }

  function updateRow(setter, key, field, value) {
    setter((rows) => rows.map((row) => (row.key === key ? { ...row, [field]: value } : row)));
    setMessage("");
  }

  function addRow(setter, makeRow, prefix) {
    const row = makeRow();
    setter((rows) => [...rows, row]);
    // Yeni satır çizildikten sonra ilk alanına odaklanılır.
    window.setTimeout(() => document.getElementById(`${prefix}-${row.key}`)?.focus(), 0);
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

  // Hata mesajıyla birlikte ilgili alanın kimliği döner; kaydetmede o alana gidilir.
  function validateForm() {
    if (form.name.trim().length < 2) return ["Etkinlik adını girin.", "cev-name"];
    if (!form.category) return ["Etkinlik türünü seçin.", "cev-category"];
    if (!online && !form.venue) return ["Etkinlik mekânını seçin.", "cev-venue-0"];
    if (!online && form.venue === OTHER_VENUE && !form.otherAddress.trim()) return ["Etkinlik adresini girin.", "cev-address"];
    if (turkeyIso(form.date, form.endTime) <= turkeyIso(form.date, form.startTime)) {
      return ["Bitiş saati başlangıç saatinden sonra olmalıdır.", "cev-end"];
    }
    if (form.purpose.trim().length < 2) return ["Etkinlik amacını yazın.", "cev-purpose"];
    if (form.program.trim().length < 2) return ["Program akışını yazın.", "cev-program"];
    if (!scope.internal && !scope.external) return ["Katılım kapsamını seçin.", "cev-scope-internal"];
    if (selectedGroupIds.length === 0) return [`En az bir grup seçin (${groupsTitle.toLocaleLowerCase("tr-TR")}).`, "cev-groups"];
    const speaker = speakers.find((row) => filled(row, ["organization", "title"]) && !row.name.trim());
    if (speaker) return ["Konuşmacının adını girin ya da satırı silin.", `cev-speaker-name-${speaker.key}`];
    const purchase = purchases.find((row) => row.note.trim() && !row.item.trim());
    if (purchase) return ["Satın alma kaleminin adını girin ya da satırı silin.", `cev-purchase-item-${purchase.key}`];
    const quantity = purchases.find((row) => row.item.trim() && !(Number(row.quantity) >= 1));
    if (quantity) return ["Satın alma miktarı en az 1 olmalıdır.", `cev-purchase-qty-${quantity.key}`];
    return null;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const problem = validateForm();
    if (problem) {
      setMessage(problem[0]);
      document.getElementById(problem[1])?.focus();
      return;
    }

    setSubmitting(true);
    setMessage("");
    try {
      const poster = posterFile ? await uploadEventPoster(posterFile) : null;
      const address = form.venue === OTHER_VENUE ? form.otherAddress.trim() : form.venue;
      const saved = await createEvent({
        name: form.name.trim(),
        slug: makeSlug(form.name),
        type: form.type,
        startsAt: turkeyIso(form.date, form.startTime),
        endsAt: turkeyIso(form.date, form.endTime),
        timezone: "Europe/Istanbul",
        address: online ? null : address,
        capacity: form.capacity ? Number(form.capacity) : null,
        registrationFormId: scope.external ? form.registrationFormId || null : null,
        contactInfo: form.contactInfo.trim() || null,
        description: form.purpose.trim(),
        posterUrl: poster?.posterUrl || null,
        posterStorageKey: poster?.posterStorageKey || null,
        groupIds: selectedGroupIds,
      });
      const stored = saveEventDetails(saved.id, {
        category: form.category,
        program: form.program.trim(),
        scope,
        speakers: speakers.filter((row) => row.name.trim()).map(({ name, organization, title }) => (
          { name: name.trim(), organization: organization.trim(), title: title.trim() }
        )),
        services: SERVICES.filter((service) => services.includes(service)),
        purchases: purchases.filter((row) => row.item.trim()).map(({ item, quantity, unit, note }) => (
          { item: item.trim(), quantity: Number(quantity), unit, note: note.trim() }
        )),
      });
      onSaved(saved, stored);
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
    <form className="cev-form" onSubmit={handleSubmit} noValidate aria-label="Yeni etkinlik">
      <div className="cev-preview-note" role="note">
        <span>
          <strong>Önizleme:</strong> Etkinlik türü, program akışı, katılım kapsamı, konuk konuşmacılar ve ek talepler
          şimdilik yalnızca bu tarayıcıda saklanır. Diğer bilgiler sunucuya kaydedilir.
        </span>
      </div>

      <div className="cev-form__main">
        <section className="coord-card cev-s-basic" aria-labelledby="cev-sec-basic">
          <header><div><h2 id="cev-sec-basic">1. Temel Bilgiler</h2><p>Yıldızlı alanlar zorunludur</p></div></header>
          <div className="cev-grid">
            <div className="cev-field cev-field--wide">
              <label htmlFor="cev-name">Etkinlik Adı *</label>
              <input id="cev-name" name="name" className="coord-input" value={form.name} onChange={changeField} maxLength={160} placeholder="Örn. Gönüllü Buluşması 2027" autoFocus />
            </div>
            <div className="cev-field">
              <label htmlFor="cev-category">Etkinlik Türü *</label>
              <select id="cev-category" name="category" className="coord-input" value={form.category} onChange={changeField}>
                <option value="">Etkinlik türünü seçin</option>
                {CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}
              </select>
            </div>
            <fieldset className="cev-field">
              <legend>Katılım Şekli *</legend>
              <div className="cev-segments">
                <label className={!online ? "is-active" : ""}>
                  <input type="radio" name="type" value="IN_PERSON" checked={!online} onChange={changeField} /> Fiziksel
                </label>
                <label className={online ? "is-active" : ""}>
                  <input type="radio" name="type" value="ONLINE" checked={online} onChange={changeField} /> Online
                </label>
              </div>
            </fieldset>
            <div className="cev-field cev-field--wide">
              <label htmlFor="cev-contact">İletişim Bilgisi</label>
              <input id="cev-contact" name="contactInfo" className="coord-input" value={form.contactInfo} onChange={changeField} maxLength={250} placeholder="Sorumlu kişi, telefon veya e-posta" />
            </div>
          </div>
        </section>

        <section className="coord-card cev-s-place" aria-labelledby="cev-sec-place">
          <header><div><h2 id="cev-sec-place">2. Mekân ve Kontenjan</h2><p>Tarih ve saati takvimden seçin</p></div></header>
          {online ? (
            <p className="cev-muted">Online etkinlikte mekân seçilmez. Bağlantı bilgisini iletişim alanına ya da program akışına yazabilirsiniz.</p>
          ) : (
            <fieldset className="cev-field">
              <legend>Mekân *</legend>
              <div className="cev-choices">
                {[...VENUES, OTHER_VENUE].map((venue, index) => (
                  <label key={venue} className={`cev-choice${form.venue === venue ? " is-active" : ""}`}>
                    <input id={`cev-venue-${index}`} type="radio" name="venue" value={venue} checked={form.venue === venue} onChange={changeField} />
                    <span>{venue}</span>
                  </label>
                ))}
              </div>
              {form.venue === OTHER_VENUE && (
                <div className="cev-field cev-gap-top">
                  <label htmlFor="cev-address">Adres *</label>
                  <input id="cev-address" name="otherAddress" className="coord-input" value={form.otherAddress} onChange={changeField} maxLength={500} placeholder="Etkinliğin yapılacağı açık adres" />
                </div>
              )}
            </fieldset>
          )}
          <div className="cev-grid cev-gap-top">
            <div className="cev-field">
              <label htmlFor="cev-capacity">Kontenjan</label>
              <div className="cev-affix cev-affix--end">
                <input id="cev-capacity" type="number" min="1" name="capacity" value={form.capacity} onChange={changeField} placeholder="Sınırsız" />
                <span>Kişi</span>
              </div>
            </div>
          </div>
        </section>

        <section className="coord-card cev-s-content" aria-labelledby="cev-sec-content">
          <header><div><h2 id="cev-sec-content">3. Etkinlik İçeriği</h2><p>Etkinliğin neden ve nasıl yapılacağı</p></div></header>
          <div className="cev-grid">
            <div className="cev-field cev-field--wide">
              <label htmlFor="cev-purpose">Etkinlik Amacı *</label>
              <textarea id="cev-purpose" name="purpose" className="coord-input cev-textarea" value={form.purpose} onChange={changeField} rows="3" maxLength={5000} placeholder="Etkinliğin amacını ve hedef kitlesini 1–2 cümleyle özetleyin" />
            </div>
            <div className="cev-field cev-field--wide">
              <label htmlFor="cev-program">Program Akışı *</label>
              <textarea id="cev-program" name="program" className="coord-input cev-textarea" value={form.program} onChange={changeField} rows="5" maxLength={5000} placeholder={"Mümkünse saat saat yazın, örneğin:\n10:00 Açılış konuşması\n10:30 Panel"} />
            </div>
          </div>
        </section>

        <section className="coord-card cev-s-scope" aria-labelledby="cev-sec-scope">
          <header><div><h2 id="cev-sec-scope">4. Katılım Kapsamı *</h2><p>İkisi birlikte seçilebilir</p></div></header>
          <div className="cev-choices cev-choices--two" role="group" aria-labelledby="cev-sec-scope">
            {Object.entries(SCOPES).map(([key, label]) => (
              <label key={key} className={`cev-choice cev-choice--rich${scope[key] ? " is-active" : ""}`}>
                <input id={`cev-scope-${key}`} type="checkbox" checked={scope[key]} onChange={() => toggleScope(key)} />
                <span>
                  <strong>{label}</strong>
                  <small>{key === "internal" ? "Seçtiğiniz gönüllü gruplarına duyurulur" : "Dışarıdan katılımcılar kayıt formuyla başvurur"}</small>
                </span>
              </label>
            ))}
          </div>
          {scope.external && (
            <div className="cev-field cev-gap-top">
              <label htmlFor="cev-registration">Kayıt Formu</label>
              <select id="cev-registration" name="registrationFormId" className="coord-input" value={form.registrationFormId} onChange={changeField}>
                <option value="">Kayıt formu olmadan</option>
                {forms.map((publishedForm) => (
                  <option key={publishedForm.id} value={publishedForm.id}>{publishedForm.title}</option>
                ))}
              </select>
              <small>Yalnızca yayımlanmış formlar gösterilir. Form yoksa Form Yönetimi'nden oluşturabilirsiniz.</small>
            </div>
          )}
        </section>

        <section className="coord-card cev-s-speakers" aria-labelledby="cev-sec-speakers">
          <header><div><h2 id="cev-sec-speakers">5. Konuk Konuşmacılar</h2><p>İsteğe bağlı. Konuşmacı yoksa boş bırakın.</p></div></header>
          {speakers.length > 0 && (
            <div className="cev-rows">
              {speakers.map((row, index) => (
                <div className="cev-row cev-row--speaker" key={row.key}>
                  <div className="cev-field">
                    <label htmlFor={`cev-speaker-name-${row.key}`}>Ad Soyad</label>
                    <input id={`cev-speaker-name-${row.key}`} className="coord-input" value={row.name} maxLength={120} onChange={(event) => updateRow(setSpeakers, row.key, "name", event.target.value)} />
                  </div>
                  <div className="cev-field">
                    <label htmlFor={`cev-speaker-org-${row.key}`}>Kurum</label>
                    <input id={`cev-speaker-org-${row.key}`} className="coord-input" value={row.organization} maxLength={160} onChange={(event) => updateRow(setSpeakers, row.key, "organization", event.target.value)} />
                  </div>
                  <div className="cev-field">
                    <label htmlFor={`cev-speaker-title-${row.key}`}>Unvan</label>
                    <input id={`cev-speaker-title-${row.key}`} className="coord-input" value={row.title} maxLength={120} onChange={(event) => updateRow(setSpeakers, row.key, "title", event.target.value)} />
                  </div>
                  <button type="button" className="coord-btn is-small cev-row__remove" aria-label={`${index + 1}. konuşmacıyı sil`} onClick={() => setSpeakers((rows) => rows.filter((item) => item.key !== row.key))}>
                    ✕
                  </button>
                </div>
              ))}
            </div>
          )}
          <button type="button" className="coord-btn" onClick={() => addRow(setSpeakers, emptySpeaker, "cev-speaker-name")}>+ Konuşmacı ekle</button>
        </section>

        <section className="coord-card cev-s-requests" aria-labelledby="cev-sec-requests">
          <header><div><h2 id="cev-sec-requests">6. Ek Talepler</h2><p>İsteğe bağlı. Etkinlik için gereken hizmetler ve satın almalar.</p></div></header>
          <fieldset className="cev-field">
            <legend>Hizmet talepleri</legend>
            <div className="cev-services">
              {SERVICES.map((service) => (
                <label key={service} className="cev-service">
                  <input type="checkbox" checked={services.includes(service)} onChange={() => toggleService(service)} />
                  <span>{service}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="cev-subhead">
            <h4>Satın alma talepleri</h4>
            <p>Bir satıra bilgi girerseniz kalem adı zorunlu olur.</p>
          </div>
          {purchases.length > 0 && (
            <div className="cev-rows">
              {purchases.map((row, index) => (
                <div className="cev-row cev-row--purchase" key={row.key}>
                  <div className="cev-field">
                    <label htmlFor={`cev-purchase-item-${row.key}`}>Kalem</label>
                    <input id={`cev-purchase-item-${row.key}`} className="coord-input" value={row.item} maxLength={160} placeholder="Örn. Su (0,5 L)" onChange={(event) => updateRow(setPurchases, row.key, "item", event.target.value)} />
                  </div>
                  <div className="cev-field">
                    <label htmlFor={`cev-purchase-qty-${row.key}`}>Miktar</label>
                    <div className="cev-qty">
                      <input id={`cev-purchase-qty-${row.key}`} type="number" min="1" className="coord-input" value={row.quantity} onChange={(event) => updateRow(setPurchases, row.key, "quantity", event.target.value)} />
                      <select aria-label={`${index + 1}. kalemin birimi`} className="coord-input" value={row.unit} onChange={(event) => updateRow(setPurchases, row.key, "unit", event.target.value)}>
                        {UNITS.map((unit) => <option key={unit} value={unit}>{unit}</option>)}
                      </select>
                    </div>
                  </div>
                  <div className="cev-field">
                    <label htmlFor={`cev-purchase-note-${row.key}`}>Teknik detay / açıklama</label>
                    <input id={`cev-purchase-note-${row.key}`} className="coord-input" value={row.note} maxLength={300} placeholder="Ölçü, marka, malzeme vb." onChange={(event) => updateRow(setPurchases, row.key, "note", event.target.value)} />
                  </div>
                  <button type="button" className="coord-btn is-small cev-row__remove" aria-label={`${index + 1}. satın alma kalemini sil`} onClick={() => setPurchases((rows) => rows.filter((item) => item.key !== row.key))}>
                    ✕
                  </button>
                </div>
              ))}
            </div>
          )}
          <button type="button" className="coord-btn" onClick={() => addRow(setPurchases, emptyPurchase, "cev-purchase-item")}>+ Kalem ekle</button>
        </section>

        <section className="coord-card cev-s-poster" aria-labelledby="cev-sec-poster">
          <header><div><h2 id="cev-sec-poster">7. Etkinlik Afişi</h2><p>İsteğe bağlı. Etkinlik listesinde ve duyurularda kullanılır.</p></div></header>
          <div
            className="cev-poster"
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => { event.preventDefault(); choosePoster(event.dataTransfer.files[0]); }}
          >
            {posterPreview
              ? <img src={posterPreview} alt="Etkinlik afişi önizlemesi" />
              : <span className="cev-poster__empty" aria-hidden="true">⇧</span>}
            <div>
              <strong>{posterFile ? posterFile.name : "Afişi buraya sürükleyin"}</strong>
              <small>PNG veya JPG, en fazla 5 MB</small>
              <button type="button" className="coord-btn" onClick={() => fileInputRef.current?.click()}>
                {posterFile ? "Başka dosya seç" : "Dosya seç"}
              </button>
            </div>
            <input ref={fileInputRef} type="file" accept="image/png,image/jpeg" hidden onChange={(event) => choosePoster(event.target.files[0])} />
          </div>
        </section>
      </div>

      <aside className="cev-form__side" aria-label="Tarih ve gruplar">
        <section className="coord-card cev-s-date">
          <EventCalendar value={form.date} onChange={(date) => setForm((current) => ({ ...current, date }))} />
          <p className="cev-selected-date">{selectedDateLabel}</p>
          <div className="cev-times">
            <div className="cev-field">
              <label htmlFor="cev-start">Başlangıç *</label>
              <input id="cev-start" type="time" name="startTime" className="coord-input" value={form.startTime} onChange={changeField} />
            </div>
            <div className="cev-field">
              <label htmlFor="cev-end">Bitiş *</label>
              <input id="cev-end" type="time" name="endTime" className="coord-input" value={form.endTime} onChange={changeField} />
            </div>
          </div>
        </section>

        <section className="coord-card cev-s-groups" aria-labelledby="cev-groups-title">
          <header>
            <div>
              <h2 id="cev-groups-title">{groupsTitle} *</h2>
              <p>{scope.internal ? "Etkinliğin duyurulacağı gönüllü grupları" : "Etkinliği düzenleyen gönüllü grupları"}</p>
            </div>
          </header>
          {loadingOptions && <p className="cev-muted">Gruplar yükleniyor...</p>}
          {!loadingOptions && groups.length === 0 && <p className="cev-muted">Henüz grup yok. Devam etmek için bir grup ekleyin.</p>}
          <div className="cev-groups" id="cev-groups" tabIndex={-1}>
            {groups.map((group) => (
              <label className="cev-group" key={group.id}>
                <input type="checkbox" checked={selectedGroupIds.includes(group.id)} onChange={() => toggleGroup(group.id)} />
                <i style={{ background: group.color }} aria-hidden="true" />
                <span>{group.name}</span>
                <small>{group.memberCount}</small>
              </label>
            ))}
          </div>
          {showNewGroup ? (
            <div className="cev-new-group">
              <input
                className="coord-input"
                value={newGroupName}
                onChange={(event) => setNewGroupName(event.target.value)}
                onKeyDown={(event) => { if (event.key === "Enter") handleAddGroup(event); }}
                placeholder="Grup adı"
                aria-label="Yeni grup adı"
                autoFocus
              />
              <button type="button" className="coord-btn is-primary" onClick={handleAddGroup} disabled={addingGroup}>{addingGroup ? "Ekleniyor" : "Ekle"}</button>
            </div>
          ) : (
            <button type="button" className="coord-btn cev-add-group" onClick={() => setShowNewGroup(true)}>Yeni grup</button>
          )}
        </section>
      </aside>

      <div className="cev-form__footer">
        {message && <div role="alert" className="coord-message is-error">{message}</div>}
        <button type="button" className="coord-btn" onClick={onCancel} disabled={submitting}>Vazgeç</button>
        <button type="submit" className="coord-btn is-primary" disabled={submitting || loadingOptions}>{submitting ? "Kaydediliyor..." : "Kaydet"}</button>
      </div>
    </form>
  );
}
