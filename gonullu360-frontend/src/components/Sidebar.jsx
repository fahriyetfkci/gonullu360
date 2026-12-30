import React, { useEffect, useRef, useState } from "react";
import logo from "../assets/gonullu360-logo.png";
import logoIcon from "../assets/logo-icon.png";
import { countApplications, getStoredUser, logout } from "../services/api";
import { useTheme } from "../features/theme/ThemeProvider";
import MenuIcon from "./MenuIcon";

// Menüdeki sayfalar başlıklar altında gruplanır.
const menuGroups = [
  {
    title: "GENEL",
    items: [
      { icon: "home", label: "Anasayfa", page: "dashboard", hash: "dashboard" },
      { icon: "chart", label: "Raporlar", page: "reports" },
    ],
  },
  {
    title: "GÖNÜLLÜLER",
    items: [
      { icon: "users", label: "Gönüllü Listesi", page: "volunteers", hash: "volunteers" },
      { icon: "map", label: "Gönüllü Haritası", page: "volunteers-map", hash: "volunteers/map" },
    ],
  },
  {
    title: "OPERASYON",
    items: [
      { icon: "calendar", label: "Etkinlik Yönetimi", page: "events", hash: "events" },
      { icon: "form", label: "Form Yönetimi", page: "forms", hash: "forms" },
      {
        icon: "database",
        label: "Veri Girişi",
        page: "data-entry-group",
        children: [
          { icon: "upload", label: "Veri Yükle", page: "data-entry", hash: "data-entry" },
          { icon: "list", label: "Verileri Görüntüle", page: "data-entry-records", hash: "data-entry/records" },
        ],
      },
      { icon: "inbox", label: "Başvurular", page: "applications", hash: "applications", badge: "applications" },
    ],
  },
  {
    title: "İLETİŞİM",
    items: [
      { icon: "send", label: "Bildirim ve İletişim", page: "notifications", hash: "notifications" },
    ],
  },
  {
    title: "YÖNETİM",
    items: [
      { icon: "key", label: "Kullanıcılar ve Yetkileri", page: "users", hash: "users" },
      { icon: "shield", label: "Güvenlik ve Yedekleme", page: "security", hash: "security" },
      { icon: "sliders", label: "Ayarlar", page: "settings", hash: "settings" },
    ],
  },
];

const PENDING_CACHE_KEY = "gonullu360.sidebar.pending-applications";

// Rol bazlı menü: her rol yalnızca kendi sayfalarını görür.
const PROVINCE_MANAGER_PAGES = new Set(["dashboard", "volunteers", "volunteer-search", "volunteer-groups", "events", "applications", "security", "settings", "data-entry", "data-entry-records"]);
const VOLUNTEER_PAGES = new Set(["dashboard", "volunteers", "events"]);

const LOGOUT_ITEM = { icon: "logout", label: "Çıkış", page: "logout", color: "var(--g360-danger-text)" };

export function normalizedPanelRole(role) {
  const value = String(role || "").trim().toUpperCase();
  if (value === "ADMIN" || value === "YÖNETİCİ") return "ADMIN";
  if (value === "IL_SORUMLUSU" || value === "İL SORUMLUSU") return "IL_SORUMLUSU";
  if (value === "VOLUNTEER") return "VOLUNTEER";
  return null;
}

export function menuGroupsForRole(role) {
  const normalized = normalizedPanelRole(role);
  if (normalized === "ADMIN") return menuGroups;

  const allowedPages = normalized === "IL_SORUMLUSU"
    ? PROVINCE_MANAGER_PAGES
    : normalized === "VOLUNTEER"
      ? VOLUNTEER_PAGES
      : new Set();

  if (!allowedPages.size) return [];

  return menuGroups
    .map((group) => {
      const items = group.items.flatMap((item) => {
        if (item.children) {
          const children = item.children.filter((child) => allowedPages.has(child.page));
          if (!children.length) return [];
          if (normalized === "IL_SORUMLUSU") {
            return [{ icon: item.icon, label: "Veri Girişi", page: "data-entry", hash: "data-entry" }];
          }
          return [{ ...item, children }];
        }
        if (!allowedPages.has(item.page)) return [];
        return [item];
      });

      if (normalized === "IL_SORUMLUSU" && group.title === "GÖNÜLLÜLER") {
        const listIndex = items.findIndex((item) => item.page === "volunteers");
        const extraItems = [
          { icon: "search", label: "Gönüllü Ara", page: "volunteer-search", hash: "volunteer-search" },
          { icon: "layers", label: "Gönüllü Gruplama", page: "volunteer-groups", hash: "volunteer-groups" },
        ];
        items.splice(listIndex >= 0 ? listIndex + 1 : items.length, 0, ...extraItems);
      }

      return { ...group, items };
    })
    .filter((group) => group.items.length > 0);
}

