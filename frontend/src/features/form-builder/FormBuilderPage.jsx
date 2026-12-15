import { DndContext, DragOverlay, KeyboardSensor, MouseSensor, TouchSensor, closestCenter, pointerWithin, useDraggable, useDroppable, useSensor, useSensors } from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { Button, Empty, Icon, Notice, Segments, Workspace } from "../../components/workspace";
import { useAuth } from "../auth/AuthProvider";
import { FieldCard } from "./components/FieldCard";
import { FormRenderer } from "./components/FormRenderer";
import { formReducer } from "./model/form.reducer";
import { FIELD_GROUPS, FIELD_ICONS, createEmptyForm, createField, createId, publishProblem, sameForm, typeLabel } from "./model/form.schema";
import { loadDraft, saveDraft as cacheDraft } from "./services/draftStorage";
import { getFormApiErrorMessage, getFormDraft, getPublishedForm, publishFormDraft, saveFormDraft } from "./services/formApi";
import { formHref, formUrl, useCopyLink } from "./share";
import Submissions from "./Submissions";

const SAVE_LABELS = { idle: "Yeni form", dirty: "Kaydediliyor…", saving: "Kaydediliyor…", saved: "Kaydedildi", error: "Kaydedilemedi" };

function cacheDraftSafely(schema, revision, scope) {
  try {
    cacheDraft(schema, revision, scope);
  } catch {
    // Tarayıcı deposu kullanılamasa da asıl kayıt sunucudadır.
  }
}

// Paletten gelen alan yalnızca üzerinde durduğu yere bırakılır; alanların kendisi en yakın komşuya göre sıralanır.
function detectCollision(args) {
  if (args.active.data.current?.kind !== "palette") return closestCenter(args);
  const hits = pointerWithin(args);
  const field = hits.find((hit) => String(hit.id).startsWith("field:"));
  return field ? [field] : hits;
}

function PaletteItem({ type, onAdd }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: `palette:${type}`, data: { kind: "palette", fieldType: type, label: typeLabel(type) } });
  return <button ref={setNodeRef} className={isDragging ? "is-dragging" : ""} type="button" onClick={onAdd} {...listeners} {...attributes}><Icon name={FIELD_ICONS[type]} size={19} />{typeLabel(type)}</button>;
}

function BuilderSection({ section, index, count, children, onTitleChange, onRemove }) {
  const { setNodeRef, isOver } = useDroppable({ id: `section:${section.id}`, data: { kind: "section", sectionId: section.id } });
  return <section ref={setNodeRef} className={`fb-section${isOver ? " is-over" : ""}`}>
    {(count > 1 || section.title) && <header>
      <input className="fb-ghost" aria-label={`${index + 1}. bölüm başlığı`} maxLength={200} value={section.title ?? ""} placeholder={`${index + 1}. bölümün başlığı`} onChange={(event) => onTitleChange(event.target.value)} />
      {count > 1 && <button type="button" className="ws-icon-btn" title="Bölümü sil" aria-label={`${index + 1}. bölümü sil`} onClick={onRemove}><Icon name="trash" size={17} /></button>}
    </header>}
    <SortableContext items={section.fields.map((field) => `field:${field.id}`)} strategy={verticalListSortingStrategy}>
      {section.fields.length ? children : <p className="fb-section__empty"><strong>Bu bölüm boş</strong>Bir soru türüne tıklayın ya da buraya sürükleyin.</p>}
    </SortableContext>
  </section>;
}

