const FIELD_CATALOG = [
  { type: "full_name", label: "Ad Soyad" },
  { type: "email", label: "E-posta" },
  { type: "phone", label: "Telefon" },
  { type: "multiple_choice", label: "\xC7oktan Se\xE7meli Soru" },
  { type: "date", label: "Tarih Se\xE7ici" },
  { type: "file", label: "Dosya Y\xFCkleme" },
  { type: "long_text", label: "A\xE7\u0131k U\xE7lu Soru" }
];
function createId(prefix) {
  const randomId = window.crypto?.randomUUID?.()
    ?? `${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`;
  return `${prefix}_${randomId}`;
}
function createField(type) {
  const catalogItem = FIELD_CATALOG.find((item) => item.type === type);
  const base = {
    id: createId("field"),
    type,
    label: catalogItem?.label ?? "Yeni Alan",
    required: false
  };
  if (type === "multiple_choice") {
    return { ...base, options: ["Se\xE7enek 1", "Se\xE7enek 2"] };
  }
  if (type === "file") {
    return {
      ...base,
      fileSettings: {
        acceptedTypes: [".pdf", ".doc", ".docx"],
        maxSizeMb: 10
      }
    };
  }
  return base;
}
function createEmptyForm() {
  return {
    schemaVersion: 1,
    id: createId("form"),
    title: "",
    description: "",
    sections: [
      { id: createId("section"), title: "", fields: [] }
    ]
  };
}
const FIELD_ICONS = { full_name: "person", email: "at", phone: "telephone", multiple_choice: "choice", date: "calendar", file: "upload", long_text: "paragraph" };
const FIELD_GROUPS = [
  { label: "Kişi bilgileri", types: ["full_name", "email", "phone"] },
  { label: "Sorular", types: ["multiple_choice", "long_text", "date", "file"] },
];
const typeLabel = (type) => FIELD_CATALOG.find((item) => item.type === type)?.label ?? type;

/** Yayını engelleyen ilk sorun; yoksa null. Sunucudaki isFormDefinitionPublishable ile aynı kurallar. */
function publishProblem(schema) {
  if (schema.title.trim().length < 2) return { text: "Yayınlamadan önce forma bir ad verin." };
  const fields = schema.sections.flatMap((section) => section.fields);
  if (!fields.length) return { text: "Yayınlamak için en az bir soru ekleyin." };
  const broken = fields.find((field) => field.type === "multiple_choice" && (!field.options?.length || field.options.some((option) => !option.trim())));
  return broken ? { fieldId: broken.id, text: `“${broken.label}” sorusunda boş bir seçenek var.` } : null;
}

// Sunucudan dönen JSON'un anahtar sırası farklı olabilir; karşılaştırmadan önce sıralanır.
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.keys(value).sort().filter((key) => value[key] !== undefined && value[key] !== "").map((key) => [key, canonical(value[key])]));
}
const sameForm = (a, b) => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));

export {
  FIELD_CATALOG,
  FIELD_GROUPS,
  FIELD_ICONS,
  createEmptyForm,
  createField,
  createId,
  publishProblem,
  sameForm,
  typeLabel
};
