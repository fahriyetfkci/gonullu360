import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { PLATFORM_MENU, PlatformIcon } from './PlatformSidebar';
import { getOrganizations, getPlatformNotifications } from './platformApi';
import { relativeTime } from './platformUi';

// Süper admin üst çubuğu: STK panelindeki Navbar ile aynı profil ve bildirim alanı; ek olarak Ctrl+K arama ve tema düğmesi.
const THEME_KEY = 'g360.platformTheme';
const readKey = userId => `g360.platformNotificationsRead.${userId || 'me'}`;
const PAGE_ITEMS = PLATFORM_MENU.flatMap(group => group.items);

const loadReadIds = key => {
  try { return new Set(JSON.parse(localStorage.getItem(key) || '[]')); } catch { return new Set(); }
};

function useOutsideClose(open, setOpen, ref) {
  useEffect(() => {
    if (!open) return undefined;
    const close = event => { if (!ref.current?.contains(event.target)) setOpen(false); };
    const escape = event => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', escape); };
  }, [open, setOpen, ref]);
}

export function usePlatformTheme() {
  const [theme, setTheme] = useState(() => localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light');
  const toggle = () => setTheme(current => {
    const next = current === 'dark' ? 'light' : 'dark';
    localStorage.setItem(THEME_KEY, next);
    return next;
  });
  return [theme, toggle];
}

// Üst çubuktaki arama kutusu: sonuçlar kutunun hemen altında açılır. Ctrl+K kutuya odaklanır.
function TopbarSearch() {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [organizations, setOrganizations] = useState([]);
  const [active, setActive] = useState(0);
  const wrapRef = useRef(null);
  const inputRef = useRef(null);
  useOutsideClose(open, setOpen, wrapRef);

  useEffect(() => {
    const onKey = event => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const term = query.trim();
    if (term.length < 2) { setOrganizations([]); return undefined; }
    let alive = true;
    const timer = setTimeout(() => {
      getOrganizations(term).then(list => { if (alive) setOrganizations(list.slice(0, 6)); }).catch(() => {});
    }, 200);
    return () => { alive = false; clearTimeout(timer); };
  }, [query]);

  const results = useMemo(() => {
    const term = query.trim().toLocaleLowerCase('tr-TR');
    const pages = PAGE_ITEMS
      .filter(item => !term || item.label.toLocaleLowerCase('tr-TR').includes(term))
      .map(item => ({ key: `page:${item.page}`, icon: item.icon, label: item.label, hint: 'Sayfa', hash: item.page }));
    const orgs = organizations.map(org => ({ key: `org:${org.id}`, icon: 'building', label: org.name, hint: org.city || 'STK', hash: 'orgs' }));
    return [...pages, ...orgs];
  }, [query, organizations]);

  const go = item => {
    window.location.hash = item.hash;
    setOpen(false);
    setQuery('');
    inputRef.current?.blur();
  };
  const onKeyDown = event => {
    if (event.key === 'ArrowDown') { event.preventDefault(); setOpen(true); setActive(i => Math.min(i + 1, results.length - 1)); }
    if (event.key === 'ArrowUp') { event.preventDefault(); setActive(i => Math.max(i - 1, 0)); }
    if (event.key === 'Enter' && results[active]) go(results[active]);
    if (event.key === 'Escape') { setOpen(false); inputRef.current?.blur(); }
  };

  return (
    <div className={`pf-search ${open ? 'open' : ''}`} ref={wrapRef}>
      <label className="pf-search-box">
        <PlatformIcon name="search" size={16} />
        <input
          ref={inputRef} value={query} placeholder="Ara" aria-label="Sayfa veya STK ara"
          onFocus={() => setOpen(true)} onKeyDown={onKeyDown}
          onChange={event => { setQuery(event.target.value); setActive(0); setOpen(true); }}
        />
        <kbd>{open ? 'Esc' : 'Ctrl K'}</kbd>
      </label>
      {open && (
        <div className="pf-search-results" role="listbox">
          {results.map((item, index) => (
            <button type="button" key={item.key} role="option" aria-selected={index === active} className={index === active ? 'active' : ''}
              onMouseEnter={() => setActive(index)} onClick={() => go(item)}>
              <PlatformIcon name={item.icon} size={16} />
              <span>{item.label}</span>
              <small>{item.hint}</small>
            </button>
          ))}
          {!results.length && <div className="pf-palette-empty">Sonuç bulunamadı.</div>}
        </div>
      )}
    </div>
  );
}

export default function PlatformTopbar({ theme, onToggleTheme, onOpenMenu }) {
  const { user, logout } = useAuth();
  const [bellOpen, setBellOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const storageKey = readKey(user?.id);
  const [readIds, setReadIds] = useState(() => loadReadIds(storageKey));
  const bellRef = useRef(null);
  const userRef = useRef(null);
  useOutsideClose(bellOpen, setBellOpen, bellRef);
  useOutsideClose(userOpen, setUserOpen, userRef);

  // Bildirimler 2 dakikada bir yenilenir (açık talepler, deneme/bitiş yaklaşan abonelikler).
  useEffect(() => {
    let alive = true;
    const load = () => getPlatformNotifications().then(list => { if (alive) setNotifications(list || []); }).catch(() => {});
    load();
    const timer = setInterval(load, 2 * 60 * 1000);
    return () => { alive = false; clearInterval(timer); };
  }, []);

  const saveRead = ids => {
    // Yalnızca hâlâ listede olan bildirimler saklanır; depolama büyümez.
    const kept = [...ids].filter(id => notifications.some(item => item.id === id));
    localStorage.setItem(storageKey, JSON.stringify(kept));
    setReadIds(new Set(kept));
  };
  const unread = notifications.filter(item => !readIds.has(item.id)).length;
  const openNotification = item => {
    saveRead(new Set([...readIds, item.id]));
    setBellOpen(false);
    window.location.hash = item.page;
  };

  return (
    <header className="pf-topbar">
      <button type="button" className="pf-icon-btn pf-menu-btn" aria-label="Menüyü aç" onClick={onOpenMenu}>
        <PlatformIcon name="list" size={18} />
      </button>
      <TopbarSearch />

      <button type="button" className="pf-icon-btn" aria-label={theme === 'dark' ? 'Açık temaya geç' : 'Koyu temaya geç'} title="Tema" onClick={onToggleTheme}>
        {theme === 'dark'
          ? <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4" /></svg>
          : <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" /></svg>}
      </button>

      <div className="pf-pop-anchor" ref={userRef}>
        <button type="button" className={`pf-user-chip ${userOpen ? 'open' : ''}`} aria-expanded={userOpen} onClick={() => { setUserOpen(open => !open); setBellOpen(false); }}>
          <span className="pf-user-avatar">{user?.photo ? <img src={user.photo} alt="Profil" /> : <span>👤</span>}</span>
          <span className="pf-user-text"><strong>{user?.name || 'Süper Admin'}</strong><small>Süper Admin</small></span>
          <span className="pf-user-caret" aria-hidden="true">▼</span>
        </button>
        {userOpen && (
          <div className="pf-popover pf-popover--user">
            <div className="pf-popover-user"><p>{user?.name || 'Süper Admin'}</p><span>Süper Admin</span></div>
            <a href="#settings/profile-edit" onClick={() => setUserOpen(false)}><span>👤</span><span>Profilim</span></a>
            <a href="#settings" onClick={() => setUserOpen(false)}><span>⚙️</span><span>Ayarlar</span></a>
            <button type="button" className="pf-logout" onClick={() => { setUserOpen(false); void logout(); }}><span>🚪</span><span>Çıkış Yap</span></button>
          </div>
        )}
      </div>

      <div className="pf-pop-anchor" ref={bellRef}>
        <button type="button" className={`pf-bell ${bellOpen ? 'open' : ''}`} aria-label="Bildirimler" aria-expanded={bellOpen} onClick={() => { setBellOpen(open => !open); setUserOpen(false); }}>
          <span>🔔</span>
          {unread > 0 && <em className="pf-dot-badge">{unread}</em>}
        </button>
        {bellOpen && (
          <div className="pf-popover pf-popover--wide">
            <div className="pf-popover-head">
              <strong>Bildirimler</strong>
              {unread > 0 && <button type="button" onClick={() => saveRead(new Set(notifications.map(item => item.id)))}>Tümünü okundu say</button>}
            </div>
            {notifications.map(item => (
              <button type="button" key={item.id} className={`pf-notice ${readIds.has(item.id) ? '' : 'unread'}`} onClick={() => openNotification(item)}>
                <span>{item.text}</span><small>{relativeTime(item.at)}</small>
              </button>
            ))}
            {!notifications.length && <div className="pf-palette-empty">Bildirim yok</div>}
          </div>
        )}
      </div>
    </header>
  );
}