export function FormBuilderPage({ clientFormId, template, initialTab, onBack }) {
  const { user } = useAuth();
  const scope = `${user.orgId}:${user.id}:${clientFormId}`;
  const initialDraft = useMemo(() => loadDraft(scope), [scope]);
  const initialSchema = useMemo(() => template ?? initialDraft?.schema ?? { ...createEmptyForm(), id: clientFormId }, [template, initialDraft, clientFormId]);
  const [schema, dispatch] = useReducer(formReducer, initialSchema);
  const [tab, setTab] = useState(initialTab);
  const [saveState, setSaveState] = useState("idle"), [isHydrated, setIsHydrated] = useState(false), [publishing, setPublishing] = useState(false);
  const [published, setPublished] = useState(null), [answerCount, setAnswerCount] = useState(null);
  const [selected, setSelected] = useState({ id: null, isNew: false });
  const [activeLabel, setActiveLabel] = useState(null), [message, setMessage] = useState(null), [undo, setUndo] = useState(null), [phone, setPhone] = useState(false);
  const { copiedId, copy } = useCopyLink();
  const revision = useRef(0), saveQueue = useRef(Promise.resolve()), autoSaveTimer = useRef(null), conflicted = useRef(false);
  // Boş yeni form ilk değişiklikte, şablondan gelen form hemen kaydedilir.
  const lastSavedSchema = useRef(template?.sections[0].fields.length ? "" : JSON.stringify(initialSchema));
  const latest = useRef({});
  // Dokunmatikte kısa bir basılı tutma beklenir; yoksa sayfayı kaydırmak soruyu sürüklerdi.
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [remoteDraft, remotePublished] = await Promise.all([getFormDraft(clientFormId), getPublishedForm(clientFormId)]);
        if (!active) return;
        if (remoteDraft?.schema) {
          dispatch({ type: "REPLACE_SCHEMA", schema: remoteDraft.schema });
          revision.current = remoteDraft.revision;
          lastSavedSchema.current = JSON.stringify(remoteDraft.schema);
        }
        setPublished(remotePublished);
        setSaveState(remoteDraft ? "saved" : "idle");
      } catch (error) {
        if (!active) return;
        setSaveState("error");
        setMessage({ tone: "error", text: getFormApiErrorMessage(error) });
      } finally {
        if (active) setIsHydrated(true);
      }
    })();
    return () => { active = false; };
  }, [clientFormId]);

  const enqueueSave = useCallback((nextSchema) => {
    const task = saveQueue.current.catch(() => undefined).then(async () => {
      const serialized = JSON.stringify(nextSchema);
      if (revision.current > 0 && serialized === lastSavedSchema.current) return { revision: revision.current };
      setSaveState("saving");
      try {
        const saved = await saveFormDraft(nextSchema, revision.current);
        revision.current = saved.revision;
        lastSavedSchema.current = serialized;
        cacheDraftSafely(nextSchema, saved.revision, scope);
        setMessage((current) => current?.save ? null : current);
        setSaveState("saved");
        return saved;
      } catch (error) {
        conflicted.current = error?.response?.status === 409;
        cacheDraftSafely(nextSchema, revision.current, scope);
        setSaveState("error");
        setMessage({ tone: "error", text: getFormApiErrorMessage(error), save: true });
        throw error;
      }
    });
    saveQueue.current = task;
    return task;
  }, [scope]);

  latest.current = { schema, isHydrated, enqueueSave };
  useEffect(() => {
    if (!isHydrated || JSON.stringify(schema) === lastSavedSchema.current) return undefined;
    setSaveState("dirty");
    autoSaveTimer.current = window.setTimeout(() => { void enqueueSave(schema).catch(() => undefined); }, 900);
    return () => window.clearTimeout(autoSaveTimer.current);
  }, [enqueueSave, isHydrated, schema]);

  // Sayfadan çıkılırken bekleyen son değişiklik de kaydedilir.
  useEffect(() => () => {
    const { schema: last, isHydrated: ready, enqueueSave: save } = latest.current;
    if (ready && !conflicted.current && JSON.stringify(last) !== lastSavedSchema.current) void save(last).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!undo) return undefined;
    const timer = setTimeout(() => setUndo(null), 8000);
    return () => clearTimeout(timer);
  }, [undo]);

  const order = schema.sections.flatMap((section, sectionIndex) => section.fields.map((field, index) => ({ field, section, sectionIndex, index })));
  const hasChanges = !published || !sameForm(schema, published.schema);
  const selectedPlace = order.find((item) => item.field.id === selected.id);

  function insertField(field, sectionId, index) {
    dispatch({ type: "INSERT_FIELD", field, sectionId, index });
    setSelected({ id: field.id, isNew: true });
    setMessage(null);
  }
  function addField(type) {
    const last = schema.sections[schema.sections.length - 1];
    if (selectedPlace) insertField(createField(type), selectedPlace.section.id, selectedPlace.index + 1);
    else insertField(createField(type), last.id, last.fields.length);
  }
  function moveField({ field, section, sectionIndex, index }, offset) {
    const target = index + offset;
    if (target >= 0 && target < section.fields.length) dispatch({ type: "MOVE_FIELD", fieldId: field.id, sectionId: section.id, index: target });
    else {
      const next = schema.sections[sectionIndex + offset];
      if (next) dispatch({ type: "MOVE_FIELD", fieldId: field.id, sectionId: next.id, index: offset > 0 ? 0 : next.fields.length });
    }
  }
  function removeWithUndo(action, text) {
    const after = formReducer(schema, action);
    setUndo({ schema, after, text });
    dispatch({ type: "REPLACE_SCHEMA", schema: after });
    setSelected({ id: null });
  }

  async function handlePublish() {
    const problem = publishProblem(schema);
    if (problem) {
      setTab("edit");
      if (problem.fieldId) setSelected({ id: problem.fieldId, isNew: false });
      setMessage({ tone: "error", text: problem.text });
      return;
    }
    setPublishing(true); setMessage(null);
    window.clearTimeout(autoSaveTimer.current);
    try {
      const saved = await enqueueSave(schema);
      setPublished(await publishFormDraft(schema.id, saved.revision));
      setMessage({ tone: "success", text: published ? "Değişiklikler yayında." : "Formunuz yayında, bağlantısını paylaşabilirsiniz.", share: true });
    } catch (error) {
      setMessage({ tone: "error", text: getFormApiErrorMessage(error) });
    } finally {
      setPublishing(false);
    }
  }

  function handleDragEnd(event) {
    setActiveLabel(null);
    const over = event.over?.data.current, active = event.active.data.current;
    const section = schema.sections.find((item) => item.id === over?.sectionId);
    if (!section) return;
    const index = over.kind === "field" ? section.fields.findIndex((field) => field.id === over.fieldId) : section.fields.length;
    if (active.kind === "palette") insertField(createField(active.fieldType), section.id, index);
    else if (active.fieldId !== over.fieldId) dispatch({ type: "MOVE_FIELD", fieldId: active.fieldId, sectionId: section.id, index });
  }

  let number = 0;
  return <Workspace
    title={tab === "answers" ? schema.title || "Adsız form" : "Formu düzenle"}
    onBack={onBack}
    backLabel="Formlar"
    actions={<>
      <span className={`fb-save is-${saveState}`} role="status"><i />{isHydrated ? SAVE_LABELS[saveState] : "Yükleniyor…"}</span>
      <Button primary icon={hasChanges ? "send" : "check"} disabled={!isHydrated || publishing || !hasChanges} onClick={handlePublish}>{publishing ? "Yayınlanıyor…" : !published ? "Yayınla" : hasChanges ? "Değişiklikleri yayınla" : "Yayında"}</Button>
    </>}
  >
    <div className="fb-tabs">
      <Segments label="Form görünümü" value={tab} onChange={setTab} items={[{ id: "edit", label: "Sorular", count: order.length }, { id: "preview", label: "Önizleme" }, { id: "answers", label: "Paylaşım ve cevaplar" }]} />
      {published && hasChanges && isHydrated && <span className="ws-hint">Yayındaki sürümde olmayan değişiklikler var. Doldurucular bunları siz yayınlayınca görür.</span>}
    </div>
    {message && <Notice tone={message.tone}>{message.text}{message.share && <> <button type="button" className="fb-inline" onClick={() => copy(schema.id)}>{copiedId ? "Kopyalandı" : "Bağlantıyı kopyala"}</button></>}</Notice>}

    {!isHydrated ? <p className="ws-muted" role="status">Form yükleniyor…</p>
      : tab === "preview" ? <div className="fb-preview">
        <Segments label="Ekran" value={phone ? "phone" : "wide"} onChange={(value) => setPhone(value === "phone")} items={[{ id: "wide", label: "Bilgisayar" }, { id: "phone", label: "Telefon" }]} />
        <div className={phone ? "is-phone" : ""}><FormRenderer schema={schema} preview /></div>
      </div>
      : tab === "answers" ? (published ? <div className="fb-answers">
        <Submissions formId={published.formId} schema={published.schema} onCount={setAnswerCount} />
        <aside className="ws-panel ws-sticky">
          <h2>Bağlantı</h2>
          <p className="ws-muted">Bu bağlantıya sahip herkes formu doldurabilir, giriş yapması gerekmez.</p>
          <input className="ws-input" readOnly aria-label="Form bağlantısı" value={formUrl(schema.id)} onFocus={(event) => event.target.select()} />
          <div className="ws-actions"><Button primary icon={copiedId ? "check" : "link"} onClick={() => copy(schema.id)}>{copiedId ? "Kopyalandı" : "Kopyala"}</Button><a className="ws-btn" href={formHref(schema.id)} target="_blank" rel="noreferrer"><Icon name="eye" />Formu aç</a></div>
          <dl className="fb-facts"><div><dt>Cevap</dt><dd>{answerCount ?? "–"}</dd></div><div><dt>Yayındaki sürüm</dt><dd>{published.version}</dd></div><div><dt>Yayın tarihi</dt><dd>{new Date(published.publishedAt).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" })}</dd></div></dl>
        </aside>
      </div> : <section className="ws-panel"><Empty title="Form henüz yayında değil">Yayınladığınızda paylaşabileceğiniz bir bağlantı oluşur, gelen cevaplar burada listelenir.</Empty></section>)
      : <DndContext sensors={sensors} collisionDetection={detectCollision} onDragStart={(event) => setActiveLabel(event.active.data.current?.label)} onDragCancel={() => setActiveLabel(null)} onDragEnd={handleDragEnd}>
        <div className="fb-layout">
          <aside className="fb-palette ws-sticky" aria-label="Soru türleri">
            {FIELD_GROUPS.map((group) => <div key={group.label}><h2>{group.label}</h2><div>{group.types.map((type) => <PaletteItem key={type} type={type} onAdd={() => addField(type)} />)}</div></div>)}
            <p className="ws-hint">{selectedPlace ? "Yeni soru, açık olan sorunun altına eklenir." : "Tıklayın ya da forma sürükleyin."}</p>
          </aside>

          <div className="fb-desk">
            <div className="fb-paper">
              <div className="fb-cover">
                <textarea rows={1} aria-label="Form adı" className="fb-title" maxLength={200} value={schema.title} placeholder="Formunuza bir ad verin" onChange={(event) => dispatch({ type: "SET_TITLE", title: event.target.value.replace(/\n/g, " ") })} />
                <textarea rows={1} aria-label="Form açıklaması" className="fb-description" maxLength={2000} value={schema.description ?? ""} placeholder="Formu dolduracak kişilere kısa bir not yazın" onChange={(event) => dispatch({ type: "SET_DESCRIPTION", description: event.target.value })} />
              </div>
              {schema.sections.map((section, sectionIndex) => <BuilderSection key={section.id} section={section} index={sectionIndex} count={schema.sections.length}
                onTitleChange={(title) => dispatch({ type: "UPDATE_SECTION", sectionId: section.id, title })}
                onRemove={() => removeWithUndo({ type: "REMOVE_SECTION", sectionId: section.id }, "Bölüm silindi")}>
                {section.fields.map((field, index) => {
                  number += 1;
                  const place = { field, section, sectionIndex, index };
                  return <FieldCard key={field.id} field={field} sectionId={section.id} number={number} selected={field.id === selected.id} isNew={selected.isNew}
                    canMoveUp={number > 1 || sectionIndex > 0} canMoveDown={number < order.length || sectionIndex < schema.sections.length - 1}
                    onSelect={() => setSelected({ id: field.id, isNew: false })}
                    onClose={() => setSelected({ id: null })}
                    onChange={(changes) => dispatch({ type: "UPDATE_FIELD", fieldId: field.id, changes })}
                    onMove={(offset) => moveField(place, offset)}
                    onDuplicate={() => insertField({ ...structuredClone(field), id: createId("field") }, section.id, index + 1)}
                    onRemove={() => removeWithUndo({ type: "REMOVE_FIELD", fieldId: field.id }, "Soru silindi")} />;
                })}
              </BuilderSection>)}
            </div>
            <Button quiet icon="plus" disabled={schema.sections.length >= 20} onClick={() => dispatch({ type: "ADD_SECTION" })}>Yeni bölüm ekle</Button>
          </div>
        </div>
        <DragOverlay>{activeLabel ? <div className="fb-overlay">{activeLabel}</div> : null}</DragOverlay>
      </DndContext>}

    {/* Silmeden sonra başka bir değişiklik yapıldıysa geri almak onu da silerdi. */}
    {undo && undo.after === schema && tab === "edit" && <div className="fb-undo" role="status">{undo.text}<button type="button" onClick={() => { dispatch({ type: "REPLACE_SCHEMA", schema: undo.schema }); setUndo(null); }}>Geri al</button></div>}
  </Workspace>;
}
