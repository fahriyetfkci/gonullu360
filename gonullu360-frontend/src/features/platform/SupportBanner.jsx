import React from 'react';
import { exitSupportMode } from './supportMode';
import './supportBanner.css';

// Destek modunda STK panelinin altında sabit duran uyarı şeridi.
export default function SupportBanner({ session }) {
  return (
    <div className="pf-support-banner" role="status">
      <span className="pf-support-dot" aria-hidden="true" />
      <span>
        <b>Demo:</b> {session.accountName} hesabındasınız ({session.organizationName}). Değişiklikler gerçek hesabı etkilemez, çıkınca silinir.
      </span>
      <button type="button" onClick={() => exitSupportMode()}>
        Süper admine dön
      </button>
    </div>
  );
}
