import { useEffect, useState } from 'react';
import { Button, Empty, Icon, Notice, Section } from '../../components/workspace';
import { apiClient } from '../../services/client';

export default function Submissions({ formId, schema, onCount }) {
  const [data, setData] = useState(null), [error, setError] = useState(''), [page, setPage] = useState(1);
  const labels = Object.fromEntries(schema.sections.flatMap(section => section.fields).map(field => [field.id, field.label]));
  useEffect(() => {
    let active = true;
    apiClient.get(`/forms/${formId}/submissions`, { params: { page } }).then(response => { if (active) { setData(response.data.data); onCount?.(response.data.data.total); } }).catch(() => { if (active) setError('Cevaplar yüklenemedi.'); });
    return () => { active = false; };
  }, [formId, page, onCount]);
  async function download(submission, file) {
    try {
      const response = await apiClient.get(`/forms/${formId}/submissions/${submission.id}/files/${file.id}`, { responseType: 'blob' });
      const url = URL.createObjectURL(response.data);
      const link = document.createElement('a'); link.href = url; link.download = file.originalName; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch { setError('Dosya indirilemedi.'); }
  }
  const pages = Math.max(1, data?.totalPages || 1);
  return <Section flush title="Form Cevapları">
    {error && <div style={{ padding: '16px 24px' }}><Notice>{error}</Notice></div>}
    {!data && !error && <p className="ws-muted" style={{ padding: 24 }} role="status">Yükleniyor…</p>}
    {data?.items.length === 0 && <Empty title="Henüz cevap yok">Bağlantıyı paylaştığınızda gelen cevaplar burada listelenir.</Empty>}
    {data?.items.map(item => <article key={item.id} className="fb-answer">
      <header><time>{new Date(item.submittedAt).toLocaleString('tr-TR', { dateStyle: 'long', timeStyle: 'short' })}</time><span>Sürüm {item.formVersion}</span></header>
      <dl>{Object.entries(item.answers).map(([key, value]) => <div key={key}><dt>{labels[key] || key}</dt><dd>{value}</dd></div>)}</dl>
      {item.files.length > 0 && <div className="ws-actions">{item.files.map(file => <Button small icon="download" key={file.id} onClick={() => download(item, file)}>{file.originalName}</Button>)}</div>}
    </article>)}
    {pages > 1 && <footer className="ws-pager"><span>Sayfa {page} / {pages}</span>
      <button type="button" className="ws-icon-btn" aria-label="Önceki sayfa" disabled={page <= 1} onClick={() => setPage(page - 1)}><Icon name="left" /></button>
      <button type="button" className="ws-icon-btn" aria-label="Sonraki sayfa" disabled={page >= pages} onClick={() => setPage(page + 1)}><Icon name="right" /></button>
    </footer>}
  </Section>;
}
