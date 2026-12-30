import React, { useEffect, useRef, useState } from 'react';
import { G360Dialog } from '../../components/G360PageShell';

// Süper admin sayfalarında ortak kullanılan küçük yardımcılar.

export const ORG_STATUS = {
  ACTIVE: { label: 'Aktif', badge: 'success' },
  TRIAL: { label: 'Deneme', badge: 'info' },
  SUSPENDED: { label: 'Askıda', badge: 'danger' },
};

export const TICKET_STATUS = {
  OPEN: { label: 'Açık', badge: 'warning' },
  ANSWERED: { label: 'Yanıtlandı', badge: 'info' },
  CLOSED: { label: 'Kapandı', badge: 'muted' },
};

export const ROLE_LABELS = { ADMIN: 'Yönetici', VOLUNTEER: 'Gönüllü' };
export const ORG_TYPES = ['Dernek', 'Vakıf', 'Kooperatif', 'Platform / İnisiyatif', 'Kamu Kurumu', 'Şirket (KSS)'];
export const CITIES = [
  'Adana', 'Adıyaman', 'Afyonkarahisar', 'Ağrı', 'Aksaray', 'Amasya', 'Ankara', 'Antalya', 'Ardahan',
  'Artvin', 'Aydın', 'Balıkesir', 'Bartın', 'Batman', 'Bayburt', 'Bilecik', 'Bingöl', 'Bitlis',
  'Bolu', 'Burdur', 'Bursa', 'Çanakkale', 'Çankırı', 'Çorum', 'Denizli', 'Diyarbakır', 'Düzce',
  'Edirne', 'Elazığ', 'Erzincan', 'Erzurum', 'Eskişehir', 'Gaziantep', 'Giresun', 'Gümüşhane', 'Hakkari',
  'Hatay', 'Iğdır', 'Isparta', 'İstanbul', 'İzmir', 'Kahramanmaraş', 'Karabük', 'Karaman', 'Kars',
  'Kastamonu', 'Kayseri', 'Kilis', 'Kırıkkale', 'Kırklareli', 'Kırşehir', 'Kocaeli', 'Konya', 'Kütahya',
  'Malatya', 'Manisa', 'Mardin', 'Mersin', 'Muğla', 'Muş', 'Nevşehir', 'Niğde', 'Ordu',
  'Osmaniye', 'Rize', 'Sakarya', 'Samsun', 'Siirt', 'Sinop', 'Sivas', 'Şanlıurfa', 'Şırnak',
  'Tekirdağ', 'Tokat', 'Trabzon', 'Tunceli', 'Uşak', 'Van', 'Yalova', 'Yozgat', 'Zonguldak',
];

// STK sayfalarındaki (G360PageShell) sayfa başlığı ile aynı görünüm.
export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="g360-page-header">
      <div><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>
      {actions && <div className="g360-header-actions">{actions}</div>}
    </div>
  );
}

const DAY = 24 * 60 * 60 * 1000;

export const formatDate = value => (value ? new Date(value).toLocaleDateString('tr-TR') : '—');
export const formatNumber = value => new Intl.NumberFormat('tr-TR').format(Number(value) || 0);
export const formatMoney = value => `${formatNumber(value)}$`;
export const toInputDate = value => (value ? new Date(value).toISOString().slice(0, 10) : '');
export const daysUntil = value => Math.round((new Date(value).getTime() - Date.now()) / DAY);

export function relativeTime(value) {
  if (!value) return '';
  const diff = new Date(value).getTime() - Date.now();
  const days = Math.round(diff / DAY);
  if (days === 0) {
    const hours = Math.round(diff / (60 * 60 * 1000));
    if (hours === 0) return 'az önce';
    return hours < 0 ? `${-hours} saat önce` : `${hours} saat sonra`;
  }
  return days < 0 ? `${-days} gün önce` : `${days} gün sonra`;
}

export function StatusBadge({ map, value }) {
  const item = map[value] || { label: value, badge: 'muted' };
  return <span className={`g360-badge g360-badge--${item.badge}`}>{item.label}</span>;
}

// Satır sonundaki "⋯" işlem menüsü. Tablo kenarında kesilmemesi için ekrana göre konumlanır; altta yer yoksa yukarı açılır.
const MENU_ROW_HEIGHT = 36;
export function ActionMenu({ items }) {
  const [position, setPosition] = useState(null);
  const open = Boolean(position);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = () => setPosition(null);
    const closeOutside = event => { if (!ref.current?.contains(event.target)) close(); };
    document.addEventListener('mousedown', closeOutside);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('mousedown', closeOutside);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [open]);
  const visible = items.filter(Boolean);
  if (!visible.length) return null;
  const toggle = event => {
    if (open) { setPosition(null); return; }
    const rect = event.currentTarget.getBoundingClientRect();
    const opensUp = rect.bottom + visible.length * MENU_ROW_HEIGHT + 20 > window.innerHeight;
    setPosition({
      right: document.documentElement.clientWidth - rect.right,
      ...(opensUp ? { bottom: window.innerHeight - rect.top + 4 } : { top: rect.bottom + 4 }),
    });
  };
  return (
    <div className="pf-menu" ref={ref}>
      <button type="button" className="g360-btn g360-btn--icon" aria-label="İşlemler" aria-expanded={open} onClick={toggle}>⋯</button>
      {open && (
        <div className="pf-menu-list" role="menu" style={position}>
          {visible.map(item => (
            <button key={item.label} type="button" role="menuitem" className={item.danger ? 'is-danger' : ''} onClick={() => { setPosition(null); item.onClick(); }}>
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function ConfirmDialog({ title, message, confirmLabel = 'Onayla', danger = false, busy = false, error = '', onConfirm, onClose }) {
  return (
    <G360Dialog
      title={title}
      onClose={onClose}
      footer={(
        <>
          {error && <span className="g360-feedback pf-error-text">{error}</span>}
          <button type="button" className="g360-btn" onClick={onClose}>Vazgeç</button>
          <button type="button" className={`g360-btn ${danger ? 'g360-btn--danger' : 'g360-btn--primary'}`} disabled={busy} onClick={onConfirm}>{busy ? 'Bekleyin…' : confirmLabel}</button>
        </>
      )}
    >
      <p className="pf-dialog-text">{message}</p>
    </G360Dialog>
  );
}

// Oluşturulan / sıfırlanan geçici parolayı tek seferlik gösterir.
export function TemporaryPassword({ password, note }) {
  const [copied, setCopied] = useState(false);
  if (!password) return null;
  return (
    <div className="g360-alert g360-alert--success pf-temp-password">
      <div>{note || 'Geçici parola oluşturuldu. Kullanıcıya güvenli bir kanaldan iletin; bu parola bir daha gösterilmez.'}</div>
      <div className="pf-temp-password-row">
        <code>{password}</code>
        <button type="button" className="g360-btn g360-btn--sm" onClick={() => navigator.clipboard?.writeText(password).then(() => setCopied(true))}>
          {copied ? 'Kopyalandı' : 'Kopyala'}
        </button>
      </div>
    </div>
  );
}

export function Field({ label, children, wide = false, hint }) {
  return (
    <label className={`g360-field ${wide ? 'pf-span-2' : ''}`}>
      {label}
      {children}
      {hint && <small className="pf-hint">{hint}</small>}
    </label>
  );
}
