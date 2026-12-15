import { useState } from "react";
import { useAuth } from "../auth/AuthProvider";
import { apiClient } from "../../services/client";
import { Button, Drawer, Empty, Figures, Icon, Notice, Segments, Tag, Workspace } from "../../components/workspace";
import { errorMessage, Status, useApi } from "../coordinator/ui";
import { FIELD_ICONS } from "./model/form.schema";
import { buildTemplate, templates } from "./model/templates";
import { removeDraft } from "./services/draftStorage";
import { useCopyLink } from "./share";

function DeleteDialog({ form, onClose, onDeleted }) {
  const { user } = useAuth();
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  async function remove() {
    setBusy(true); setError("");
    try {
      await apiClient.delete(`/forms/${form.id}`);
      removeDraft(`${user.orgId}:${user.id}:${form.clientFormId}`);
      onDeleted(form);
    } catch (requestError) {
      setError(errorMessage(requestError, "Form silinemedi. Tekrar deneyin."));
      setBusy(false);
    }
  }
  return <Drawer centered title="Formu sil" onClose={() => { if (!busy) onClose(); }}>
    <h2>“{form.title || "Adsız form"}” silinsin mi?</h2>
    {form.submissionCount > 0 && <p><strong>{form.submissionCount} cevap</strong> ve yüklenen dosyalar da silinir.</p>}
    {form.eventCount > 0 && <p>Bu form {form.eventCount} etkinliğin kayıt formu. Etkinlikler kalır ama kayıt formu bağlantısı kalkar.</p>}
    {form.publishedVersion > 0 && <p>Paylaştığınız form bağlantısı artık açılmaz.</p>}
    <p className="ws-muted">Bu işlem geri alınamaz.</p>
    <Notice>{error}</Notice>
    <div className="ws-actions"><Button disabled={busy} onClick={onClose}>Vazgeç</Button><Button className="is-danger-fill" icon="trash" disabled={busy} onClick={remove}>{busy ? "Siliniyor…" : "Formu sil"}</Button></div>
  </Drawer>;
}

/** Form sayfasının girişi: hazır şablonlar ve kayıtlı formlar. */
export default function FormLibrary({ onOpen, onCreate }) {
  const { data: forms, loading, error, reload } = useApi("/forms");
  const [filter, setFilter] = useState("all"), [search, setSearch] = useState("");
  const [deleting, setDeleting] = useState(null), [notice, setNotice] = useState("");
  const { copiedId, copy } = useCopyLink();
  const list = Array.isArray(forms) ? forms : [];
  const published = list.filter((form) => form.publishedVersion > 0);
  const query = search.trim().toLocaleLowerCase("tr-TR");
  const shown = list.filter((form) => (filter === "all" || (filter === "published") === (form.publishedVersion > 0)) && form.title.toLocaleLowerCase("tr-TR").includes(query));

  return <Workspace title="Form Oluştur" subtitle="Başvuru, kayıt ve anket formlarınızı hazırlayın; bağlantısını paylaşıp cevapları buradan izleyin.">
    <section className="fl-start" aria-labelledby="fl-start-title">
      <h2 id="fl-start-title">Yeni forma başlayın</h2>
      <div>{templates.map((template) => <button type="button" key={template.id} onClick={() => onCreate(buildTemplate(template))}>
        <Icon name={template.icon} size={22} /><strong>{template.name}</strong><small>{template.note}</small>
      </button>)}</div>
    </section>

    <Notice tone="success">{notice}</Notice>
    <Status loading={loading && !forms} error={error} onRetry={reload} />
    {forms && list.length === 0 && <section className="ws-panel"><Empty title="Henüz formunuz yok">Yukarıdan bir şablon seçin, sorular hazır gelsin. İstediğiniz gibi değiştirebilirsiniz.</Empty></section>}
    {list.length > 0 && <>
      <Figures items={[
        { label: "Yayındaki form", value: published.length },
        { label: "Taslak", value: list.length - published.length },
        { label: "Toplam cevap", value: list.reduce((sum, form) => sum + (form.submissionCount || 0), 0).toLocaleString("tr-TR") },
      ]} />
      <div className="fl-bar">
        <h2>Formlarım</h2>
        <label className="ws-search"><Icon name="search" size={17} /><input className="ws-input" type="search" aria-label="Form ara" placeholder="Form ara" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
        <Segments label="Form durumu" value={filter} onChange={setFilter} items={[{ id: "all", label: "Tümü" }, { id: "published", label: "Yayında" }, { id: "draft", label: "Taslak" }]} />
      </div>
      {shown.length === 0 && <Empty title="Eşleşen form yok" />}
      <ul className="fl-grid">{shown.map((form) => <li key={form.id}>
        <button type="button" className="fl-card" onClick={() => onOpen(form.clientFormId)} aria-label={`${form.title || "Adsız form"} formunu düzenle`}>
          <span className="fl-card__cover"><strong>{form.title || "Adsız form"}</strong></span>
          <span className="fl-card__body">
            {(form.questions || []).map((item, index) => <span key={index}><Icon name={FIELD_ICONS[item.type]} size={16} /><span>{item.label}</span></span>)}
            {form.questionCount > (form.questions || []).length && <small>ve {form.questionCount - form.questions.length} soru daha</small>}
            {!form.questionCount && <small>Henüz soru eklenmedi</small>}
          </span>
        </button>
        <footer>
          <div><Tag tone={form.publishedVersion ? "success" : undefined}>{form.publishedVersion ? "Yayında" : "Taslak"}</Tag><small>{new Date(form.updatedAt).toLocaleDateString("tr-TR", { day: "numeric", month: "long" })}</small></div>
          <div>
            {form.publishedVersion > 0 && <><Button quiet small onClick={() => onOpen(form.clientFormId, "answers")}>{form.submissionCount} cevap</Button>
            <button type="button" className="ws-icon-btn" title="Bağlantıyı kopyala" aria-label={`${form.title} bağlantısını kopyala`} onClick={() => copy(form.clientFormId)}><Icon name={copiedId === form.clientFormId ? "check" : "link"} /></button></>}
            <button type="button" className="ws-icon-btn is-danger" title="Formu sil" aria-label={`${form.title || "Adsız form"} formunu sil`} onClick={() => setDeleting(form)}><Icon name="trash" /></button>
          </div>
        </footer>
      </li>)}</ul>
      <span role="status" className="fb-sr">{copiedId ? "Bağlantı kopyalandı" : ""}</span>
    </>}
    {deleting && <DeleteDialog form={deleting} onClose={() => setDeleting(null)} onDeleted={(form) => { setDeleting(null); setNotice(`“${form.title || "Adsız form"}” silindi.`); reload(); }} />}
  </Workspace>;
}
