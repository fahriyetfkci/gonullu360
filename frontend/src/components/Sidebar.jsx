import React, { useEffect, useRef, useState } from "react";
import logo from "../assets/gonullu360-logo.png";
import logoIcon from "../assets/logo-icon.png";
import { Icon } from "./workspace/Icon";
import { useAuth } from "../features/auth/AuthProvider";
import { canViewReports, usesWorkspace } from "../features/auth/roles";
import { useStkEmbedded } from "../features/stk/StkEmbed";
import "./shell.css";

const MOBILE_QUERY = "(max-width: 900px)";

function useIsMobile() {
  const [isMobile, setIsMobile] = useState(() => Boolean(window.matchMedia?.(MOBILE_QUERY)?.matches));
  useEffect(() => {
    const query = window.matchMedia?.(MOBILE_QUERY);
    if (!query) return undefined;
    const update = () => setIsMobile(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return isMobile;
}

const menuItems = [
  {
    icon: "home",
    label: "Anasayfa",
    page: "dashboard",
  },
  {
    icon: "chart",
    label: "Raporlar",
    page: "reports",
  },
  {
    icon: "people",
    label: "Gönüllü Gruplama",
    page: "volunteers",
  },
  {
    icon: "edit",
    label: "Veri Girişi",
    page: "data-entry",
  },
  {
    icon: "calendar",
    label: "Etkinlik Yönetimi",
    page: "events",
  },
  {
    icon: "form",
    label: "Form Yönetimi",
    page: "forms",
  },
  {
    icon: "mail",
    label: "Bildirim ve İletişim",
    page: "notifications",
  },
  {
    icon: "key",
    label: "Kullanıcılar ve Yetkiler",
    page: "users-roles",
  },
  {
    icon: "sliders",
    label: "Ayarlar",
    page: "settings",
  },
  {
    icon: "logout",
    label: "Çıkış",
    page: "logout",
    color: "#e74c3c",
  },
];

// section, grubun ilk öğesinin üzerinde başlık olarak gösterilir.
const coordinatorMenuItems = [
  { section: "Genel", icon: "home", label: "Anasayfa", page: "dashboard" },
  { icon: "chart", label: "Raporlar", page: "reports" },
  { section: "Gönüllüler", icon: "people", label: "Gönüllü Listesi", page: "volunteers" },
  { icon: "search", label: "Gönüllü Ara", page: "volunteer-search" },
  { icon: "group", label: "Gönüllü Gruplama", page: "groups" },
  { icon: "map", label: "Gönüllü Haritası", page: "map" },
  { section: "Operasyon", icon: "calendar", label: "Etkinlik Yönetimi", page: "events" },
  { icon: "inbox", label: "Başvurular", page: "applications" },
  { icon: "form", label: "Form Yönetimi", page: "forms" },
  { icon: "edit", label: "Veri Girişi", page: "data-entry" },
  { section: "İletişim", icon: "mail", label: "Bildirim ve İletişim", page: "messages" },
  { section: "Yönetim", icon: "key", label: "Kullanıcılar ve Yetkiler", page: "users-roles" },
  { icon: "shield", label: "Güvenlik ve Yedekleme", page: "security" },
  { icon: "sliders", label: "Ayarlar", page: "settings" },
  { icon: "logout", label: "Çıkış", page: "logout", color: "#e74c3c" },
];

export default function Sidebar() {
  const { logout, user } = useAuth();
  const embedded = useStkEmbedded();
  const isCoordinator = usesWorkspace(user?.role);
  const visibleMenuItems = (isCoordinator ? coordinatorMenuItems : menuItems.filter(item => user?.role === 'ADMIN' || ['settings', 'logout'].includes(item.page)))
    .filter(item => item.page !== "reports" || canViewReports(user?.role));
  const [isOpen, setIsOpen] = useState(true);
  const isMobile = useIsMobile();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const menuButton = useRef(null), closeButton = useRef(null);
  const expanded = isMobile || isOpen;

  const closeDrawer = () => {
    setDrawerOpen(false);
    menuButton.current?.focus();
  };

  useEffect(() => {
    if (!drawerOpen) return undefined;
    closeButton.current?.focus();
    const onKey = (event) => { if (event.key === "Escape") closeDrawer(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [drawerOpen]);

  const getCurrentPage = () => {
    const pageFromHash = window.location.hash.replace("#", "");
    if (pageFromHash === "settings" || pageFromHash.startsWith("settings/")) return "settings";

    if (pageFromHash.startsWith("forms/")) return "forms";
    if (pageFromHash.startsWith("profile/")) return "volunteers";
    if (pageFromHash.startsWith("application/")) return isCoordinator ? "applications" : "volunteers";
    if (isCoordinator && pageFromHash === "notifications") return "messages";
    if (visibleMenuItems.some((item) => item.page === pageFromHash)) return pageFromHash;
    return "dashboard";
  };

  const [, setHash] = useState(window.location.hash);
  const currentPage = getCurrentPage();

  useEffect(() => {
    const handleHashChange = () => {
      setHash(window.location.hash);
    };

    window.addEventListener("hashchange", handleHashChange);

    return () => {
      window.removeEventListener("hashchange", handleHashChange);
    };
  }, []);

  const handleMenuClick = (item) => {
    if (item.page === "logout") {
      void logout().catch(() => undefined);
      return;
    }
    window.location.hash = item.page;
    if (isMobile) {
      setDrawerOpen(false);
      window.scrollTo(0, 0);
    }
  };

  // Gönüllü Koordinatörü panelinde açılan sayfalarda menüyü StkLayout gösterir.
  if (embedded) return null;

  return (
    <>
    {isMobile && (
      <div className="app-menu">
        <button type="button" ref={menuButton} aria-label="Menüyü aç" aria-expanded={drawerOpen} onClick={() => setDrawerOpen(true)}><Icon name="menu" size={24} /></button>
        <img src={logo} alt="Gönüllü 360" />
      </div>
    )}
    {isMobile && drawerOpen && <div className="app-backdrop" onClick={closeDrawer} />}
    <aside
      className={`app-sidebar${drawerOpen ? " is-open" : ""}`}
      aria-label="Ana menü"
      onBlur={(event) => { if (isMobile && event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setDrawerOpen(false); }}
      style={{
        width: expanded ? 220 : 64,
        minHeight: "100vh",
        flexShrink: 0,
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        padding: "18px 0",
        borderRight: "1px solid #eeeeee",
        backgroundColor: "#ffffff",
        transition: "width 0.3s ease",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: expanded ? "space-between" : "center",
          minWidth: 0,
          minHeight: 54,
          marginBottom: 22,
          padding: expanded ? "0 12px 0 14px" : "0",
          whiteSpace: "nowrap",
        }}
      >
        {expanded ? (
          <img
            src={logo}
            alt="Gönüllü 360"
            style={{
              display: "block",
              width: 142,
              height: 54,
              objectFit: "contain",
              objectPosition: "left center",
            }}
          />
        ) : (
          <img
            src={logoIcon}
            alt="Gönüllü 360"
            style={{
              display: "block",
              width: 42,
              height: 42,
              objectFit: "contain",
            }}
          />
        )}

        {isMobile && (
          <button type="button" ref={closeButton} className="app-sidebar__close" aria-label="Menüyü kapat" onClick={closeDrawer}><Icon name="close" size={22} /></button>
        )}

        {expanded && !isMobile && (
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            aria-label="Menüyü daralt"
            title="Menüyü daralt"
            style={{
              flexShrink: 0,
              padding: 4,
              border: "none",
              backgroundColor: "transparent",
              color: "#777777",
              cursor: "pointer",
              fontSize: 18,
              lineHeight: 1,
            }}
          >
            ‹
          </button>
        )}

        {!expanded && (
          <button
            type="button"
            onClick={() => setIsOpen(true)}
            aria-label="Menüyü genişlet"
            title="Menüyü genişlet"
            style={{
              position: "absolute",
              marginTop: 70,
              padding: 3,
              border: "none",
              backgroundColor: "#ffffff",
              color: "#777777",
              cursor: "pointer",
              fontSize: 16,
              lineHeight: 1,
              borderRadius: 4,
            }}
          >
            ›
          </button>
        )}
      </div>

      {expanded && !isCoordinator && (
        <p
          style={{
            margin: "0 0 8px",
            padding: "0 16px",
            color: "#aaaaaa",
            fontSize: 11,
          }}
        >
          Menü
        </p>
      )}

      <nav>
        {visibleMenuItems.map((item) => {
          const isActive = currentPage === item.page;

          return (
            <React.Fragment key={item.page}>
            {expanded && item.section && (
              <p style={{ margin: "12px 0 4px", padding: "0 16px", color: "#777777", fontSize: 11, fontWeight: 600 }}>{item.section}</p>
            )}
            <button
              type="button"
              aria-current={isActive ? "page" : undefined}
              title={!expanded ? item.label : ""}
              onClick={() => handleMenuClick(item)}
              style={{
                boxSizing: "border-box",
                width: "100%",
                minHeight: 44,
                display: "flex",
                alignItems: "center",
                gap: 12,
                padding: expanded ? "10px 16px" : "10px 18px",
                borderTop: "none",
                borderRight: "none",
                borderBottom: "none",
                borderLeft: isActive
                  ? "3px solid #00b894"
                  : "3px solid transparent",
                backgroundColor: isActive ? "#f0faf8" : "transparent",
                color:
                  item.color || (isActive ? "#00b894" : "#555555"),
                cursor: "pointer",
                fontFamily: "inherit",
                fontSize: 14,
                fontWeight: isActive ? 600 : 400,
                textAlign: "left",
                whiteSpace: "nowrap",
              }}
            >
              <Icon name={item.icon} size={20} />

              {expanded && <span>{item.label}</span>}
            </button>
            </React.Fragment>
          );
        })}
      </nav>
    </aside>
    </>
  );
}
