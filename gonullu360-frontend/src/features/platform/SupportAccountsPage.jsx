import React, { useEffect, useState } from 'react';
import { PlatformIcon } from './PlatformSidebar';
import { errorMessage, getSupportAccounts } from './platformApi';
import { enterSupportMode } from './supportMode';
import { PageHeader, relativeTime } from './platformUi';

// Bu seviyeler boş olsa da gösterilir; diğerleri yalnızca kişi varsa görünür.
const ALWAYS_SHOWN = ['president', 'coordinator', 'regional', 'provincial', 'officer'];

const blockedReason = (account, suspended) => {
  if (suspended) return 'STK askıda';
  if (!account.isActive) return 'Pasif hesap';
  if (!account.canEnter) return 'Yakında';
  return '';
};

// Destek modu: STK'daki hesaplar seviyelerine göre listelenir; seçilen hesaba demo olarak girilir.
export default function SupportAccountsPage({ organizationId }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [enteringId, setEnteringId] = useState('');

  useEffect(() => {
    let active = true;
    setData(null); setError('');
    getSupportAccounts(organizationId)
      .then(result => { if (active) setData(result); })
      .catch(err => { if (active) setError(errorMessage(err, 'Hesaplar alınamadı.')); });
    return () => { active = false; };
  }, [organizationId]);

  const enter = async account => {
    setError(''); setEnteringId(account.id);
    try { await enterSupportMode(organizationId, account.id); }
    catch (err) { setError(errorMessage(err, 'Hesaba girilemedi.')); setEnteringId(''); }
  };

  const suspended = data && !data.organization.isActive;
  const levels = data?.levels.filter(level => level.accounts.length || ALWAYS_SHOWN.includes(level.key)) || [];

  return (
    <div className="pf-stack">
      <PageHeader
        title={data?.organization.name || 'Destek modu'} subtitle="Destek modu: STK’daki hesaplar"
        actions={<a className="g360-btn" href="#orgs">‹ STK Yönetimi</a>}
      />
      {error && <div className="g360-alert g360-alert--error">{error}</div>}
      {suspended
        ? <div className="g360-alert g360-alert--error">Bu STK askıda. Hesaplara girmek için önce askıdan çıkarın.</div>
        : <div className="g360-alert pf-demo-note">Şimdilik yalnızca Genel Başkan hesabına girilebilir ve hesap demo olarak açılır. İçeride parola dışında her şeyi değiştirebilirsiniz; gerçek hesap ve STK verisi etkilenmez, çıkınca değişiklikler silinir.</div>}
      {!data && !error && <div className="g360-empty">Hesaplar yükleniyor…</div>}
      {levels.map(level => (
        <section key={level.key} className="g360-card">
          <div className="g360-card-head"><div><h2>{level.label}</h2><p className="g360-card-sub">{level.accounts.length} kişi</p></div></div>
          {level.accounts.map(account => {
            const reason = blockedReason(account, suspended);
            return (
              <div key={account.id} className="g360-list-row pf-account-row">
                <span className="pf-org-avatar"><PlatformIcon name="users" size={16} /></span>
                <span className="g360-list-body">
                  <strong>{account.name}</strong>
                  <small>{[account.jobTitle, account.email, account.lastLoginAt && `Son giriş: ${relativeTime(account.lastLoginAt)}`].filter(Boolean).join(' · ')}</small>
                </span>
                {reason
                  ? <span className="g360-badge g360-badge--muted">{reason}</span>
                  : (
                    <button type="button" className="g360-btn g360-btn--sm" disabled={Boolean(enteringId)} aria-label={`${account.name} hesabına gir`} onClick={() => enter(account)}>
                      {enteringId === account.id ? 'Hazırlanıyor…' : 'Hesaba gir'}
                    </button>
                  )}
              </div>
            );
          })}
          {!level.accounts.length && <p className="pf-hint pf-level-empty">Bu seviyede kayıtlı kişi yok.</p>}
        </section>
      ))}
    </div>
  );
}
