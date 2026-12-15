import { useEffect, useRef } from 'react';
import Sidebar from '../Sidebar';
import Navbar from '../Navbar';
import { Icon } from './Icon';
import './workspace.css';

export { Icon };

export function Workspace({ title, subtitle, actions, onBack, backLabel = 'Geri', children }) {
  return <div className="ws-layout"><Sidebar /><div className="ws-content"><Navbar />
    <main className="ws-main">
      <header className="ws-head">
        <div>{onBack && <button type="button" className="ws-back" onClick={onBack}><Icon name="back" size={16} />{backLabel}</button>}<h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>
        {actions && <div className="ws-actions">{actions}</div>}
      </header>
      {children}
    </main>
  </div></div>;
}

export function Button({ icon, primary, quiet, danger, small, className = '', children, ...props }) {
  const classes = ['ws-btn', primary && 'is-primary', quiet && 'is-quiet', danger && 'is-danger', small && 'is-small', className].filter(Boolean).join(' ');
  return <button type="button" className={classes} {...props}>{icon && <Icon name={icon} size={small ? 15 : 17} />}{children}</button>;
}

/** Tek yüzeyde, çizgilerle ayrılmış özet rakamlar. */
export function Figures({ items }) {
  return <dl className="ws-figures">{items.map(({ label, value, note, tone }) => <div key={label} className={tone ? `is-${tone}` : undefined}><dt>{label}</dt><dd>{value ?? '–'}</dd>{note && <small>{note}</small>}</div>)}</dl>;
}

export function Section({ title, note, action, flush, className = '', children }) {
  return <section className={`ws-panel${flush ? ' is-flush' : ''} ${className}`}>
    {title && <header><div><h2>{title}</h2>{note && <p>{note}</p>}</div>{action}</header>}
    {children}
  </section>;
}

export function Segments({ items, value, onChange, label }) {
  return <div className="ws-segments" role="group" aria-label={label}>{items.map(item => <button type="button" key={item.id} aria-pressed={item.id === value} onClick={() => onChange(item.id)}>{item.label}{item.count !== undefined && <span>{item.count}</span>}</button>)}</div>;
}

export function Meter({ value, max, tone }) {
  return <span className={`ws-meter${tone ? ` is-${tone}` : ''}`} aria-hidden="true"><i style={{ width: `${max ? Math.min(100, value / max * 100) : 0}%` }} /></span>;
}

export function Tag({ tone, children }) { return <span className={`ws-tag${tone ? ` is-${tone}` : ''}`}>{children}</span>; }

export function Notice({ tone = 'error', children }) {
  if (!children) return null;
  return <div className={`ws-notice is-${tone}`} role="alert"><Icon name={tone === 'success' ? 'check' : 'alert'} size={17} /><div>{children}</div></div>;
}

export function Empty({ title, children }) { return <div className="ws-empty"><strong>{title}</strong>{children && <p>{children}</p>}</div>; }

/** Sağdan açılan ayrıntı paneli; centered ile ortada duran onay kutusu. */
export function Drawer({ title, onClose, centered, children }) {
  const panel = useRef(null), close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const previous = document.activeElement;
    panel.current?.focus();
    const onKey = event => {
      if (event.key === 'Escape') close.current();
      if (event.key !== 'Tab') return;
      const items = [...panel.current.querySelectorAll('button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled)')];
      const first = items[0], last = items[items.length - 1];
      if (event.shiftKey && [first, panel.current].includes(document.activeElement)) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); previous?.focus?.(); };
  }, []);
  return <div className={`ws-drawer-back${centered ? ' is-centered' : ''}`} onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <aside className="ws-drawer" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={panel}>
      <button type="button" className="ws-icon-btn ws-drawer-close" onClick={onClose} aria-label="Ayrıntıyı kapat"><Icon name="close" /></button>
      {children}
    </aside>
  </div>;
}
