import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useEffect, useRef, useState } from "react";
import { Button, Icon } from "../../../components/workspace";
import { FIELD_ICONS, typeLabel } from "../model/form.schema";

const sampleTexts = { full_name: "Adınızı ve soyadınızı yazınız", email: "ornek@email.com", phone: "05__ ___ __ __", long_text: "Cevabınızı yazınız" };
const fileTypes = [["PDF", [".pdf"]], ["Word", [".doc", ".docx"]], ["Görsel", [".png", ".jpg", ".jpeg"]]];

/** Sorunun, formu dolduran kişinin göreceği hâli. */
function FieldPreview({ field }) {
  if (field.type === "multiple_choice") return <span className="fb-choices">{(field.options ?? []).map((option, index) => <span key={index}><i />{option || "Boş seçenek"}</span>)}</span>;
  if (field.type === "file") return <span className="fb-fake is-file"><Icon name="upload" size={17} />{field.fileSettings?.acceptedTypes.join(", ")}, en fazla {field.fileSettings?.maxSizeMb ?? 10} MB</span>;
  if (field.type === "date") return <span className="fb-fake">gg.aa.yyyy<Icon name="calendar" size={17} /></span>;
  return <span className={`fb-fake${field.type === "long_text" ? " is-tall" : ""}`}>{field.placeholder || sampleTexts[field.type]}</span>;
}

function OptionsEditor({ field, onChange }) {
  const list = useRef(null), focusIndex = useRef(null);
  const options = field.options ?? [];
  useEffect(() => {
    if (focusIndex.current === null) return;
    const input = list.current.querySelectorAll("input")[focusIndex.current];
    input?.focus(); input?.select();
    focusIndex.current = null;
  }, [options.length]);
  function insert(index) {
    if (options.length >= 50) return;
    focusIndex.current = index;
    onChange({ options: [...options.slice(0, index), `Seçenek ${options.length + 1}`, ...options.slice(index)] });
  }
  function remove(index) {
    if (options.length <= 1) return;
    focusIndex.current = Math.max(0, index - 1);
    onChange({ options: options.filter((_, optionIndex) => optionIndex !== index) });
  }
  return <div className="fb-options" ref={list}>
    {options.map((option, index) => <div key={index}><i aria-hidden="true" />
      <input className="fb-ghost" aria-label={`${index + 1}. seçenek`} maxLength={200} value={option} placeholder="Seçenek yazın"
        onChange={(event) => onChange({ options: options.map((item, optionIndex) => optionIndex === index ? event.target.value : item) })}
        onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); insert(index + 1); } else if (event.key === "Backspace" && !option) { event.preventDefault(); remove(index); } }} />
      <button type="button" className="ws-icon-btn" aria-label={`${index + 1}. seçeneği sil`} disabled={options.length <= 1} onClick={() => remove(index)}><Icon name="close" size={16} /></button>
    </div>)}
    <Button quiet small icon="plus" onClick={() => insert(options.length)}>Seçenek ekle</Button>
  </div>;
}

function FileEditor({ field, onChange }) {
  const { acceptedTypes = [], maxSizeMb = 10 } = field.fileSettings ?? {};
  function toggle(extensions, on) {
    const next = on ? [...new Set([...acceptedTypes, ...extensions])] : acceptedTypes.filter((type) => !extensions.includes(type));
    if (next.length) onChange({ fileSettings: { acceptedTypes: next, maxSizeMb } });
  }
  return <div className="fb-file">
    <fieldset><legend>Kabul edilen dosyalar</legend>{fileTypes.map(([label, extensions]) => <label key={label}><input type="checkbox" checked={extensions.some((type) => acceptedTypes.includes(type))} onChange={(event) => toggle(extensions, event.target.checked)} />{label}</label>)}</fieldset>
    <label>En büyük boyut<select className="ws-input" value={maxSizeMb} onChange={(event) => onChange({ fileSettings: { acceptedTypes, maxSizeMb: Number(event.target.value) } })}>{[...new Set([1, 2, 5, 10, maxSizeMb])].sort((a, b) => a - b).map((size) => <option key={size} value={size}>{size} MB</option>)}</select></label>
  </div>;
}

