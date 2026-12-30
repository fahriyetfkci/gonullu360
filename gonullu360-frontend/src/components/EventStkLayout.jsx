import React from 'react';
import Sidebar from './Sidebar';
import Navbar from './Navbar';
import { useTheme } from '../features/theme/ThemeProvider';
import './EventStkLayout.css';

// Etkinlik sayfaları için ortak IL_SORUMLUSU kabuğu: ProvinceSidebar + ProvinceNavbar
// ve STK etkinlik içerik kapsamı (--stk-* / --g360-* değişkenleri, .stk-content ölçüleri).
export default function EventStkLayout({ children }) {
  const { effectiveTheme } = useTheme();
  const isDark = effectiveTheme === 'dark';

  return (
    <div className="event-stk-layout" data-theme={isDark ? 'dark' : 'light'} lang="tr">
      <Sidebar />
      <div className="event-stk-main">
        <Navbar />
        <main className="stk-content">{children}</main>
      </div>
    </div>
  );
}
