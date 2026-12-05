import React from "react";
import Sidebar from "./Sidebar";
import Navbar from "./Navbar";
import "../pages/G360Common.css";

// Revizyonla eklenen sayfalar için ortak sayfa iskeleti (menü + üst bar + içerik).
export default function G360PageShell({ title, subtitle, actions, children }) {
  return (
    <div className="g360-shell">
      <Sidebar />
      <div className="g360-content">
        <Navbar />
        <main className="g360-main">
          {(title || actions) && (
            <div className="g360-page-header">
              <div>
                {title && <h1>{title}</h1>}
                {subtitle && <p>{subtitle}</p>}
              </div>
              {actions && <div className="g360-header-actions">{actions}</div>}
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}

export function G360Dialog({ eyebrow, title, subtitle, wide = false, onClose, footer, children }) {
  React.useEffect(() => {
    const closeOnEscape = (event) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

  return (
    <div className="g360-overlay" role="presentation" onMouseDown={onClose}>
      <section
        className={`g360-dialog ${wide ? "g360-dialog--wide" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header>
          <div>
            {eyebrow && <small>{eyebrow}</small>}
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button type="button" className="g360-btn g360-btn--icon" onClick={onClose} aria-label="Kapat">×</button>
        </header>
        <div className="g360-dialog-body">{children}</div>
        {footer && <footer>{footer}</footer>}
      </section>
    </div>
  );
}
