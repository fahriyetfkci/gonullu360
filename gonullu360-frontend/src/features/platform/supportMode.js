import { useEffect, useState } from 'react';
import { getStoredUser, getUser, setSupportAccessToken } from '../../services/api';
import { endSupportSession, renewSupportSession, startSupportSession } from './platformApi';

// Destek modu durumu: sekme kapanınca biter (sessionStorage), sayfa yenilenince devam eder.
const STORAGE_KEY = 'g360.supportSession';
const NOTICE_KEY = 'g360.supportNotice';
const SIDEBAR_CACHE_KEY = 'gonullu360.sidebar.pending-applications';
const RENEW_EVERY_MS = 10 * 60 * 1000; // token 15 dakika geçerli; 10 dakikada bir yenilenir
const CHANGED = 'support:changed';
// Yalnızca süper admin panelinde olan sayfalar: tarayıcının geri tuşuyla buraya dönülürse destek modu biter.
const PLATFORM_PAGE = /^#(platform|orgs|plans|allusers|tickets)(\/|$)/;

function read() {
  try {
    const session = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || 'null');
    // Token 15 dakikalıktır: süresi geçmişse (ör. sekme uzun süre kapalı kaldıysa) oturum yeniden başlatılmalıdır.
    const tokenEnd = new Date(session?.tokenExpiresAt || session?.expiresAt || 0).getTime();
    if (!session?.accessToken || tokenEnd <= Date.now()) return null;
    return session;
  } catch {
    return null;
  }
}

function write(session) {
  if (session) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  else sessionStorage.removeItem(STORAGE_KEY);
  // Menüdeki bekleyen başvuru sayısı STK'ya özeldir; geçişte önbellek temizlenir.
  sessionStorage.removeItem(SIDEBAR_CACHE_KEY);
  setSupportAccessToken(session?.accessToken || null);
  window.dispatchEvent(new Event(CHANGED));
}

// Sayfa ilk yüklendiğinde, herhangi bir istek gönderilmeden önce token geri yüklenir.
setSupportAccessToken(read()?.accessToken || null);

export const getSupportSession = read;

const showUser = user => { if (user) window.dispatchEvent(new CustomEvent('auth:user', { detail: user })); };

// Seçilen hesaba girer. Üst çubuktaki ad doğru görünsün diye panel, hesabın bilgisi alındıktan sonra açılır.
export async function enterSupportMode(organizationId, userId) {
  const homeUser = getStoredUser();
  const session = await startSupportSession(organizationId, userId);
  setSupportAccessToken(session.accessToken);
  try {
    const { user } = await getUser();
    showUser(user);
  } catch (error) {
    setSupportAccessToken(null);
    void endSupportSession(session.accessToken).catch(() => {});
    throw error;
  }
  window.location.hash = 'dashboard';
  write({ ...session, homeUser });
}

// Panel beklemeden kapanır; sunucudaki oturum ve geçici kopya arka planda silinir.
function leave(session) {
  write(null);
  showUser(session?.homeUser);
  if (session) void endSupportSession(session.accessToken).catch(() => { /* oturum zaten kapanmış olabilir */ });
}

export function exitSupportMode(notice = '') {
  const session = read();
  if (notice) sessionStorage.setItem(NOTICE_KEY, notice);
  leave(session);
  window.location.hash = session ? `orgs/${session.organizationId}/support` : 'orgs';
}

export function takeSupportNotice() {
  const notice = sessionStorage.getItem(NOTICE_KEY) || '';
  sessionStorage.removeItem(NOTICE_KEY);
  return notice;
}

async function renew() {
  try {
    write({ ...read(), ...(await renewSupportSession()) });
  } catch {
    // support:expired olayı api.js tarafından da tetiklenir; burada güvenli şekilde kapatılır.
    if (read()) { sessionStorage.setItem(NOTICE_KEY, 'Destek oturumu sona erdi.'); leave(read()); window.location.hash = 'orgs'; }
  }
}

// App'te kullanılır. allowed=false ise (kişi süper admin değilse) saklı oturum temizlenir.
export function useSupportSession(allowed) {
  const [session, setSession] = useState(read);

  useEffect(() => {
    const sync = () => setSession(read());
    const expired = () => { sessionStorage.setItem(NOTICE_KEY, 'Destek oturumu sona erdi.'); leave(read()); window.location.hash = 'orgs'; };
    const loggedOut = () => write(null);
    const exit = () => exitSupportMode();
    const wentBack = () => { const current = read(); if (current && PLATFORM_PAGE.test(window.location.hash)) leave(current); };
    window.addEventListener(CHANGED, sync);
    window.addEventListener('support:expired', expired);
    window.addEventListener('auth:logout', loggedOut);
    window.addEventListener('support:exit', exit);
    window.addEventListener('hashchange', wentBack);
    wentBack();
    return () => {
      window.removeEventListener(CHANGED, sync);
      window.removeEventListener('support:expired', expired);
      window.removeEventListener('auth:logout', loggedOut);
      window.removeEventListener('support:exit', exit);
      window.removeEventListener('hashchange', wentBack);
    };
  }, []);

  useEffect(() => {
    if (allowed === false && read()) leave(read());
  }, [allowed]);

  const active = Boolean(session) && allowed === true;
  useEffect(() => {
    if (!active) return undefined;
    // Sayfa yenilenmişse token'ın süresi dolmuş olabilir: hemen yenilenir, sonra düzenli aralıklarla.
    void renew();
    const timer = setInterval(renew, RENEW_EVERY_MS);
    return () => clearInterval(timer);
  }, [active]);

  return active ? session : null;
}
