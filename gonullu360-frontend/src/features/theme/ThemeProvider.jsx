import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';

export const THEME_STORAGE_KEY = 'gonullu360.theme';
export const THEME_LIGHT = 'light';
export const THEME_DARK = 'dark';

const ThemeContext = createContext(null);

const fallbackTheme = {
  theme: THEME_LIGHT,
  preferredTheme: THEME_LIGHT,
  effectiveTheme: THEME_LIGHT,
  scopeEnabled: false,
  setTheme: () => {},
  toggleTheme: () => {},
};

export function normalizeTheme(value) {
  return String(value || '').trim().toLowerCase() === THEME_DARK ? THEME_DARK : THEME_LIGHT;
}

export function normalizeThemeRole(role) {
  const value = String(role || '').trim().toUpperCase();
  return value === 'IL_SORUMLUSU' || value === 'İL SORUMLUSU' ? 'IL_SORUMLUSU' : null;
}

export function isThemeRouteSupported(hash) {
  const route = String(hash || '').replace(/^#/, '');
  if (
    route === ''
    || route === 'dashboard'
    || route === 'volunteers'
    || route === 'volunteer-search'
    || route === 'volunteer-groups'
    || route === 'applications'
    || route === 'events'
    || route === 'data-entry'
    || route === 'data-entry/records'
    || route === 'security'
    || route === 'settings'
    || route === 'settings/profile-edit'
    || route === 'settings/notifications'
  ) return true;
  if (route.startsWith('profile')) return true;
  if (/^application\/\d+$/.test(route)) return true;
  if (/^events\/\d+$/.test(route)) return true;
  if (route === 'events/new' || /^events\/\d+\/edit$/.test(route)) return true;
  return false;
}

export function isThemeScopeSupported(role, hash) {
  return normalizeThemeRole(role) === 'IL_SORUMLUSU' && isThemeRouteSupported(hash);
}

export function readStoredTheme() {
  try {
    if (typeof window === 'undefined') return THEME_LIGHT;
    return normalizeTheme(window.localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return THEME_LIGHT;
  }
}

export function writeStoredTheme(theme) {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(THEME_STORAGE_KEY, normalizeTheme(theme));
    }
  } catch {
    // Depolama kullanılamıyorsa tema yalnızca oturum boyunca geçerli olur.
  }
}

export function ThemeProvider({ children }) {
  const { user, status } = useAuth();
  const [theme, setThemeState] = useState(readStoredTheme);
  const [hash, setHash] = useState(() => (typeof window !== 'undefined' ? window.location.hash : ''));
  const [storedAuthUser] = useState(() => {
    try {
      if (typeof window === 'undefined') return null;
      return JSON.parse(window.localStorage.getItem('authUser') || 'null');
    } catch {
      return null;
    }
  });

  useEffect(() => {
    const handleHashChange = () => setHash(window.location.hash);
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  useEffect(() => {
    const handleStorage = (event) => {
      if (event.key === THEME_STORAGE_KEY) setThemeState(normalizeTheme(event.newValue));
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const setTheme = useCallback((nextTheme) => {
    const normalized = normalizeTheme(nextTheme);
    setThemeState(normalized);
    writeStoredTheme(normalized);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((current) => {
      const next = current === THEME_DARK ? THEME_LIGHT : THEME_DARK;
      writeStoredTheme(next);
      return next;
    });
  }, []);

  // Oturum doğrulanırken (status === 'loading') localStorage'daki son kullanıcı rolü
  // kullanılır; böylece desteklenen dark temada açılışta açık tema parlaması oluşmaz.
  const effectiveRole = user?.role || (status === 'loading' ? storedAuthUser?.role : null);
  const scopeEnabled = isThemeScopeSupported(effectiveRole, hash);
  const effectiveTheme = scopeEnabled ? theme : THEME_LIGHT;

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', effectiveTheme);
    }
  }, [effectiveTheme]);

  const value = useMemo(() => ({
    theme,
    preferredTheme: theme,
    effectiveTheme,
    scopeEnabled,
    setTheme,
    toggleTheme,
  }), [theme, effectiveTheme, scopeEnabled, setTheme, toggleTheme]);

  return (
    <ThemeContext.Provider value={value}>
      <div className="g360-theme-scope" data-theme={effectiveTheme}>
        {children}
      </div>
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext) || fallbackTheme;
}
