import { useEffect, useState } from 'react';
import logo from '../../assets/gonullu360-logo.png';
import { useAuth } from '../auth/AuthProvider';
import { isCoordinator } from '../auth/roles';
import { getNotifications } from '../../services/api';
import StkIcon from './StkIcon';
import { logActivity } from './usersStore';
import './stk.css';

// STK başkanı panelinin menüsü. Bölümler ve sıralama, rol için belirlenen sayfa listesini izler.
export const STK_MENU = [
  { section: 'Genel', items: [
    { page: 'dashboard', label: 'Anasayfa', icon: 'home' },
  ] },
  { section: 'Gönüllüler', items: [
    { page: 'volunteers', label: 'Gönüllü Listesi', icon: 'users' },
  ] },
  { section: 'Operasyon', items: [
    { page: 'events', label: 'Etkinlik Yönetimi', icon: 'calendar' },
    { page: 'forms', label: 'Form Yönetimi', icon: 'form' },
    { page: 'data-entry', label: 'Veri Girişi', icon: 'clipboard' },
  ] },
  { section: 'İletişim', items: [
    { page: 'notifications', label: 'Bildirim ve İletişim', icon: 'send' },
  ] },
  { section: 'Yönetim', items: [
    { page: 'users-roles', label: 'Kullanıcılar ve Yetkiler', icon: 'key' },
    { page: 'settings', label: 'Ayarlar', icon: 'settings' },
  ] },
];

const THEME_KEY = 'gonullu360.stk.theme';

function readTheme() {
  try { return window.localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light'; } catch { return 'light'; }
}

function initials(name = '') {
  return name.trim().split(/\s+/).slice(0, 2).map(part => part.charAt(0).toLocaleUpperCase('tr-TR')).join('') || 'G';
}

export function roleLabel(role) {
  if (role === 'ADMIN') return 'STK Genel Başkanı';
  if (role === 'COORDINATOR') return 'Gönüllü Koordinatörü';
  if (role === 'VOLUNTEER') return 'Gönüllü';
  return role || '';
}

// Gönüllü Koordinatörü menüsü: STK menüsü + Gönüllüler altında Gönüllü Haritası. Diğer rollerin menüsü değişmez.
export const COORDINATOR_MENU = STK_MENU.map(group => (group.section === 'Gönüllüler'
  ? { ...group, items: [...group.items, { page: 'volunteer-map', label: 'Gönüllü Haritası', icon: 'map' }] }
  : group));

export function menuFor(role) {
  return isCoordinator(role) ? COORDINATOR_MENU : STK_MENU;
}

export default function StkLayout({ activePage, title, children }) {
  const { user, logout } = useAuth();
  const [theme, setTheme] = useState(readTheme);
  const [menuOpen, setMenuOpen] = useState(false);
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    try { window.localStorage.setItem(THEME_KEY, theme); } catch { /* tarayıcı depolaması kapalı olabilir */ }
  }, [theme]);

  // Her tarayıcı oturumunda bir kez "panele giriş" kaydı düşülür.
  useEffect(() => {
    if (!user) return;
    try {
      if (window.sessionStorage.getItem('gonullu360.stk.sessionLogged')) return;
      window.sessionStorage.setItem('gonullu360.stk.sessionLogged', '1');
    } catch { return; }
    logActivity(user, 'Panele giriş yaptı', '', 'Oturum');
  }, [user]);

  useEffect(() => {
    let active = true;
    getNotifications(1)
      .then(data => {
        if (!active) return;
        setUnread((data?.notifications || []).filter(item => !item.read).length);
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const close = () => setMenuOpen(false);
    window.addEventListener('hashchange', close);
    return () => window.removeEventListener('hashchange', close);
  }, []);

  const go = page => { window.location.hash = page; setMenuOpen(false); };

  return (
    <div className="stk-shell" data-theme={theme} lang="tr">
      {menuOpen && <button type="button" className="stk-backdrop" aria-label="Menüyü kapat" onClick={() => setMenuOpen(false)} />}

      <div className="stk-sidebar-col">
      <aside className={`stk-sidebar${menuOpen ? ' is-open' : ''}`} aria-label="Ana menü">
        <div className="stk-sidebar__brand">
          <img src={logo} alt="Gönüllü 360" />
          <button type="button" className="stk-icon-btn stk-only-mobile" aria-label="Menüyü kapat" onClick={() => setMenuOpen(false)}>
            <StkIcon name="x" />
          </button>
        </div>

        <div className="stk-org-card">
          <span className="stk-org-card__icon"><StkIcon name="building" size={18} /></span>
          <span>
            <strong>{user?.name || 'Yönetici'}</strong>
            <small>{roleLabel(user?.role)}</small>
          </span>
        </div>

        <nav className="stk-nav">
          {menuFor(user?.role).map(group => (
            <div key={group.section} className="stk-nav__group">
              <p className="stk-nav__title">{group.section}</p>
              {group.items.map(item => (
                <button
                  key={item.page}
                  type="button"
                  className={`stk-nav__item${item.page === activePage ? ' is-active' : ''}`}
                  aria-current={item.page === activePage ? 'page' : undefined}
                  onClick={() => go(item.page)}
                >
                  <StkIcon name={item.icon} size={19} />
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          ))}
          <div className="stk-nav__group stk-nav__group--end">
            <button type="button" className="stk-nav__item stk-nav__item--danger" onClick={() => { void logout().catch(() => undefined); }}>
              <StkIcon name="logout" size={19} />
              <span>Çıkış</span>
            </button>
          </div>
        </nav>
      </aside>
      </div>

      <div className="stk-main">
        <header className="stk-topbar">
          <button type="button" className="stk-icon-btn stk-only-mobile" aria-label="Menüyü aç" onClick={() => setMenuOpen(true)}>
            <StkIcon name="menu" />
          </button>
          <h1 className="stk-topbar__title">{title}</h1>
          <div className="stk-topbar__actions">
            <button type="button" className="stk-icon-btn" aria-label="Gönüllü ara" title="Gönüllü ara" onClick={() => go('volunteers')}>
              <StkIcon name="search" />
            </button>
            <button
              type="button"
              className="stk-icon-btn"
              aria-label={theme === 'dark' ? 'Açık temaya geç' : 'Koyu temaya geç'}
              title={theme === 'dark' ? 'Açık tema' : 'Koyu tema'}
              onClick={() => setTheme(current => (current === 'dark' ? 'light' : 'dark'))}
            >
              <StkIcon name={theme === 'dark' ? 'sun' : 'moon'} />
            </button>
            <button type="button" className="stk-icon-btn stk-bell" aria-label={`Bildirimler${unread ? `, ${unread} okunmamış` : ''}`} onClick={() => go('notifications')}>
              <StkIcon name="bell" />
              {unread > 0 && <span className="stk-bell__badge">{unread > 9 ? '9+' : unread}</span>}
            </button>
            <button type="button" className="stk-avatar" title={user?.email || ''} aria-label="Ayarlar" onClick={() => go('settings')}>
              {initials(user?.name)}
            </button>
          </div>
        </header>

        <main className="stk-content">{children}</main>
      </div>
    </div>
  );
}
