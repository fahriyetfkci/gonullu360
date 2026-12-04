import { useEffect, useState } from "react";
import { deleteForm, downloadSubmissionFile, getForm, getForms, getFormSubmissions } from "../../services/api";
import { FormRenderer } from "./components/FormRenderer";
import { createEmptyForm } from "./model/form.schema";
import { FormBuilderPage } from "./FormBuilderPage";
import { clearSelectedForm, loadDraft, loadPublishedForm, selectFormForEditing, startNewDraft } from "./services/draftStorage";
import Navbar from "../../components/Navbar";
import Sidebar from "../../components/Sidebar";
import "./form-builder.css";

const FORM_VIEW_KEY = "gonullu360.form-builder.active-view";
const FORM_SCOPE_KEY = "gonullu360.form-builder.management-scope";
const FORM_RETURN_VIEW_KEY = "gonullu360.form-builder.return-view";
const FORM_SELECTED_KEY = "gonullu360.form-builder.selected-form";
const RESTORABLE_VIEWS = new Set(["tools", "builder", "manage", "preview", "published", "responses"]);

function readSessionValue(key, fallback) {
  try {
    return sessionStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

function readSelectedForm() {
  try {
    const value = sessionStorage.getItem(FORM_SELECTED_KEY);
    return value ? JSON.parse(value) : null;
  } catch {
    return null;
  }
}

const toolCards = [
  { id: "builder", label: "Form Oluştur", icon: "grid" },
  { id: "manage", label: "Önceki Formlar", icon: "document" },
  { id: "analysis", label: "Form Analizi", icon: "chart" },
  { id: "responses", label: "Yanıtlar", icon: "responses" },
  { id: "publish", label: "Paylaş ve Yayınla", icon: "share" },
  { id: "settings", label: "Ayarlar", icon: "settings" },
];

function ToolIcon({ name }) {
  const paths = {
    grid: <><rect x="4" y="4" width="6" height="6" /><rect x="14" y="4" width="6" height="6" /><rect x="4" y="14" width="6" height="6" /><rect x="14" y="14" width="6" height="6" /></>,
    document: <><path d="M7 3h7l4 4v14H7z" /><path d="M14 3v5h5M10 12h6M10 16h6" /></>,
    chart: <><path d="M5 20V11M12 20V4M19 20v-7" /></>,
    responses: <><rect x="6" y="4" width="14" height="14" rx="1" /><path d="M4 8H2v14h14v-2M10 9.5a3 3 0 1 1 4.6 2.5c-1.6.9-1.6 1.5-1.6 2.2M13 17.5h.01" /></>,
    share: <><path d="M12 16V3M8 7l4-4 4 4" /><path d="M6 10H4v11h16V10h-2" /></>,
    settings: <><path d="M4 6h16M4 12h16M4 18h16M8 3v6M16 9v6M10 15v6" /></>,
  };

  return <svg viewBox="0 0 24 24" aria-hidden="true">{paths[name]}</svg>;
}

export default function FormBuilderFeature() {
  const [view, setView] = useState(() => {
    const storedView = readSessionValue(FORM_VIEW_KEY, "tools");
    return RESTORABLE_VIEWS.has(storedView) ? storedView : "tools";
  });
  const [previewSchema, setPreviewSchema] = useState(
    () => loadDraft()?.schema ?? createEmptyForm(),
  );
  const [published, setPublished] = useState(() => loadPublishedForm());
  const [returnView, setReturnView] = useState(() => readSessionValue(FORM_RETURN_VIEW_KEY, "builder"));
  const [builderKey, setBuilderKey] = useState(0);
  const [forms, setForms] = useState([]);
  const [formsLoading, setFormsLoading] = useState(false);
  const [formsError, setFormsError] = useState(null);
  const [managementScope, setManagementScope] = useState(() => readSessionValue(FORM_SCOPE_KEY, "published"));
  const [responses, setResponses] = useState([]);
  const [responsesPagination, setResponsesPagination] = useState(null);
  const [responsesLoading, setResponsesLoading] = useState(false);
  const [selectedForm, setSelectedForm] = useState(() => readSelectedForm());
  const [responsesPage, setResponsesPage] = useState(1);

  useEffect(() => {
    sessionStorage.setItem(FORM_VIEW_KEY, view);
    sessionStorage.setItem(FORM_SCOPE_KEY, managementScope);
    sessionStorage.setItem(FORM_RETURN_VIEW_KEY, returnView);
    if (selectedForm) sessionStorage.setItem(FORM_SELECTED_KEY, JSON.stringify(selectedForm));
    else sessionStorage.removeItem(FORM_SELECTED_KEY);
  }, [managementScope, returnView, selectedForm, view]);

  useEffect(() => {
    const clearFormLocationWhenLeaving = () => {
      const destination = window.location.hash.replace("#", "");
      if (destination === "forms" || destination.startsWith("forms/")) return;
      sessionStorage.removeItem(FORM_VIEW_KEY);
      sessionStorage.removeItem(FORM_SCOPE_KEY);
      sessionStorage.removeItem(FORM_RETURN_VIEW_KEY);
      sessionStorage.removeItem(FORM_SELECTED_KEY);
    };

    window.addEventListener("hashchange", clearFormLocationWhenLeaving);
    return () => window.removeEventListener("hashchange", clearFormLocationWhenLeaving);
  }, []);

  // Bildirimden gelen "forms/responses/<id>" bağlantısını mevcut cevaplar
  // görünümünde açar.
  useEffect(() => {
    const match = window.location.hash.match(/^#forms\/responses\/(\d+)$/);
    if (!match) return undefined;

    let active = true;
    getForm(Number(match[1]))
      .then((form) => {
        if (active && form) openResponses(form);
      })
      .catch(() => undefined);

    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (view !== "manage") return undefined;
    let active = true;
    setFormsLoading(true);
    setFormsError(null);
    getForms(managementScope === "drafts" ? "draft" : "published")
      .then((result) => { if (active) setForms(result.forms ?? []); })
      .catch((error) => { if (active) setFormsError(error.response?.data?.error || "Formlar yüklenirken bir hata oluştu."); })
      .finally(() => { if (active) setFormsLoading(false); });
    return () => { active = false; };
  }, [managementScope, view]);

  useEffect(() => {
    if (view !== "responses" || !selectedForm) return undefined;
    let active = true;
    setResponsesLoading(true);
    setFormsError(null);
    getFormSubmissions(selectedForm.id, responsesPage, 20)
      .then((result) => {
        if (!active) return;
        setResponses(result.submissions ?? []);
        setResponsesPagination(result.pagination ?? null);
      })
      .catch((error) => { if (active) setFormsError(error.response?.data?.error || "Form cevapları yüklenirken bir hata oluştu."); })
      .finally(() => { if (active) setResponsesLoading(false); });
    return () => { active = false; };
  }, [responsesPage, selectedForm, view]);

  function openManagement(scope = "published") {
    setManagementScope(scope);
    setView("manage");
  }

  function editManagedForm(form) {
    selectFormForEditing(form);
    setPublished(loadPublishedForm());
    setBuilderKey((value) => value + 1);
    setView("builder");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function removeManagedForm(form) {
    const accepted = window.confirm(`“${form.title}” formunu silmek istediğinize emin misiniz? Formun sürümleri ve cevapları da silinecek.`);
    if (!accepted) return;
    try {
      await deleteForm(form.id);
      clearSelectedForm(form.id);
      setForms((items) => items.filter((item) => item.id !== form.id));
      if (published?.formId === form.id) setPublished(null);
    } catch (error) {
      setFormsError(error.response?.data?.error || "Form silinirken bir hata oluştu.");
    }
  }

  function openResponses(form, page = 1) {
    setSelectedForm(form);
    setResponsesPage(page);
    setView("responses");
  }

  function fieldLabel(fieldId) {
    return selectedForm?.schema?.sections
      ?.flatMap((section) => section.fields)
      .find((field) => field.id === fieldId)?.label ?? fieldId;
  }

  async function downloadResponseFile(response, file) {
    try {
      await downloadSubmissionFile(selectedForm.id, response.id, file);
    } catch (error) {
      window.alert(error.response?.data?.error || "Dosya indirilemedi.");
    }
  }

  function backToTools() {
    setView("tools");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  let content;

  if (view === "tools") {
    content = (
      <main className="form-builder-feature form-tools-view">
        <section className="form-tools-panel" aria-labelledby="form-tools-title">
          <h1 id="form-tools-title">Form Araçları</h1>
          <div className="form-tools-grid">
            {toolCards.map((tool) => {
              const isAvailable = tool.id === "builder" || tool.id === "manage";
              return (
                <button
                  className="form-tool-card"
                  type="button"
                  key={tool.id}
                  aria-disabled={!isAvailable}
                  onClick={() => {
                    if (tool.id === "builder") setView("builder");
                    if (tool.id === "manage") openManagement("published");
                  }}
                >
                  <ToolIcon name={tool.icon} />
                  <span>{tool.label}</span>
                </button>
              );
            })}
          </div>
        </section>
      </main>
    );
  } else if (view === "preview" || view === "published") {
    const schema = view === "preview" ? previewSchema : published?.schema;

    content = (
      <div className="form-builder-feature">
        <div className="preview-page">
          <div className="preview-toolbar">
            <button type="button" onClick={() => setView(returnView)}>
              ← {returnView === "manage" ? "Form listesine dön" : "Düzenleyiciye dön"}
            </button>
            <div>
              <strong>
                {view === "preview"
                  ? "Taslak Önizlemesi"
                  : `Yayındaki Form · Sürüm ${published?.version ?? "-"}`}
              </strong>
              <span>
                {view === "preview"
                  ? "Bu görünüm henüz yayınlanmadı."
                  : "Kullanıcıların göreceği sabit form."}
              </span>
            </div>
          </div>
          <div className="preview-canvas">
            {schema ? (
              <FormRenderer schema={schema} preview={view === "preview"} formId={published?.formId} />
            ) : (
              <div className="missing-form">Yayınlanmış bir form bulunamadı.</div>
            )}
          </div>
        </div>
      </div>
    );
  } else if (view === "responses") {
    content = (
      <div className="form-builder-feature forms-management-view">
        <header className="forms-management-header">
          <div><span>FORM CEVAPLARI</span><h1>{selectedForm?.title}</h1><p>Gönderilen cevapları ve eklenen dosyaları görüntüleyin.</p></div>
          <button type="button" onClick={() => setView("manage")}>← Form listesine dön</button>
        </header>
        {formsError && <p className="forms-management-error">{formsError}</p>}
        {responsesLoading ? <div className="forms-management-empty">Cevaplar yükleniyor...</div> : responses.length === 0 ? <div className="forms-management-empty">Bu forma henüz cevap gönderilmemiş.</div> : (
          <div className="form-responses-list">
            {responses.map((response) => <article className="form-response-card" key={response.id}>
              <div className="form-response-card__heading"><strong>Cevap #{response.id}</strong><time>{new Date(response.submittedAt).toLocaleString("tr-TR")}</time></div>
              <dl>{Object.entries(response.answers ?? {}).map(([fieldId, value]) => <div key={fieldId}><dt>{fieldLabel(fieldId)}</dt><dd>{String(value || "—")}</dd></div>)}</dl>
              {response.files?.length > 0 && <div className="form-response-files">
                {response.files.map((file) => <button type="button" key={file.id} onClick={() => downloadResponseFile(response, file)}>
                  İndir · {fieldLabel(file.fieldId)} · {file.originalName} ({Math.max(1, Math.round(file.size / 1024))} KB)
                </button>)}
              </div>}
            </article>)}
            {responsesPagination?.totalPages > 1 && <div className="form-responses-pagination">
              <button type="button" disabled={responsesPagination.page <= 1} onClick={() => openResponses(selectedForm, responsesPagination.page - 1)}>Önceki</button>
              <span>{responsesPagination.page} / {responsesPagination.totalPages}</span>
              <button type="button" disabled={responsesPagination.page >= responsesPagination.totalPages} onClick={() => openResponses(selectedForm, responsesPagination.page + 1)}>Sonraki</button>
            </div>}
          </div>
        )}
      </div>
    );
  } else if (view === "manage") {
    content = (
      <div className="form-builder-feature forms-management-view">
        <header className="forms-management-header">
          <div>
            <span>FORM YÖNETİMİ</span>
            <h1>{managementScope === "drafts" ? "Taslaklar" : "Geçmiş Formlar"}</h1>
            <p>{managementScope === "drafts" ? "Kaydettiğiniz taslakları buradan düzenleyin veya silin." : "Yayımlanmış önceki formlarınızı buradan yönetin."}</p>
          </div>
          <button
            className="form-tools-back"
            type="button"
            onClick={() => {
              setView(managementScope === "drafts" ? "builder" : "tools");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          >
            ← {managementScope === "drafts" ? "Form Oluşturmaya Dön" : "Form Araçlarına Dön"}
          </button>
        </header>
        {formsError && <p className="forms-management-error">{formsError}</p>}
        {formsLoading ? <div className="forms-management-empty">Formlar yükleniyor...</div> : forms.length === 0 ? <div className="forms-management-empty">{managementScope === "drafts" ? "Henüz kaydedilmiş bir taslak yok." : "Henüz kaydedilmiş bir form yok."}</div> : (
          <div className="forms-management-list">
            {forms.map((form) => <article className="managed-form-card" key={form.id}>
              <div className="managed-form-card__info">
                <div><h2>{form.title}</h2><span className={`form-status form-status--${form.status}`}>{form.status === "published" ? "Yayında" : "Taslak"}</span></div>
                <p>{form.description || "Açıklama eklenmemiş."}</p>
                <small>Son güncelleme: {new Date(form.updatedAt).toLocaleString("tr-TR")} · {form.submissionCount ?? 0} cevap</small>
              </div>
              <div className="managed-form-card__actions">
                {managementScope !== "drafts" && <button type="button" onClick={() => openResponses(form)}>Cevaplar</button>}
                <button type="button" onClick={() => { setPreviewSchema(structuredClone(form.schema)); setReturnView("manage"); setView("preview"); }}>Önizle</button>
                <button type="button" onClick={() => editManagedForm(form)}>Düzenle</button>
                <button className="danger" type="button" onClick={() => removeManagedForm(form)}>Sil</button>
              </div>
            </article>)}
          </div>
        )}
      </div>
    );
  } else {
    content = (
      <div className="form-builder-feature">
        <FormBuilderPage
          key={builderKey}
          onBack={backToTools}
          onNewForm={() => {
            startNewDraft();
            setPublished(null);
            setBuilderKey((value) => value + 1);
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          onManageForms={() => openManagement("drafts")}
          onPreview={(schema) => {
            setPreviewSchema(structuredClone(schema));
            setReturnView("builder");
            setView("preview");
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          onOpenPublished={(nextPublished) => {
            setPublished(nextPublished);
            setReturnView("builder");
            setView("published");
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
        />
      </div>
    );
  }

  return (
    <div className="form-management-shell">
      <Sidebar />
      <div className="form-management-page">
        <Navbar />
        {content}
      </div>
    </div>
  );
}
