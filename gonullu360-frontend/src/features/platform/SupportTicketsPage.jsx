import React, { useCallback, useEffect, useState } from 'react';
import { G360Dialog } from '../../components/G360PageShell';
import { errorMessage, getTickets, replyToTicket, setTicketStatus } from './platformApi';
import { PlatformIcon } from './PlatformSidebar';
import { PageHeader, StatusBadge, TICKET_STATUS, formatDate, relativeTime } from './platformUi';

const TABS = [
  { value: 'OPEN', label: 'Açık' },
  { value: 'ANSWERED', label: 'Yanıtlandı' },
  { value: 'CLOSED', label: 'Kapandı' },
  { value: '', label: 'Tümü', countKey: 'ALL' },
];

const ROW_ICON_TONES = { OPEN: 'g360-list-icon--warning', CLOSED: 'g360-list-icon--success' };

export default function SupportTicketsPage({ onChanged }) {
  const [tab, setTab] = useState('OPEN');
  const [data, setData] = useState({ tickets: [], counts: {} });
  const [status, setStatus] = useState('loading');
  const [selected, setSelected] = useState(null);

  const load = useCallback(() => {
    getTickets(tab)
      .then(result => { setData(result); setStatus('ready'); })
      .catch(() => setStatus('error'));
  }, [tab]);
  useEffect(load, [load]);

  const updated = ticket => { setSelected(ticket); load(); onChanged?.(); };

  return (
    <div className="pf-stack">
      <PageHeader title="Destek Talepleri" subtitle="STK’ların Gönüllü360 ekibine ilettiği talepler" />
      <div className="g360-tabs">
        {TABS.map(item => (
          <button key={item.label} type="button" className={`g360-tab ${tab === item.value ? 'active' : ''}`} onClick={() => setTab(item.value)}>
            {item.label}<span className="g360-count">{data.counts[item.countKey || item.value] ?? 0}</span>
          </button>
        ))}
      </div>

      <section className="g360-card">
        {status === 'loading' && <div className="g360-empty">Talepler yükleniyor…</div>}
        {status === 'error' && <div className="g360-alert g360-alert--error">Destek talepleri alınamadı.</div>}
        {status === 'ready' && (
          <>
            {data.tickets.map(ticket => (
              <button key={ticket.id} type="button" className="g360-list-row pf-ticket-row" onClick={() => setSelected(ticket)}>
                <span className={`g360-list-icon ${ROW_ICON_TONES[ticket.status] || ''}`}><PlatformIcon name="support" /></span>
                <span className="g360-list-body">
                  <strong>{ticket.subject}</strong>
                  <small>{ticket.organizationName} · {ticket.createdByName} · {relativeTime(ticket.createdAt)}</small>
                  <small>{ticket.body}</small>
                </span>
                <StatusBadge map={TICKET_STATUS} value={ticket.status} />
              </button>
            ))}
            {!data.tickets.length && <div className="g360-empty">Bu durumda talep yok.</div>}
          </>
        )}
      </section>

      {selected && <TicketDialog ticket={selected} onClose={() => setSelected(null)} onUpdated={updated} />}
    </div>
  );
}

function TicketDialog({ ticket, onClose, onUpdated }) {
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const run = async action => {
    setBusy(true); setError('');
    try { onUpdated(await action()); } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };

  return (
    <G360Dialog title={ticket.subject} subtitle={`${ticket.organizationName} · ${ticket.createdByName} · ${formatDate(ticket.createdAt)}`} wide onClose={onClose} footer={(
      <>
        {error && <span className="g360-feedback pf-error-text">{error}</span>}
        {ticket.status === 'CLOSED'
          ? <button type="button" className="g360-btn" disabled={busy} onClick={() => run(() => setTicketStatus(ticket.id, 'OPEN'))}>Yeniden aç</button>
          : <button type="button" className="g360-btn" disabled={busy} onClick={() => run(() => setTicketStatus(ticket.id, 'CLOSED'))}>Kapat</button>}
        <button type="button" className="g360-btn g360-btn--primary" disabled={busy || !reply.trim()} onClick={() => run(async () => { const result = await replyToTicket(ticket.id, reply); setReply(''); return result; })}>
          {busy ? 'Gönderiliyor…' : 'Yanıtla'}
        </button>
      </>
    )}>
      <div className="pf-stack-sm">
        <div><StatusBadge map={TICKET_STATUS} value={ticket.status} /></div>
        <p className="pf-dialog-text pf-pre">{ticket.body}</p>
        {ticket.replies.map(item => (
          <div key={item.id} className="pf-reply">
            <b>{item.authorName}</b> <small>{relativeTime(item.createdAt)}</small>
            <p className="pf-pre">{item.body}</p>
          </div>
        ))}
        <textarea className="g360-textarea" rows={3} placeholder="Yanıtınız" value={reply} onChange={event => setReply(event.target.value)} />
      </div>
    </G360Dialog>
  );
}