function visibleMenuGroups() {
  return menuGroupsForRole(getStoredUser()?.role);
}

const MOBILE_QUERY = "(max-width: 900px)";

function useIsMobile() {
  const [isMobile, setIsMobile] = useState(() => Boolean(window.matchMedia?.(MOBILE_QUERY)?.matches));

  useEffect(() => {
    const query = window.matchMedia?.(MOBILE_QUERY);
    if (!query) return undefined;
    const update = () => setIsMobile(query.matches);
    query.addEventListener?.("change", update);
    query.addListener?.(update);
    return () => {
      query.removeEventListener?.("change", update);
      query.removeListener?.(update);
    };
  }, []);

  return isMobile;
}

const getCurrentPage = () => {
  const pageFromHash = window.location.hash.replace("#", "");

  if (pageFromHash === "volunteers/map") return "volunteers-map";
  if (pageFromHash === "volunteer-search") return "volunteer-search";
  if (pageFromHash === "volunteer-groups") return "volunteer-groups";
  if (pageFromHash === "volunteers" || pageFromHash.startsWith("profile")) return "volunteers";
  if (pageFromHash === "forms" || pageFromHash.startsWith("forms/")) return "forms";
  if (pageFromHash === "security") return "security";
  if (pageFromHash === "events" || pageFromHash.startsWith("events/")) return "events";
  if (pageFromHash === "data-entry/records") return "data-entry-records";
  if (pageFromHash === "data-entry") return "data-entry";
  if (pageFromHash === "applications" || pageFromHash.startsWith("application/")) return "applications";
  if (pageFromHash === "notifications") return "notifications";
  if (pageFromHash === "users") return "users";
  if (pageFromHash === "settings" || pageFromHash.startsWith("settings/")) return "settings";

  return "dashboard";
};

function usePendingApplicationCount() {
  const [count, setCount] = useState(() => {
    try {
      const cached = JSON.parse(sessionStorage.getItem(PENDING_CACHE_KEY) || "null");
      return cached?.count ?? 0;
    } catch {
      return 0;
    }
  });

  useEffect(() => {
    let active = true;
    try {
      const cached = JSON.parse(sessionStorage.getItem(PENDING_CACHE_KEY) || "null");
      if (cached && Date.now() - cached.at < 60000) return undefined;
    } catch {
      // Önbellek okunamazsa sunucudan alınır.
    }

    // Sunucu yalnızca "İşlem Bekliyor" olanları sayar; başvuru sayısı ne olursa olsun doğru sonuç verir.
    countApplications("İşlem Bekliyor")
      .then((pending) => {
        sessionStorage.setItem(PENDING_CACHE_KEY, JSON.stringify({ count: pending, at: Date.now() }));
        if (active) setCount(pending);
      })
      .catch(() => {});

    return () => { active = false; };
  }, []);

  return count;
}

