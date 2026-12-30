import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const authState = vi.hoisted(() => ({ role: 'IL_SORUMLUSU', status: 'authenticated', user: null }));

vi.mock('../auth/AuthProvider', () => ({
  useAuth: () => ({
    user: authState.user || { role: authState.role },
    status: authState.status,
  }),
}));

import {
  THEME_STORAGE_KEY,
  ThemeProvider,
  useTheme,
} from './ThemeProvider';

function ThemeProbe() {
  const { theme, effectiveTheme, scopeEnabled, toggleTheme, setTheme } = useTheme();
  return (
    <div>
      <span data-testid="theme">{theme}</span>
      <span data-testid="effective">{effectiveTheme}</span>
      <span data-testid="scope">{String(scopeEnabled)}</span>
      <button type="button" onClick={toggleTheme}>toggle</button>
      <button type="button" onClick={() => setTheme('dark')}>force-dark</button>
      <button type="button" onClick={() => setTheme('light')}>force-light</button>
    </div>
  );
}

const renderProvider = () => render(
  <ThemeProvider>
    <ThemeProbe />
  </ThemeProvider>
);

describe('ThemeProvider', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    window.history.replaceState(null, '', '#dashboard');
    authState.role = 'IL_SORUMLUSU';
    authState.status = 'authenticated';
    authState.user = null;
  });

  afterEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    window.history.replaceState(null, '', '#');
  });

  it('varsayılan tema Light Mode olur ve scope IL dashboard için etkindir', () => {
    const { container } = renderProvider();

    expect(screen.getByTestId('theme')).toHaveTextContent('light');
    expect(screen.getByTestId('effective')).toHaveTextContent('light');
    expect(screen.getByTestId('scope')).toHaveTextContent('true');
    expect(container.querySelector('.g360-theme-scope')).toHaveAttribute('data-theme', 'light');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
  });

  it('toggleTheme temayı anında değiştirir, data-theme ve localStorage güncellenir', () => {
    const { container } = renderProvider();

    fireEvent.click(screen.getByText('toggle'));

    expect(screen.getByTestId('theme')).toHaveTextContent('dark');
    expect(screen.getByTestId('effective')).toHaveTextContent('dark');
    expect(container.querySelector('.g360-theme-scope')).toHaveAttribute('data-theme', 'dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');

    fireEvent.click(screen.getByText('toggle'));
    expect(screen.getByTestId('theme')).toHaveTextContent('light');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
  });

  it('seçilen tema sayfa yenilenmesi / yeniden mount sonrasında localStorage’dan geri yüklenir', () => {
    const first = renderProvider();
    fireEvent.click(screen.getByText('toggle'));
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
    first.unmount();

    const second = renderProvider();
    expect(screen.getByTestId('theme')).toHaveTextContent('dark');
    expect(screen.getByTestId('effective')).toHaveTextContent('dark');
    expect(second.container.querySelector('.g360-theme-scope')).toHaveAttribute('data-theme', 'dark');
  });

  it('oturum doğrulanırken saklı kullanıcı rolü ve tercih korunur (açılış parlaması önlenir)', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    localStorage.setItem('authUser', JSON.stringify({ role: 'IL_SORUMLUSU' }));
    authState.status = 'loading';
    authState.user = null;
    const { container } = renderProvider();

    expect(screen.getByTestId('scope')).toHaveTextContent('true');
    expect(screen.getByTestId('effective')).toHaveTextContent('dark');
    expect(container.querySelector('.g360-theme-scope')).toHaveAttribute('data-theme', 'dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  });

  it('geçersiz localStorage değeri güvenli biçimde Light Mode’a düşer', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'bilinmeyen-tema');
    renderProvider();

    expect(screen.getByTestId('theme')).toHaveTextContent('light');
    expect(screen.getByTestId('effective')).toHaveTextContent('light');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
  });

  it('ADMIN rolünde ve kapsam dışı sayfalarda dark tercih etkin olsa bile Light uygulanır', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    authState.role = 'ADMIN';
    const admin = renderProvider();
    expect(screen.getByTestId('scope')).toHaveTextContent('false');
    expect(screen.getByTestId('effective')).toHaveTextContent('light');
    expect(admin.container.querySelector('.g360-theme-scope')).toHaveAttribute('data-theme', 'light');
    admin.unmount();

    authState.role = 'IL_SORUMLUSU';
    for (const hash of ['#forms', '#forms/1', '#notifications', '#users', '#volunteers/map']) {
      window.history.replaceState(null, '', hash);
      const rendered = renderProvider();
      expect(screen.getByTestId('scope')).toHaveTextContent('false');
      expect(screen.getByTestId('effective')).toHaveTextContent('light');
      expect(rendered.container.querySelector('.g360-theme-scope')).toHaveAttribute('data-theme', 'light');
      rendered.unmount();
    }
  });

  it('desteklenen IL rotalarında scope etkindir ve hash değişimi tema uygulamasını günceller', async () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    window.history.replaceState(null, '', '#forms');
    const { container } = renderProvider();
    expect(screen.getByTestId('scope')).toHaveTextContent('false');
    expect(container.querySelector('.g360-theme-scope')).toHaveAttribute('data-theme', 'light');

    act(() => {
      window.history.replaceState(null, '', '#volunteers');
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });

    await waitFor(() => expect(screen.getByTestId('scope')).toHaveTextContent('true'));
    expect(screen.getByTestId('effective')).toHaveTextContent('dark');
    expect(container.querySelector('.g360-theme-scope')).toHaveAttribute('data-theme', 'dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  });

  it('desteklenen profil, başvuru, etkinlik, veri kaydı ve ayar rotalarını kapsar', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    for (const hash of ['#volunteers', '#profile/5', '#applications', '#application/12', '#events', '#events/12', '#events/new', '#events/5/edit', '#data-entry', '#data-entry/records', '#security', '#settings', '#settings/profile-edit', '#settings/notifications']) {
      window.history.replaceState(null, '', hash);
      const rendered = renderProvider();
      expect(screen.getByTestId('scope')).toHaveTextContent('true');
      expect(screen.getByTestId('effective')).toHaveTextContent('dark');
      rendered.unmount();
    }
  });

  it('setTheme yalnızca light ve dark değerlerini kabul eder', () => {
    renderProvider();
    fireEvent.click(screen.getByText('force-dark'));
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
    fireEvent.click(screen.getByText('force-light'));
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
  });
});
