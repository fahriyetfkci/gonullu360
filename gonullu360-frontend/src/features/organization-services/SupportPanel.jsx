import React, { useCallback, useEffect, useState } from 'react';
import { apiError, createSupportTicket, date, getSupportTickets } from './organizationServicesApi';
import './organizationServices.css';

const STATUS = { OPEN: ['Açık', 'warn'], ANSWERED: ['Yanıtlandı', 'ok'], CLOSED: ['Kapandı', 'muted'] };

// Ayarlar › Gönüllü360 destek: yeni talep oluşturma ve kurumun talepleri (yanıtlarıyla).
export default function SupportPanel() {
  const [tickets, setTickets] = useState(null);
  const [form, setForm] = useState({ subject: '', body: '' });
  const [openId, setOpenId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    getSupportTickets().then(setTickets).catch(err => setError(apiError(err, 'Destek talepleri alınamadı.')));
  }, []);
  useEffect(load, [load]);

  const submit = async event => {
    event.preventDefault();
    setError(''); setNotice('');
    if (form.subject.trim().length < 3 || form.body.trim().length < 3) { setError('Konu ve mesaj en az 3 karakter olmalıdır.'); return; }
    setBusy(true);
    try {
      const ticket = await createSupportTicket({ subject: form.subject.trim(), body: form.body.trim() });
      setForm({ subject: '', body: '' });
      setNotice('Talebiniz Gönüllü360 ekibine iletildi.');
      setOpenId(ticket.id);
      load();
    } catch (err) { setError(apiError(err)); } finally { setBusy(false); }
  };

  return (
    <section className="os-card" aria-labelledby="os-support-title">
      <header className="os-head">
        <h2 id="os-support-title">Gönüllü360 destek</h2>
        <p>Sorun, öneri veya paket talepleriniz için ekibimize yazın</p>
      </header>
      <div className="os-body">
        {error && <div className="os-alert os-alert--error">{error}</div>}
        {notice && <div className="os-alert os-alert--ok">{notice}</div>}
        <form className="os-form" onSubmit={submit}>
          <label>Konu<input value={form.subject} maxLength={200} onChange={event => setForm({ ...form, subject: event.target.value })} placeholder="Örn. SMS gönderimi hakkında" /></label>
          <label>Mesaj<textarea rows={4} value={form.body} maxLength={5000} onChange={event => setForm({ ...form, body: event.target.value })} placeholder="Talebinizi ayrıntılı yazın" /></label>
          <button type="submit" disabled={busy}>{busy ? 'Gönderiliyor…' : 'Talep oluştur'}</button>
        </form>

        <h3>Taleplerim</h3>
        {!tickets && !error && <div className="os-empty">Yükleniyor…</div>}
        {tickets && !tickets.length && <div className="os-empty">Henüz destek talebiniz yok.</div>}
        {tickets && tickets.length > 0 && (
          <ul className="os-tickets">
            {tickets.map(ticket => {
              const [label, tone] = STATUS[ticket.status] || [ticket.status, 'muted'];
              const open = openId === ticket.id;
              return (
                <li key={ticket.id}>
                  <button type="button" className="os-ticket-head" aria-expanded={open} onClick={() => setOpenId(open ? '' : ticket.id)}>
                    <span><strong>{ticket.subject}</strong><small>{date(ticket.createdAt)} · {ticket.createdByName}{ticket.replies.length ? ` · ${ticket.replies.length} yanıt` : ''}</small></span>
                    <em className={`os-badge os-badge--${tone}`}>{label}</em>
                  </button>
                  {open && (
                    <div className="os-thread">
                      <p>{ticket.body}</p>
                      {ticket.replies.map(reply => (
                        <div key={reply.id} className="os-reply"><b>{reply.authorName}</b><small>{date(reply.createdAt)}</small><p>{reply.body}</p></div>
                      ))}
                      {!ticket.replies.length && <small className="os-muted">Henüz yanıt yok.</small>}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