/** Başlık sunucuda boş olamaz; silinirken taslağa yazılmaz, boş bırakılırsa eskisi geri gelir. */
function LabelInput({ field, isNew, onChange }) {
  const [text, setText] = useState(field.label);
  const input = useRef(null);
  useEffect(() => {
    // Dokunmatikte her soru açılışında klavyenin çıkması ekranı kapatır; yalnızca yeni soruda odaklanılır.
    if (isNew || !window.matchMedia?.("(hover: none)")?.matches) input.current.focus();
    if (isNew) input.current.select();
  }, [isNew]);
  return <textarea rows={1} ref={input} className="fb-ghost fb-card__label" aria-label="Soru" maxLength={200} value={text} placeholder="Sorunuzu yazın"
    onChange={(event) => { const next = event.target.value.replace(/\n/g, " "); setText(next); if (next.trim()) onChange({ label: next }); }}
    onBlur={() => { if (!text.trim()) setText(field.label); }} />;
}

export function FieldCard({ field, sectionId, number, selected, isNew, canMoveUp, canMoveDown, onSelect, onClose, onChange, onMove, onDuplicate, onRemove }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging, isOver, active } = useSortable({ id: `field:${field.id}`, data: { kind: "field", fieldId: field.id, sectionId, label: field.label } });
  const card = useRef(null);
  useEffect(() => { if (selected) card.current?.scrollIntoView?.({ block: "nearest", behavior: "smooth" }); }, [selected]);
  const classes = ["fb-card", selected && "is-selected", isDragging && "is-dragging", isOver && active?.data.current?.kind === "palette" && "is-target"].filter(Boolean).join(" ");

  return <div ref={(node) => { setNodeRef(node); card.current = node; }} className={classes} style={{ transform: CSS.Transform.toString(transform), transition }} onKeyDown={(event) => { if (event.key === "Escape" && selected) onClose(); }}>
    <div className="fb-card__gutter"><span>{number}</span><button type="button" aria-label={`${field.label} sorusunu sürükle`} title="Sürükleyerek taşıyın" {...attributes} {...listeners}><Icon name="grip" /></button></div>
    {!selected ? <button type="button" className="fb-card__view" aria-label={`${field.label} sorusunu düzenle`} onClick={onSelect}>
      <strong>{field.label}{field.required && <em title="Zorunlu"> *</em>}</strong>
      {field.description && <small>{field.description}</small>}
      <FieldPreview field={field} />
    </button> : <div className="fb-card__edit">
      <LabelInput field={field} isNew={isNew} onChange={onChange} />
      <input className="fb-ghost fb-card__help" aria-label="Yardım metni" maxLength={1000} placeholder="Açıklama ekleyin (isteğe bağlı)" value={field.description ?? ""} onChange={(event) => onChange({ description: event.target.value })} />
      {field.type === "multiple_choice" ? <OptionsEditor field={field} onChange={onChange} />
        : field.type === "file" ? <FileEditor field={field} onChange={onChange} />
          : field.type === "date" ? <FieldPreview field={field} />
            : <label className="fb-sample"><span>Alanın içinde görünecek örnek</span><input className="ws-input" maxLength={300} placeholder={sampleTexts[field.type]} value={field.placeholder ?? ""} onChange={(event) => onChange({ placeholder: event.target.value })} /></label>}
      <footer>
        <span className="fb-card__type"><Icon name={FIELD_ICONS[field.type]} size={16} />{typeLabel(field.type)}</span>
        <label className="fb-toggle">Zorunlu<input type="checkbox" role="switch" checked={field.required} onChange={(event) => onChange({ required: event.target.checked })} /></label>
        <div>
          <button type="button" className="ws-icon-btn" title="Yukarı taşı" aria-label="Yukarı taşı" disabled={!canMoveUp} onClick={() => onMove(-1)}><Icon name="up" /></button>
          <button type="button" className="ws-icon-btn" title="Aşağı taşı" aria-label="Aşağı taşı" disabled={!canMoveDown} onClick={() => onMove(1)}><Icon name="down" /></button>
          <button type="button" className="ws-icon-btn" title="Çoğalt" aria-label="Soruyu çoğalt" onClick={onDuplicate}><Icon name="copy" /></button>
          <button type="button" className="ws-icon-btn is-danger" title="Sil" aria-label="Soruyu sil" onClick={onRemove}><Icon name="trash" /></button>
        </div>
      </footer>
    </div>}
  </div>;
}
