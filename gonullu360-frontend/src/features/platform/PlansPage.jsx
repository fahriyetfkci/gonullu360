import React, { useCallback, useEffect, useState } from 'react';
import { G360Dialog } from '../../components/G360PageShell';
import { createPlan, deletePlan, errorMessage, getPlans, getSubscriptions, updatePlan } from './platformApi';
import { ActionMenu, ConfirmDialog, Field, ORG_STATUS, PageHeader, StatusBadge, formatDate, formatMoney, formatNumber } from './platformUi';

const EMPTY_PLAN = { name: '', price: 0, period: 'Yıllık', volunteerLimit: 0, userLimit: 0, smsQuota: 0, features: [] };

export default function PlansPage() {
  const [plans, setPlans] = useState([]);
  const [subscriptions, setSubscriptions] = useState([]);
  const [status, setStatus] = useState('loading');
  const [editing, setEditing] = useState(null);
  const [removing, setRemoving] = useState(null);
  const [notice, setNotice] = useState('');

  const load = useCallback(() => {
    Promise.all([getPlans(), getSubscriptions()])
      .then(([planList, subs]) => { setPlans(planList); setSubscriptions(subs); setStatus('ready'); })
      .catch(() => setStatus('error'));
  }, []);
  useEffect(load, [load]);

  const done = message => { setEditing(null); setRemoving(null); setNotice(message); load(); };

  return (
    <div className="pf-stack">
      <PageHeader
        title="Paketler ve Abonelikler" subtitle="Paketler STK’ların erişebileceği özellikleri ve limitleri belirler"
        actions={<button type="button" className="g360-btn g360-btn--primary" onClick={() => setEditing({ ...EMPTY_PLAN, sortOrder: plans.length + 1 })}>+ Yeni paket</button>}
      />
      {notice && <div className="g360-alert g360-alert--success">{notice}</div>}
      {status === 'loading' && <div className="g360-empty">Paketler yükleniyor…</div>}
      {status === 'error' && <div className="g360-alert g360-alert--error">Paketler alınamadı.</div>}

      {status === 'ready' && (
        <div className="pf-plans">
          {plans.map(plan => (
            <section key={plan.id} className="g360-card pf-plan">
              <div className="pf-row-between">
                <h2>{plan.name}</h2>
                <ActionMenu items={[
                  { label: 'Düzenle', onClick: () => setEditing(plan) },
                  { label: 'Sil', danger: true, onClick: () => setRemoving(plan) },
                ]} />
              </div>
              <div className="pf-price"><b>{formatMoney(plan.price)}</b><span>/ {plan.period.toLocaleLowerCase('tr-TR')}</span></div>
              <dl className="pf-dl">
                <dt>Gönüllü</dt><dd>{plan.volunteerLimit ? formatNumber(plan.volunteerLimit) : 'Sınırsız'}</dd>
                <dt>Kullanıcı</dt><dd>{plan.userLimit ? formatNumber(plan.userLimit) : 'Sınırsız'}</dd>
                <dt>SMS / yıl</dt><dd>{formatNumber(plan.smsQuota)}</dd>
                <dt>Kullanan STK</dt><dd>{plan.organizationCount}</dd>
              </dl>
              <ul className="pf-features">{plan.features.map(feature => <li key={feature}>✓ {feature}</li>)}</ul>
            </section>
          ))}
          {!plans.length && <div className="g360-empty">Henüz paket yok. “Yeni paket” ile başlayın.</div>}
        </div>
      )}

      <section className="g360-card">
        <div className="g360-card-head"><div><h2>Abonelikler</h2><p className="g360-card-sub">{subscriptions.length} abonelik</p></div></div>
        <div className="g360-table-wrap">
          <table className="g360-table">
            <thead><tr><th>STK</th><th>Paket</th><th>Dönem</th><th>Başlangıç</th><th>Bitiş</th><th className="pf-num">Tutar</th><th>Durum</th></tr></thead>
            <tbody>
              {subscriptions.map(sub => (
                <tr key={sub.organizationId}>
                  <td>{sub.organizationName}</td>
                  <td>{sub.planName || '—'}</td>
                  <td>{sub.period || '—'}</td>
                  <td>{formatDate(sub.startsAt)}</td>
                  <td>{formatDate(sub.endsAt)}</td>
                  <td className="pf-num">{formatMoney(sub.price)}</td>
                  <td><StatusBadge map={ORG_STATUS} value={sub.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          {status === 'ready' && !subscriptions.length && <div className="g360-empty">Abonelik yok.</div>}
        </div>
      </section>

      {editing && <PlanDialog plan={editing} onClose={() => setEditing(null)} onDone={() => done('Paket kaydedildi.')} />}
      {removing && <DeletePlanDialog plan={removing} onClose={() => setRemoving(null)} onDone={() => done('Paket silindi.')} />}
    </div>
  );
}

function PlanDialog({ plan, onClose, onDone }) {
  const [form, setForm] = useState({ ...plan, featuresText: (plan.features || []).join('\n') });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = key => event => setForm({ ...form, [key]: event.target.value });

  const submit = async () => {
    setError('');
    if (!form.name.trim()) { setError('Paket adı girin.'); return; }
    const payload = {
      name: form.name.trim(), price: Number(form.price) || 0, period: form.period,
      volunteerLimit: Number(form.volunteerLimit) || 0, userLimit: Number(form.userLimit) || 0, smsQuota: Number(form.smsQuota) || 0,
      features: form.featuresText.split('\n').map(item => item.trim()).filter(Boolean),
      ...(form.sortOrder !== undefined ? { sortOrder: Number(form.sortOrder) || 0 } : {}),
    };
    setBusy(true);
    try { if (plan.id) await updatePlan(plan.id, payload); else await createPlan(payload); onDone(); } catch (err) { setError(errorMessage(err)); setBusy(false); }
  };

  return (
    <G360Dialog title={plan.id ? 'Paketi düzenle' : 'Yeni paket'} onClose={onClose} footer={(
      <>
        {error && <span className="g360-feedback pf-error-text">{error}</span>}
        <button type="button" className="g360-btn" onClick={onClose}>Vazgeç</button>
        <button type="button" className="g360-btn g360-btn--primary" disabled={busy} onClick={submit}>{busy ? 'Kaydediliyor…' : 'Kaydet'}</button>
      </>
    )}>
      <div className="pf-form-grid">
        <Field label="Paket adı" wide><input className="g360-input" value={form.name} onChange={set('name')} /></Field>
        <Field label="Ücret ($)"><input className="g360-input" type="number" min="0" value={form.price} onChange={set('price')} /></Field>
        <Field label="Dönem"><select className="g360-input" value={form.period} onChange={set('period')}><option>Yıllık</option><option>Aylık</option></select></Field>
        <Field label="Gönüllü limiti" hint="0 = sınırsız"><input className="g360-input" type="number" min="0" value={form.volunteerLimit} onChange={set('volunteerLimit')} /></Field>
        <Field label="Kullanıcı limiti" hint="0 = sınırsız"><input className="g360-input" type="number" min="0" value={form.userLimit} onChange={set('userLimit')} /></Field>
        <Field label="Yıllık SMS kotası"><input className="g360-input" type="number" min="0" value={form.smsQuota} onChange={set('smsQuota')} /></Field>
        <Field label="Özellikler" hint="Her satıra bir özellik" wide><textarea className="g360-textarea" rows={5} value={form.featuresText} onChange={set('featuresText')} /></Field>
      </div>
    </G360Dialog>
  );
}

function DeletePlanDialog({ plan, onClose, onDone }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const confirm = async () => {
    setBusy(true); setError('');
    try { await deletePlan(plan.id); onDone(); } catch (err) { setError(errorMessage(err)); setBusy(false); }
  };
  return (
    <ConfirmDialog
      title={`${plan.name} silinsin mi?`}
      message={plan.organizationCount ? `Bu paketi ${plan.organizationCount} STK kullanıyor; önce onları başka pakete taşıyın.` : 'Bu paketi kullanan STK yok.'}
      confirmLabel="Sil" danger busy={busy} error={error} onConfirm={confirm} onClose={onClose}
    />
  );
}
