import "@fontsource/figtree/400.css";
import "@fontsource/figtree/500.css";
import "@fontsource/figtree/600.css";
import "@fontsource/figtree/700.css";
import "@fontsource/poppins/600.css";
import React, { useEffect, useState } from "react";
import { useAuth } from "../auth/AuthProvider";
import {
  BarChart3, Bell, Calendar, ChevronDown, ClipboardList, HandHeart, House,
  Inbox, Layers, LogOut, Menu, Moon, Search, Send, Shield, SlidersHorizontal, Sun, Users,
} from "lucide-react";
import { DataState, usePanelData } from "./shared";
import { Dashboard } from "./dashboard";
import { Reports } from "./reports";
import { Security } from "./security";
import { VolunteerSearch } from "./volunteer-search";
import { VolunteerDetail } from "./volunteer-detail";
import "./panel.css";

const groups = [
  ["Genel", [["dashboard", "Anasayfa", House], ["reports", "Raporlar", BarChart3]]],
  ["Gönüllüler", [["volunteers", "Gönüllü Listesi", Users], ["search", "Gönüllü Ara", Search], ["groups", "Gönüllü Gruplama", Layers]]],
  ["Operasyon", [["events", "Etkinlik Yönetimi", Calendar], ["applications", "Başvurular", Inbox], ["dataentry", "Veri Girişi", ClipboardList]]],
  ["İletişim", [["messages", "Bildirim ve İletişim", Send]]],
  ["Yönetim", [["security", "Güvenlik ve Yedekleme", Shield], ["settings", "Ayarlar", SlidersHorizontal]]],
];
const titles = Object.fromEntries(groups.flatMap(([, links]) => links.map(([route, label]) => [route, label])));
const screens = { dashboard: Dashboard, search: VolunteerSearch, volunteer: VolunteerDetail, reports: Reports, security: Security };
const getRoute = () => window.location.hash.slice(1) || "dashboard";

function Sidebar({ session, page, open, onNavigate, onLogout }) {
  return <aside className={"sidebar" + (open ? " sidebar-open" : "")}>
    <a className="brand" href="#dashboard" onClick={onNavigate}><HandHeart size={25} /><strong>Gönüllü360</strong></a>
    <a href="#dashboard" onClick={onNavigate} className="organization">
      <div className="organization-icon"><House size={19} /></div>
      <div><strong>{session.organization.name}</strong><small>gonullu360.com/{session.organization.slug}</small></div>
    </a>
    <nav aria-label="İl Başkanı menüsü">
      {groups.map(([heading, entries]) => <div className="nav-group" key={heading}>
        <h2>{heading}</h2>
        {entries.map(([route, label, Icon]) =>
          <a key={route} href={"#" + route} onClick={onNavigate} aria-current={page === route ? "page" : undefined}>
            <Icon size={20} strokeWidth={1.7} /><span>{label}</span>
          </a>
        )}
      </div>)}
    </nav>
    <button className="signout" onClick={onLogout}><LogOut size={20} strokeWidth={1.7} /> Çıkış</button>
  </aside>;
}

function Workspace({ session, logout }) {
  const [route, setRoute] = useState(getRoute);
  const page = route.split("/")[0];
  const [drawer, setDrawer] = useState(false);
  const [theme, setTheme] = useState(() => localStorage.getItem("g360.panel.theme") === "dark" ? "dark" : "light");
  const [error, setError] = useState("");
  const screen = screens[page];
  const initials = session.name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join("").toLocaleUpperCase("tr");

  useEffect(() => {
    const readHash = () => { setRoute(getRoute()); window.scrollTo(0, 0); };
    const shortcut = event => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        window.location.hash = "search";
      }
    };
    window.addEventListener("hashchange", readHash);
    window.addEventListener("keydown", shortcut);
    return () => {
      window.removeEventListener("hashchange", readHash);
      window.removeEventListener("keydown", shortcut);
    };
  }, []);

  useEffect(() => {
    localStorage.setItem("g360.panel.theme", theme);
  }, [theme]);

  async function exit() {
    try {
      await logout();
    } catch (failure) {
      setError(failure.message);
    }
  }

  return <div className="app-shell provincial-panel" data-theme={theme}>
    <Sidebar session={session} open={drawer} onNavigate={() => setDrawer(false)} onLogout={exit} />
    {drawer && <button className="drawer-scrim" aria-label="Menüyü kapat" onClick={() => setDrawer(false)} />}
    <div className="workspace">
      <header className="topbar">
        <button className="icon-button open-menu" aria-label="Menüyü aç" onClick={() => setDrawer(value => !value)}><Menu size={21} /></button>
        <div className="top-heading">
          <strong>{{ volunteer: "Gönüllü Detayı", reports: "Raporlar ve Analiz" }[page] || titles[page] || "İl Başkanı"}</strong>
          {page === "dashboard" && <span>Hoş geldin, {session.name.split(" ")[0]}!</span>}
        </div>
        <div className="top-actions">
          <a className="top-search" href="#search"><Search size={18} /><span>Ara…</span><kbd>Ctrl K</kbd></a>
          <button className="icon-button" aria-label={theme === "light" ? "Koyu tema" : "Açık tema"} onClick={() => setTheme(theme === "light" ? "dark" : "light")}>
            {theme === "light" ? <Moon size={20} /> : <Sun size={20} />}
          </button>
          <a className="icon-button bell" aria-label="Bildirimler" href="#messages"><Bell size={20} /></a>
          <details className="profile-menu">
            <summary><span className="user-avatar">{initials}</span><span><strong>{session.name}</strong><small>İl Başkanı</small></span><ChevronDown size={16} /></summary>
            <div className="profile-dropdown"><a href="#settings">Ayarlar</a><button onClick={exit}>Çıkış</button></div>
          </details>
        </div>
      </header>
      <main className="workspace-content">
        {error && <p className="screen-message error" role="alert">{error}</p>}
        {screen ? React.createElement(screen, { session, route, key: page }) : <section className="screen-message">
          <h1>{titles[page] || "Sayfa bulunamadı"}</h1>
          <p>Bu ekranın bağlantısı bu panel sürümünde hazır değil.</p>
          <a href="#dashboard">Anasayfaya dön</a>
        </section>}
      </main>
    </div>
  </div>;
}

export default function ProvincialPanel() {
  const session = usePanelData("/session");
  const { logout } = useAuth();
  if (session.error || !session.data) {
    return <main className="provincial-panel panel-entry">
      <DataState {...session}>{() => null}</DataState>
      {session.error && <button type="button" onClick={logout}>Çıkış</button>}
    </main>;
  }
  return <Workspace session={session.data} logout={logout} />;
}
