import React, { useEffect, useState } from "react";
import logo from "../assets/gonullu360-logo.png";
import logoIcon from "../assets/logo-icon.png";
import { countApplications, logout } from "../services/api";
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
      { icon: "logout", label: "Çıkış", page: "logout", color: "#b42318" },
    ],
  },
];

const PENDING_CACHE_KEY = "gonullu360.sidebar.pending-applications";

const getCurrentPage = () => {
  const pageFromHash = window.location.hash.replace("#", "");

  if (pageFromHash === "volunteers/map") return "volunteers-map";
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

export default function Sidebar() {
  const [isOpen, setIsOpen] = useState(true);
  const [currentPage, setCurrentPage] = useState(getCurrentPage());
  const [dataEntryOpen, setDataEntryOpen] = useState(() => getCurrentPage().startsWith("data-entry"));
  const pendingApplications = usePendingApplicationCount();

  useEffect(() => {
    const handleHashChange = () => {
      const next = getCurrentPage();
      setCurrentPage(next);
      if (next.startsWith("data-entry")) setDataEntryOpen(true);
    };

    window.addEventListener("hashchange", handleHashChange);

    return () => {
      window.removeEventListener("hashchange", handleHashChange);
    };
  }, []);

  const handleMenuClick = (item) => {
    if (item.page === "logout") {
      logout();
      return;
    }

    if (item.children) {
      if (!isOpen) {
        window.location.hash = item.children[0].hash;
        return;
      }
      setDataEntryOpen((value) => !value);
      return;
    }

    if (item.hash) {
      // Menüden "Gönüllü Listesi" seçildiğinde liste görünümüyle açılır.
      if (item.page === "volunteers") sessionStorage.removeItem("volunteerActiveView");
      window.location.hash = item.hash;
      return;
    }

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
        title={!isOpen ? item.label : ""}
        onClick={() => handleMenuClick(item)}
        aria-expanded={item.children ? dataEntryOpen : undefined}
        style={{
          boxSizing: "border-box",
          width: isOpen ? "calc(100% - 20px)" : "calc(100% - 16px)",
          margin: isOpen ? "1px 10px" : "1px 8px",
          minHeight: nested ? 34 : 38,
          display: "flex",
          alignItems: "center",
          justifyContent: isOpen ? "flex-start" : "center",
          gap: 11,
          padding: isOpen ? (nested ? "7px 12px 7px 38px" : "8px 12px") : "9px 0",
          border: "none",
          borderRadius: 8,
          backgroundColor: isActive ? "#e3f4f1" : "transparent",
          color: isActive || isGroupActive ? "#0f8f7a" : (item.color || "#4b5563"),
          cursor: "pointer",
          fontFamily: "inherit",
          fontSize: nested ? 13 : 13.5,
          fontWeight: isActive ? 600 : 450,
          textAlign: "left",
          whiteSpace: "nowrap",
          transition: "background-color 0.15s ease",
        }}
        onMouseEnter={(event) => {
          if (!isActive) event.currentTarget.style.backgroundColor = "#f4f7f7";
        }}
        onMouseLeave={(event) => {
          if (!isActive) event.currentTarget.style.backgroundColor = "transparent";
        }}
      >
        <MenuIcon name={item.icon} size={nested ? 15 : 17} />

        {isOpen && <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis" }}>{item.label}</span>}

        {isOpen && badgeValue > 0 && (
          <span
            style={{
              minWidth: 22,
              height: 18,
              padding: "0 6px",
              boxSizing: "border-box",
              borderRadius: 10,
              backgroundColor: "#84cc16",
              color: "#1a2e05",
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

        {isOpen && item.children && (
          <MenuIcon
            name="chevronDown"
            size={14}
            style={{ transform: dataEntryOpen ? "rotate(180deg)" : "none", transition: "transform 0.2s ease", color: "#9ca3af" }}
          />
        )}
      </button>
    );
  };

  return (
    <>
    <div
      aria-hidden="true"
      style={{
        width: isOpen ? 220 : 64,
        minWidth: isOpen ? 220 : 64,
        flexShrink: 0,
        transition: "width 0.3s ease, min-width 0.3s ease",
      }}
    />
    <aside
      style={{
        width: isOpen ? 220 : 64,
        height: "100vh",
        flexShrink: 0,
        display: "flex",
        flexDirection: "column",
        overflowX: "hidden",
        overflowY: "auto",
        padding: "18px 0",
        borderRight: "1px solid #eeeeee",
        backgroundColor: "#ffffff",
        transition: "width 0.3s ease",
        position: "fixed",
        top: 0,
        bottom: 0,
        left: 0,
        boxSizing: "border-box",
        zIndex: 120,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: isOpen ? "space-between" : "center",
          minWidth: 0,
          minHeight: 54,
          marginBottom: 14,
          padding: isOpen ? "0 12px 0 14px" : "0",
          whiteSpace: "nowrap",
        }}
      >
        {isOpen ? (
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

        {isOpen && (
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

        {!isOpen && (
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

      <nav aria-label="Ana menü" style={{ paddingBottom: 12 }}>
        {menuGroups.map((group, groupIndex) => (
          <div key={group.title} style={{ marginTop: groupIndex === 0 ? 0 : 14 }}>
            {isOpen ? (
              <p
                style={{
                  margin: "0 0 5px",
                  padding: "0 22px",
                  color: "#9ca3af",
                  fontSize: 10.5,
                  fontWeight: 600,
                  letterSpacing: "0.08em",
                }}
              >
                {group.title}
              </p>
            ) : (
              groupIndex > 0 && <div style={{ height: 1, margin: "0 14px 10px", backgroundColor: "#f0f0f0" }} />
            )}

            {group.items.map((item) => (
              <React.Fragment key={item.page}>
                {renderItem(item)}
                {item.children && isOpen && dataEntryOpen && item.children.map((child) => renderItem(child, true))}
              </React.Fragment>
            ))}
          </div>
        ))}
      </nav>
    </aside>
    </>
  );
}
