import React, { useState } from 'react';
import logo from '../../assets/gonullu360-logo.png';
import logoIcon from '../../assets/logo-icon.png';
import MenuIcon from '../../components/MenuIcon';

// Süper admin menüsü. STK panelindeki Sidebar ile aynı görünür ve aynı şekilde daraltılır; yalnızca öğeleri farklıdır.
const EXTRA_ICONS = {
  activity: <path d="M3 12h4l3-8 4 16 3-8h4" />,
  building: <><rect x="4" y="3.5" width="11" height="17" rx="1" /><path d="M15 9h4a1 1 0 0 1 1 1v10.5H15" /><path d="M7.5 7.5h4" /><path d="M7.5 11h4" /><path d="M7.5 14.5h4" /><path d="M9.5 20.5v-3" /></>,
  package: <><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" /><path d="m4 7.5 8 4.5 8-4.5" /><path d="M12 12v9" /><path d="m8 5.3 8 4.5" /></>,
  support: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="3.5" /><path d="m6 6 3.5 3.5" /><path d="m14.5 14.5 3.5 3.5" /><path d="m18 6-3.5 3.5" /><path d="M9.5 14.5 6 18" /></>,
};

export function PlatformIcon({ name, size = 17 }) {
  if (!EXTRA_ICONS[name]) return <MenuIcon name={name} size={size} />;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {EXTRA_ICONS[name]}
    </svg>
  );
}

export const PLATFORM_MENU = [
  { title: 'PLATFORM', items: [
    { page: 'platform', label: 'Platform Özeti', icon: 'activity' },
    { page: 'orgs', label: 'STK Yönetimi', icon: 'building' },
    { page: 'plans', label: 'Paketler ve Abonelikler', icon: 'package' },
    { page: 'allusers', label: 'Tüm Kullanıcılar', icon: 'users' },
    { page: 'tickets', label: 'Destek Talepleri', icon: 'support', badge: 'openTickets' },
  ] },
  { title: 'HESAP', items: [
    { page: 'settings', label: 'Ayarlar', icon: 'sliders' },
  ] },
];

export default function PlatformSidebar({ currentPage, badges = {}, open = false, onClose }) {
  const [isExpanded, setIsExpanded] = useState(true);
  // Mobilde açılan menü her zaman geniş görünür.
  const expanded = isExpanded || open;
  return (
    <>
      <div className={`pf-sidebar-spacer ${expanded ? '' : 'collapsed'}`} aria-hidden="true" />
      {open && <div className="pf-sidebar-backdrop" onClick={onClose} aria-hidden="true" />}
      <aside className={`pf-sidebar ${expanded ? '' : 'collapsed'} ${open ? 'open' : ''}`}>
        <div className="pf-sidebar-brand">
          <img src={expanded ? logo : logoIcon} alt="Gönüllü 360" />
          <button
            type="button" className="pf-sidebar-toggle" onClick={() => setIsExpanded(!expanded)}
            aria-label={expanded ? 'Menüyü daralt' : 'Menüyü genişlet'} title={expanded ? 'Menüyü daralt' : 'Menüyü genişlet'}
          >
            {expanded ? '‹' : '›'}
          </button>
        </div>
        <nav className="pf-nav" aria-label="Ana menü">
          {PLATFORM_MENU.map(group => (
            <div key={group.title} className="pf-nav-group">
              {expanded && <p className="pf-nav-title">{group.title}</p>}
              {group.items.map(item => {
                const badge = item.badge ? badges[item.badge] : 0;
                return (
                  <a
                    key={item.page} href={`#${item.page}`} title={expanded ? undefined : item.label} aria-label={item.label}
                    className={`pf-nav-item ${currentPage === item.page ? 'active' : ''}`} onClick={onClose}
                  >
                    <PlatformIcon name={item.icon} />
                    {expanded && <span>{item.label}</span>}
                    {expanded && badge > 0 && <em className="pf-nav-badge">{badge > 99 ? '99+' : badge}</em>}
                  </a>
                );
              })}
            </div>
          ))}
        </nav>
      </aside>
    </>
  );
}
