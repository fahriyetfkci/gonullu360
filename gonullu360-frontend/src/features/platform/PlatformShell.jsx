import React, { useEffect, useState } from 'react';
import PlatformSidebar from './PlatformSidebar';
import PlatformTopbar, { usePlatformTheme } from './PlatformTopbar';
import '../../pages/G360Common.css';
import './platform.css';
import './platformTopbar.css';

// Süper admin sayfalarının iskeleti: STK panelindeki G360PageShell ile aynı yapı (menü + üst çubuk + içerik).
// Ayarlar sayfaları, STK panelindeki gibi settings-main alanını kullanır.
export default function PlatformShell({ currentPage, badges, children }) {
  const [theme, toggleTheme] = usePlatformTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => { setMenuOpen(false); }, [currentPage]);
  const isSettings = currentPage === 'settings';

  return (
    <div className={`g360-shell pf-shell ${isSettings ? 'pf-shell--settings' : ''} ${theme === 'dark' ? 'pf-dark' : ''}`}>
      <PlatformSidebar currentPage={currentPage} badges={badges} open={menuOpen} onClose={() => setMenuOpen(false)} />
      <div className="g360-content">
        <PlatformTopbar theme={theme} onToggleTheme={toggleTheme} onOpenMenu={() => setMenuOpen(true)} />
        <main className={isSettings ? 'settings-main' : `g360-main ${currentPage === 'platform' ? 'pf-main--dash' : ''}`}>{children}</main>
      </div>
    </div>
  );
}