function LegacySidebar() {
  const [isOpen, setIsOpen] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  // Mobil çekmece yalnızca IL_SORUMLUSU paneli içindir; diğer roller eski sabit sidebar davranışını korur.
  const isProvinceManager = normalizedPanelRole(getStoredUser()?.role) === "IL_SORUMLUSU";
  const isMobile = useIsMobile() && isProvinceManager;
  const expanded = isMobile ? true : isOpen;
  const [currentPage, setCurrentPage] = useState(getCurrentPage());
  const [dataEntryOpen, setDataEntryOpen] = useState(() => getCurrentPage().startsWith("data-entry"));
  const pendingApplications = usePendingApplicationCount();

  useEffect(() => {
    const handleHashChange = () => {
      const next = getCurrentPage();
      setCurrentPage(next);
      setMobileOpen(false);
      if (next.startsWith("data-entry")) setDataEntryOpen(true);
    };

    window.addEventListener("hashchange", handleHashChange);

    return () => {
      window.removeEventListener("hashchange", handleHashChange);
    };
  }, []);

  const handleMenuClick = (item) => {
    if (item.page === "logout") {
      setMobileOpen(false);
      logout();
      return;
    }

    if (item.children) {
      if (!expanded) {
        setMobileOpen(false);
        window.location.hash = item.children[0].hash;
        return;
      }
      setDataEntryOpen((value) => !value);
      return;
    }

    if (item.hash) {
      // Menüden "Gönüllü Listesi" seçildiğinde liste görünümüyle açılır.
      if (item.page === "volunteers") sessionStorage.removeItem("volunteerActiveView");
      setMobileOpen(false);
      window.location.hash = item.hash;
      return;
    }

    setMobileOpen(false);
    console.log(`${item.label} sayfası henüz hazırlanmadı.`);
  };

  const renderItem = (item, nested = false) => {
    const isGroupActive = item.children?.some((child) => child.page === currentPage);
    const isActive = currentPage === item.page;
    const badgeValue = item.badge === "applications" ? pendingApplications : 0;

    return (
      <button
        key={item.page}
        type="button"
        title={!expanded ? item.label : ""}
        onClick={() => handleMenuClick(item)}
        aria-expanded={item.children ? dataEntryOpen : undefined}
        style={{
          boxSizing: "border-box",
          width: expanded ? "calc(100% - 20px)" : "calc(100% - 16px)",
          margin: expanded ? "1px 10px" : "1px 8px",
          minHeight: nested ? 34 : 38,
          display: "flex",
          alignItems: "center",
          justifyContent: expanded ? "flex-start" : "center",
          gap: 11,
          padding: expanded ? (nested ? "7px 12px 7px 38px" : "8px 12px") : "9px 0",
          border: "none",
          borderRadius: 8,
          backgroundColor: isActive ? "var(--g360-brand-soft)" : "transparent",
          color: isActive || isGroupActive ? "var(--g360-brand-text)" : (item.color || "var(--g360-text-badge)"),
          cursor: "pointer",
          fontFamily: "inherit",
          fontSize: nested ? 13 : 13.5,
          fontWeight: isActive ? 600 : 450,
          textAlign: "left",
          whiteSpace: "nowrap",
          transition: "background-color 0.15s ease",
        }}
        onMouseEnter={(event) => {
          if (!isActive) event.currentTarget.style.backgroundColor = "var(--g360-sidebar-hover)";
        }}
        onMouseLeave={(event) => {
          if (!isActive) event.currentTarget.style.backgroundColor = "transparent";
        }}
      >
        <MenuIcon name={item.icon} size={nested ? 15 : 17} />

        {expanded && <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis" }}>{item.label}</span>}

        {expanded && badgeValue > 0 && (
          <span
            style={{
              minWidth: 22,
              height: 18,
              padding: "0 6px",
              boxSizing: "border-box",
              borderRadius: 10,
              backgroundColor: "var(--g360-badge-lime-bg)",
              color: "var(--g360-badge-lime-text)",
              fontSize: 11,
              fontWeight: 700,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {badgeValue > 99 ? "99+" : badgeValue}
          </span>
        )}

        {expanded && item.children && (
          <MenuIcon
            name="chevronDown"
            size={14}
            style={{ transform: dataEntryOpen ? "rotate(180deg)" : "none", transition: "transform 0.2s ease", color: "var(--g360-sidebar-group)" }}
          />
        )}
      </button>
    );
  };

  return (
    <>
    {isMobile && (
      <>
        <button
          type="button"
          aria-label="Menüyü aç"
          onClick={() => setMobileOpen(true)}
          style={{
            position: "fixed",
            top: 18,
            left: 0,
            zIndex: 130,
            display: "grid",
            placeItems: "center",
            width: 30,
            height: 36,
            border: "1px solid var(--g360-sidebar-border)",
            borderLeft: 0,
            borderRadius: "0 8px 8px 0",
            backgroundColor: "var(--g360-surface)",
            color: "var(--g360-text)",
            cursor: "pointer",
            boxShadow: "var(--g360-nav-shadow)",
          }}
        >
          <MenuIcon name="list" size={18} />
        </button>
        {mobileOpen && (
          <button
            type="button"
            aria-label="Menüyü kapat"
            onClick={() => setMobileOpen(false)}
            style={{
              position: "fixed",
              inset: 0,
              zIndex: 119,
              padding: 0,
              border: 0,
              backgroundColor: "rgba(15, 20, 25, 0.45)",
              cursor: "pointer",
            }}
          />
        )}
      </>
    )}
    <div
      aria-hidden="true"
      style={{
        display: isMobile ? "none" : "block",
        width: expanded ? 220 : 64,
        minWidth: expanded ? 220 : 64,
        flexShrink: 0,
        transition: "width 0.3s ease, min-width 0.3s ease",
      }}
    />
    <aside
      aria-label="Ana menü"
      style={{
        width: expanded ? 220 : 64,
        height: "100vh",
        flexShrink: 0,
        display: "flex",
        flexDirection: "column",
        overflowX: "hidden",
        overflowY: "auto",
        padding: "18px 0",
        borderRight: "1px solid var(--g360-sidebar-border)",
        backgroundColor: "var(--g360-sidebar-bg)",
        transition: isMobile ? "transform 0.2s ease, visibility 0.2s" : "width 0.3s ease",
        position: "fixed",
        top: 0,
        bottom: 0,
        left: 0,
        boxSizing: "border-box",
        zIndex: 120,
        ...(isMobile
          ? {
              transform: mobileOpen ? "translateX(0)" : "translateX(-100%)",
              visibility: mobileOpen ? "visible" : "hidden",
              boxShadow: mobileOpen ? "0 10px 40px rgba(0, 0, 0, 0.2)" : "none",
            }
          : {}),
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: expanded ? "space-between" : "center",
          minWidth: 0,
          minHeight: 54,
          marginBottom: 14,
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

        {expanded && (
          <button
            type="button"
            onClick={() => (isMobile ? setMobileOpen(false) : setIsOpen(false))}
            aria-label={isMobile ? "Menüyü kapat" : "Menüyü daralt"}
            title={isMobile ? "Menüyü kapat" : "Menüyü daralt"}
            style={{
              flexShrink: 0,
              padding: 4,
              border: "none",
              backgroundColor: "transparent",
              color: "var(--g360-sidebar-toggle)",
              cursor: "pointer",
              fontSize: isMobile ? 22 : 18,
              lineHeight: 1,
            }}
          >
            {isMobile ? "×" : "‹"}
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
              backgroundColor: "var(--g360-sidebar-bg)",
              color: "var(--g360-sidebar-toggle)",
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

      <nav aria-label="Ana menü" style={{ paddingBottom: 12 }}>
        {visibleMenuGroups().map((group, groupIndex) => (
          <div key={group.title} style={{ marginTop: groupIndex === 0 ? 0 : 14 }}>
            {expanded ? (
              <p
                style={{
                  margin: "0 0 5px",
                  padding: "0 22px",
                  color: "var(--g360-sidebar-group)",
                  fontSize: 10.5,
                  fontWeight: 600,
                  letterSpacing: "0.08em",
                }}
              >
                {group.title}
              </p>
            ) : (
              groupIndex > 0 && <div style={{ height: 1, margin: "0 14px 10px", backgroundColor: "var(--g360-divider)" }} />
            )}

            {group.items.map((item) => (
              <React.Fragment key={item.page}>
                {renderItem(item)}
                {item.children && expanded && dataEntryOpen && item.children.map((child) => renderItem(child, true))}
              </React.Fragment>
            ))}
          </div>
        ))}
      </nav>

      <div
        className="sidebar-logout"
        style={{
          marginTop: "auto",
          paddingTop: 12,
          paddingBottom: 4,
          borderTop: "1px solid var(--g360-sidebar-border)",
        }}
      >
        {renderItem(LOGOUT_ITEM)}
      </div>
    </aside>
    </>
  );
}

/* STK PRESIDENT/COORDINATOR rolünün gruplandırılmış Sidebar düzeni; yalnızca IL_SORUMLUSU yetkili sayfaları. */
const PROVINCE_SIDEBAR_SECTIONS = [
  {
    title: "GENEL",
    items: [
      { icon: "home", label: "Anasayfa", page: "dashboard", hash: "dashboard" },
    ],
  },
  {
    title: "GÖNÜLLÜLER",
    items: [
      { icon: "users", label: "Gönüllü Listesi", page: "volunteers", hash: "volunteers" },
      { icon: "search", label: "Gönüllü Ara", page: "volunteer-search", hash: "volunteer-search" },
      { icon: "layers", label: "Gönüllü Gruplama", page: "volunteer-groups", hash: "volunteer-groups" },
    ],
  },
  {
    title: "OPERASYON",
    items: [
      { icon: "calendar", label: "Etkinlik Yönetimi", page: "events", hash: "events" },
      { icon: "inbox", label: "Başvurular", page: "applications", hash: "applications" },
      { icon: "edit", label: "Veri Girişi", page: "data-entry-records", hash: "data-entry/records" },
    ],
  },
  {
    title: "YÖNETİM",
    items: [
      { icon: "shield", label: "Güvenlik ve Yedekleme", page: "security", hash: "security" },
      { icon: "sliders", label: "Ayarlar", page: "settings", hash: "settings" },
    ],
  },
];

const PROVINCE_LOGOUT_ITEM = { icon: "logout", label: "Çıkış", page: "logout", hash: "logout" };

function ProvinceSidebar() {
  const { effectiveTheme } = useTheme();
  const isDark = effectiveTheme === "dark";
  const mobile = useIsMobile();
  const [isOpen, setIsOpen] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(() => getCurrentPage());
  const menuButtonRef = useRef(null);
  const closeButtonRef = useRef(null);
  const expanded = mobile || isOpen;

  const colors = isDark ? {
    bg: "var(--g360-sidebar-bg)",
    border: "var(--g360-sidebar-border)",
    item: "var(--g360-text-menu)",
    active: "var(--g360-brand-text)",
    activeBg: "var(--g360-brand-soft)",
    activeBorder: "var(--g360-brand)",
    muted: "var(--g360-sidebar-group)",
    logout: "var(--g360-logout)",
    toggle: "var(--g360-sidebar-toggle)",
    menuColor: "var(--g360-text)",
  } : {
    bg: "#ffffff",
    border: "#eeeeee",
    item: "#555555",
    active: "#00b894",
    activeBg: "#f0faf8",
    activeBorder: "#00b894",
    muted: "#777777",
    logout: "#e74c3c",
    toggle: "#777777",
    menuColor: "#16302b",
  };

  useEffect(() => {
    const onHashChange = () => {
      setCurrentPage(getCurrentPage());
      setDrawerOpen(false);
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  useEffect(() => {
    if (!drawerOpen) return undefined;
    closeButtonRef.current?.focus();
    const onKey = (event) => { if (event.key === "Escape") setDrawerOpen(false); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [drawerOpen]);

  const closeDrawer = () => {
    setDrawerOpen(false);
    menuButtonRef.current?.focus();
  };

  const handleMenuClick = (item) => {
    if (item.page === "logout") {
      void Promise.resolve(logout()).catch(() => undefined);
      return;
    }
    if (item.page === "volunteers") sessionStorage.removeItem("volunteerActiveView");
    window.location.hash = item.hash;
    if (mobile) {
      setDrawerOpen(false);
      window.scrollTo(0, 0);
    }
  };

  const renderProvinceItem = (item) => {
    const isActive = currentPage === item.page;
    const isLogout = item.page === "logout";
    return (
      <button
        key={item.page}
        type="button"
        aria-current={isActive ? "page" : undefined}
        title={!expanded ? item.label : ""}
        onClick={() => handleMenuClick(item)}
        style={{
          boxSizing: "border-box",
          width: "100%",
          minHeight: mobile ? 48 : 44,
          display: "flex",
          alignItems: "center",
          gap: 12,
          padding: expanded ? "10px 16px" : "10px 18px",
          borderTop: "none",
          borderRight: "none",
          borderBottom: "none",
          borderLeft: isActive ? `3px solid ${colors.activeBorder}` : "3px solid transparent",
          backgroundColor: isActive ? colors.activeBg : "transparent",
          color: isLogout ? colors.logout : (isActive ? colors.active : colors.item),
          cursor: "pointer",
          fontFamily: "inherit",
          fontSize: mobile ? 15 : 14,
          fontWeight: isActive ? 600 : 400,
          textAlign: "left",
          whiteSpace: "nowrap",
        }}
      >
        <MenuIcon name={item.icon} size={20} />
        {expanded && <span>{item.label}</span>}
      </button>
    );
  };

  return (
    <>
      {mobile && (
        <>
          <div className="app-menu" style={{ position: "fixed", zIndex: 91, left: 8, top: 6, display: "flex", alignItems: "center", gap: 6, height: 48 }}>
            <button
              ref={menuButtonRef}
              type="button"
              aria-label="Menüyü aç"
              aria-expanded={drawerOpen}
              onClick={() => setDrawerOpen(true)}
              style={{ display: "grid", placeItems: "center", width: 48, height: 48, padding: 0, border: 0, borderRadius: 8, background: "none", color: colors.menuColor, cursor: "pointer" }}
            >
              <MenuIcon name="list" size={24} />
            </button>
            <img src={logo} alt="Gönüllü 360" style={{ display: "block", width: 104, height: 40, objectFit: "contain", objectPosition: "left center" }} />
          </div>
          {drawerOpen && (
            <div className="app-backdrop" onClick={closeDrawer} style={{ position: "fixed", zIndex: 150, inset: 0, background: "rgb(16 34 30 / .42)" }} />
          )}
        </>
      )}

      <aside
        className={`app-sidebar${drawerOpen ? " is-open" : ""}`}
        aria-label="Ana menü"
        onBlur={(event) => {
          if (mobile && event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setDrawerOpen(false);
        }}
        style={mobile ? {
          position: "fixed",
          zIndex: 160,
          inset: "0 auto 0 0",
          boxSizing: "border-box",
          width: "min(300px, 86vw)",
          minHeight: 0,
          height: "auto",
          display: "flex",
          flexDirection: "column",
          flexShrink: 0,
          overflowY: "auto",
          overflowX: "hidden",
          overscrollBehavior: "contain",
          padding: "12px 0 20px",
          borderRight: `1px solid ${colors.border}`,
          backgroundColor: colors.bg,
          visibility: drawerOpen ? "visible" : "hidden",
          transform: drawerOpen ? "none" : "translateX(-100%)",
          transition: "transform .2s ease-out, visibility .2s",
          boxShadow: drawerOpen ? "0 0 40px rgb(16 34 30 / .25)" : "none",
        } : {
          position: "sticky",
          top: 0,
          alignSelf: "flex-start",
          boxSizing: "border-box",
          width: expanded ? 220 : 64,
          minHeight: "100vh",
          height: "100vh",
          flexShrink: 0,
          display: "flex",
          flexDirection: "column",
          overflowY: "auto",
          overflowX: "hidden",
          scrollbarWidth: "none",
          padding: "18px 0",
          borderRight: `1px solid ${colors.border}`,
          backgroundColor: colors.bg,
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
            <img src={logo} alt="Gönüllü 360" style={{ display: "block", width: 142, height: 54, objectFit: "contain", objectPosition: "left center" }} />
          ) : (
            <img src={logoIcon} alt="Gönüllü 360" style={{ display: "block", width: 42, height: 42, objectFit: "contain" }} />
          )}

          {mobile && (
            <button
              ref={closeButtonRef}
              type="button"
              className="app-sidebar__close"
              aria-label="Menüyü kapat"
              onClick={closeDrawer}
              style={{ display: "grid", placeItems: "center", width: 48, height: 48, padding: 0, border: 0, borderRadius: 8, background: "none", color: colors.menuColor, cursor: "pointer" }}
            >
              <MenuIcon name="close" size={22} />
            </button>
          )}

          {expanded && !mobile && (
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Menüyü daralt"
              title="Menüyü daralt"
              style={{ flexShrink: 0, padding: 4, border: "none", backgroundColor: "transparent", color: colors.toggle, cursor: "pointer", fontSize: 18, lineHeight: 1 }}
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
              style={{ position: "absolute", marginTop: 70, padding: 3, border: "none", backgroundColor: colors.bg, color: colors.toggle, cursor: "pointer", fontSize: 16, lineHeight: 1, borderRadius: 4 }}
            >
              ›
            </button>
          )}
        </div>

        <nav aria-label="Ana menü">
          {PROVINCE_SIDEBAR_SECTIONS.map((group) => (
            <div key={group.title}>
              {expanded && (
                <p
                  style={{
                    margin: "12px 0 4px",
                    padding: "0 16px",
                    color: isDark ? colors.muted : "#777777",
                    fontSize: 11,
                    fontWeight: 600,
                  }}
                >
                  {group.title}
                </p>
              )}
              {group.items.map(renderProvinceItem)}
            </div>
          ))}
        </nav>

        <div
          className="sidebar-logout"
          style={{
            marginTop: "auto",
            paddingTop: 12,
            paddingBottom: 4,
            borderTop: `1px solid ${colors.border}`,
          }}
        >
          {renderProvinceItem(PROVINCE_LOGOUT_ITEM)}
        </div>
      </aside>
    </>
  );
}

export default function Sidebar() {
  const stored = typeof getStoredUser === "function" ? getStoredUser() : null;
  if (normalizedPanelRole(stored?.role) === "IL_SORUMLUSU") return <ProvinceSidebar />;
  return <LegacySidebar />;
}
