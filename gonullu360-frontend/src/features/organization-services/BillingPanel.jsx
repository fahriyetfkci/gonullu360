import React, { useCallback, useEffect, useState } from 'react';
import { apiError, date, getBilling, money, requestPlanChange } from './organizationServicesApi';
import './organizationServices.css';

const STATUS = { ACTIVE: ['Aktif', 'ok'], TRIAL: ['Deneme süresi', 'warn'] };
const USAGE = [['volunteers', 'Gönüllü'], ['users', 'Panel kullanıcısı'], ['sms', 'SMS (bu yıl)']];

// Ayarlar › Abonelik ve ödeme: mevcut paket, kullanım, paket değişikliği talebi ve faturalar.
export default function BillingPanel() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyPlan, setBusyPlan] = useState('');

  const load = useCallback(() => {
    getBilling().then(setData).catch(err => setError(apiError(err, 'Abonelik bilgileri alınamadı.')));
  }, []);
  useEffect(load, [load]);

  const request = async plan => {
    setBusyPlan(plan.id); setError(''); setNotice('');
    try {
      await requestPlanChange(plan.id);
      setNotice(`“${plan.name}” talebiniz Gönüllü360 ekibine iletildi. Size kısa sürede dönüş yapılacak.`);
      load();
    } catch (err) { setError(apiError(err)); } finally { setBusyPlan(''); }
  };

  const sub = data?.subscription;
  const currentPrice = sub?.price ?? 0;
  const [statusLabel, statusTone] = STATUS[sub?.status] || ['—', 'muted'];

  return (
    <section className="os-card" aria-labelledby="os-billing-title">
      <header className="os-head">
        <h2 id="os-billing-title">Abonelik ve ödeme</h2>
        <p>Paketiniz, kullanım durumunuz ve faturalarınız</p>
      </header>
      {error && <div className="os-alert os-alert--error">{error}</div>}
      {notice && <div className="os-alert os-alert--ok">{notice}</div>}
      {!data && !error && <div className="os-empty">Yükleniyor…</div>}
      {data && (
        <div className="os-body">
          <div className="os-hero">
            <div>
              <small>Mevcut paket</small>
              <strong>{sub?.planName || 'Paket tanımlı değil'}</strong>
              {sub && <span>{money(sub.price)} / {sub.period.toLocaleLowerCase('tr-TR')} · Bitiş: {date(sub.endsAt)}</span>}
            </div>
            {sub && <em className={`os-badge os-badge--${statusTone}`}>{statusLabel}</em>}
          </div>

          <div className="os-usage">
            {USAGE.map(([key, label]) => {
              const { used, limit } = data.usage[key];
              const ratio = limit > 0 ? Math.min(used / limit, 1) : 0;
              return (
                <div key={key}>
                  <div className="os-usage-row"><span>{label}</span><b>{used.toLocaleString('tr-TR')} / {limit ? limit.toLocaleString('tr-TR') : '—'}</b></div>
                  <div className="os-bar"><i className={ratio >= .9 ? 'danger' : ratio >= .75 ? 'warn' : ''} style={{ width: `${ratio * 100}%` }} /></div>
                </div>
              );
            })}
          </div>

          <h3>Paketler</h3>
          <div className="os-plans">
            {data.plans.map(plan => {
              const current = plan.id === sub?.planId;
              const label = current ? 'Mevcut paket' : plan.requested ? 'Talep edildi' : plan.price > currentPrice ? 'Yükseltme talep et' : 'Geçiş talep et';
              return (
                <article key={plan.id} className={`os-plan ${current ? 'current' : ''}`}>
                  <strong>{plan.name}</strong>
                  <span className="os-price">{money(plan.price)} <small>/ {plan.period.toLocaleLowerCase('tr-TR')}</small></span>
                  <ul>
                    <li>{plan.volunteerLimit.toLocaleString('tr-TR')} gönüllü</li>
                    <li>{plan.userLimit} panel kullanıcısı</li>
                    <li>{plan.smsQuota.toLocaleString('tr-TR')} SMS / yıl</li>
                    {plan.features.map(feature => <li key={feature}>{feature}</li>)}
                  </ul>
                  <button type="button" disabled={current || plan.requested || Boolean(busyPlan)} onClick={() => request(plan)}>
                    {busyPlan === plan.id ? 'Gönderiliyor…' : label}
                  </button>
                </article>
              );
            })}
          </div>

          <h3>Faturalar</h3>
          {data.invoices.length ? (
            <table className="os-table">
              <thead><tr><th>Fatura no</th><th>Tarih</th><th>Tutar</th><th>Durum</th></tr></thead>
              <tbody>
                {data.invoices.map(invoice => (
                  <tr key={invoice.id}><td>{invoice.number}</td><td>{date(invoice.issuedAt)}</td><td>{money(invoice.amount)}</td><td><em className="os-badge os-badge--ok">{invoice.status}</em></td></tr>
                ))}
              </tbody>
            </table>
          ) : <div className="os-empty">Henüz fatura yok.</div>}
        </div>
      )}
    </section>
  );
}
