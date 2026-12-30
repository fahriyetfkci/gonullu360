import React, { useEffect, useRef, useState } from 'react';
import { getNotifications, getStoredUser, logout, markAllNotificationsRead, markNotificationRead } from '../services/api';
import { useTheme } from '../features/theme/ThemeProvider';
import MenuIcon from './MenuIcon';

function LegacyNavbar({ user, notifications }) {
  const { theme, toggleTheme, scopeEnabled } = useTheme();
  const [showNotifications, setShowNotifications] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [managerNotifications, setManagerNotifications] = useState(notifications || []);
  const [unreadNotifications, setUnreadNotifications] = useState(
    () => (notifications || []).filter((notification) => notification.read === 0).length
  );
  // Sunucunun verdiği gerçek okunmamış sayısı (listede yalnızca son 20 bildirim gelir).
  const [serverUnread, setServerUnread] = useState(null);
  const [notificationError, setNotificationError] = useState('');
  const [notificationRefreshKey, setNotificationRefreshKey] = useState(0);
  const [markingAllRead, setMarkingAllRead] = useState(false);
  const [markAllError, setMarkAllError] = useState('');
  const profileTriggerRef = useRef(null);
  const profileMenuRef = useRef(null);
  const notificationTriggerRef = useRef(null);
  const notificationMenuRef = useRef(null);

  useEffect(() => {
    if (notifications) {
      setManagerNotifications(notifications);
      setUnreadNotifications(notifications.filter((notification) => notification.read === 0).length);
      setServerUnread(null);
      setNotificationError('');
      return;
    }

    let active = true;
    // Yeni istek başlarken önceki sunucu sayacı kullanılmasın.
    setServerUnread(null);
    setNotificationError('');
    getNotifications()
      .then((result) => {
        if (!active) return;
        const items = result?.notifications || [];
        setManagerNotifications(items);
        setUnreadNotifications(
          typeof result?.unreadCount === 'number'
            ? result.unreadCount
            : items.filter((notification) => notification.read === 0).length
        );
        if (typeof result?.unreadCount === 'number') setServerUnread(result.unreadCount);
      })
      .catch(() => {
        if (!active) return;
        setManagerNotifications([]);
        setUnreadNotifications(0);
        setNotificationError('Bildirimler yüklenemedi.');
      });

    return () => { active = false; };
  }, [notifications, notificationRefreshKey]);

  useEffect(() => {
    if (!showProfileMenu && !showNotifications) return undefined;

    const closeOpenMenus = (event) => {
      const target = event.target;
      const insideProfile = profileTriggerRef.current?.contains(target) || profileMenuRef.current?.contains(target);
      const insideNotifications = notificationTriggerRef.current?.contains(target) || notificationMenuRef.current?.contains(target);

      if (showProfileMenu && !insideProfile) setShowProfileMenu(false);
      if (showNotifications && !insideNotifications) setShowNotifications(false);
    };

    document.addEventListener('mousedown', closeOpenMenus);
    return () => document.removeEventListener('mousedown', closeOpenMenus);
  }, [showProfileMenu, showNotifications]);

  const safeNotifications = managerNotifications;

  // Sunucu sayısı varsa onu kullan; yoksa listedeki yerel sayıya düş.
  const unreadCount = serverUnread ?? unreadNotifications;

  const formatNotificationDate = (value) => {
    if (!value) return '';
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? String(value)
      : date.toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  };
  const displayedUser = user || getStoredUser() || { name: 'Kullanıcı', role: '', photo: null };
  const normalizedRole = String(displayedUser.role || '').trim().toUpperCase();
  const isAdmin = normalizedRole === 'ADMIN' || normalizedRole === 'YÖNETİCİ';
  const isProvinceManager = normalizedRole === 'IL_SORUMLUSU' || normalizedRole === 'İL SORUMLUSU';
  const displayedRole = isAdmin ? 'Yönetici' : isProvinceManager ? 'İl Sorumlusu' : displayedUser.role;
  const isManager = isAdmin || isProvinceManager;
  // Fotoğraf yoksa İl Sorumlusu için adın baş harfleri gösterilir; ADMIN görünümü korunur.
  const initialsOf = (value) => String(value || '').trim().split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toLocaleUpperCase('tr-TR');
  const profileMenuItems = isAdmin
    ? [
        { label: 'Profilim', icon: '👤' },
        { label: 'Ayarlar', icon: '⚙️' },
        { label: 'Çıkış Yap', icon: '🚪', color: 'var(--g360-logout)' },
      ]
    : isProvinceManager
      ? [
          { label: 'Profilim', icon: '👤' },
          { label: 'Güvenlik', icon: '🛡️' },
          { label: 'Çıkış Yap', icon: '🚪', color: 'var(--g360-logout)' },
        ]
      : [{ label: 'Çıkış Yap', icon: '🚪', color: 'var(--g360-logout)' }];

  const handleProfileClick = () => {
    setShowProfileMenu((previous) => !previous);
    setShowNotifications(false);
  };

  const handleNotificationsClick = () => {
    setShowNotifications((previous) => !previous);
    setShowProfileMenu(false);
  };

  const handleNotificationClick = async (notification) => {
    if (notification.read === 0) {
      try {
        await markNotificationRead(notification.id);
        setManagerNotifications((current) => current.map((item) => (
          item.id === notification.id ? { ...item, read: 1 } : item
        )));
        setUnreadNotifications((count) => Math.max(0, count - 1));
        setServerUnread((count) => (count === null ? null : Math.max(0, count - 1)));
      } catch {
        // Backend yalnızca oturumdaki yöneticinin kendi bildirimini günceller.
      }
    }

    setShowNotifications(false);

    const eventId = notification.eventId ?? notification.event_id;
    const formId = notification.formId ?? notification.form_id;

    if (eventId) {
      window.location.hash = `events/${eventId}`;
    } else if (formId && isAdmin) {
      // Form yanıtları yalnızca ADMIN yetkisindedir; IL bu bildirimi almaz.
      window.location.hash = `forms/responses/${formId}`;
    }
  };

  const handleMarkAllRead = async () => {
    if (markingAllRead || unreadCount === 0) return;
    setMarkingAllRead(true);
    setMarkAllError('');
    try {
      await markAllNotificationsRead();
      setManagerNotifications((current) => current.map((item) => ({ ...item, read: 1 })));
      setUnreadNotifications(0);
      setServerUnread(0);
    } catch (error) {
      const serverError = error?.response?.data?.error;
      setMarkAllError(
        typeof serverError === 'string'
          ? serverError
          : serverError?.message || 'Bildirimler okundu olarak işaretlenemedi.'
      );
    } finally {
      setMarkingAllRead(false);
    }
  };

  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'flex-end',
        alignItems: 'center',
        gap: 18,
        padding: '6px 24px',
        minHeight: 46,
        backgroundColor: 'var(--g360-surface)',
        borderBottom: '1px solid var(--g360-nav-border)',
        position: 'sticky',
        top: 0,
        zIndex: 100,
        boxShadow: 'var(--g360-nav-shadow)',
      }}
    >
      {/* Tema değiştirici: üst bardaki ilk öğe */}
      {scopeEnabled && (
        <button
          type="button"
          className="g360-theme-toggle"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Açık moda geç' : 'Karanlık moda geç'}
          title={theme === 'dark' ? 'Açık moda geç' : 'Karanlık moda geç'}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 36,
            height: 36,
            padding: 6,
            border: 'none',
            borderRadius: 8,
            backgroundColor: 'transparent',
            color: 'var(--g360-text-muted)',
            cursor: 'pointer',
            fontSize: 18,
            lineHeight: 1,
            flexShrink: 0,
          }}
          onMouseEnter={(event) => {
            event.currentTarget.style.backgroundColor = 'var(--g360-bg-hover)';
          }}
          onMouseLeave={(event) => {
            event.currentTarget.style.backgroundColor = 'transparent';
          }}
        >
          <span aria-hidden="true">{theme === 'dark' ? '☀️' : '🌙'}</span>
        </button>
      )}

      {/* Bildirim ikonu profil alanından önce */}
      {isManager && <div
        ref={notificationTriggerRef}
        style={{
          position: 'relative',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          padding: 6,
          borderRadius: 8,
          backgroundColor: showNotifications
            ? 'var(--g360-bg-subtle)'
            : 'transparent',
        }}
        onClick={handleNotificationsClick}
      >
        <span style={{ fontSize: 21 }}>🔔</span>

        {unreadCount > 0 && (
          <span
            style={{
              position: 'absolute',
              top: -3,
              right: -3,
              backgroundColor: 'var(--g360-logout)',
              color: 'var(--g360-on-danger)',
              borderRadius: '50%',
              minWidth: 16,
              height: 16,
              padding: '0 3px',
              fontSize: 10,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              border: '2px solid var(--g360-nav-bg)',
            }}
          >
            {unreadCount}
          </span>
        )}
      </div>}

      {/* Profil alanı */}
      <div
        ref={profileTriggerRef}
        onClick={handleProfileClick}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          cursor: 'pointer',
          padding: '5px 8px',
          borderRadius: 8,
          backgroundColor: showProfileMenu
            ? 'var(--g360-bg-subtle)'
            : 'transparent',
        }}
      >
        {/* Profil fotoğrafı veya varsayılan ikon */}
        <div
          style={{
            width: 38,
            height: 38,
            borderRadius: '50%',
            backgroundColor: 'var(--g360-avatar-bg)',
            overflow: 'hidden',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            border: '1px solid var(--g360-avatar-border)',
            flexShrink: 0,
          }}
        >
          {displayedUser.photo ? (
            <img
              src={displayedUser.photo}
              alt="Profil"
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
              }}
            />
          ) : isProvinceManager ? (
            <span
              style={{
                fontSize: 14,
                fontWeight: 700,
                color: 'var(--g360-brand-text)',
                letterSpacing: '.02em',
              }}
            >
              {initialsOf(displayedUser.name)}
            </span>
          ) : (
            <span
              style={{
                fontSize: 20,
                color: 'var(--g360-icon-muted)',
              }}
            >
              👤
            </span>
          )}
        </div>

        {/* Kullanıcı adı ve rol */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            lineHeight: 1.2,
          }}
        >
          <span
            style={{
              fontWeight: 600,
              color: 'var(--g360-text-strong)',
              fontSize: 14,
            }}
          >
            {displayedUser.name}
          </span>

          <span
            style={{
              color: 'var(--g360-text-muted-2)',
              fontSize: 11,
              marginTop: 3,
            }}
          >
            {displayedRole}
          </span>
        </div>

        {/* Açılır ok */}
        <span
          style={{
            fontSize: 12,
            color: 'var(--g360-icon-muted)',
            marginLeft: 2,
            transform: showProfileMenu
              ? 'rotate(180deg)'
              : 'rotate(0deg)',
            transition: 'transform 0.2s ease',
          }}
        >
          ▼
        </span>
      </div>

      {/* Profil menüsü */}
      {showProfileMenu && (
        <div
          ref={profileMenuRef}
          style={{
            position: 'absolute',
            top: 58,
            right: 24,
            width: 190,
            backgroundColor: 'var(--g360-surface)',
            border: '1px solid var(--g360-nav-border)',
            borderRadius: 10,
            boxShadow: 'var(--g360-menu-shadow)',
            zIndex: 110,
            overflow: 'hidden',
          }}
        >
          {/* Menü üst bilgisi */}
          <div
            style={{
              padding: '12px 14px',
              borderBottom: '1px solid var(--g360-divider)',
            }}
          >
            <p
              style={{
                margin: 0,
                fontSize: 13,
                fontWeight: 600,
                color: 'var(--g360-text-strong)',
              }}
            >
              {displayedUser.name}
            </p>

            <span
              style={{
                fontSize: 11,
                color: 'var(--g360-text-muted-2)',
              }}
            >
              {displayedRole}
            </span>
          </div>

          {profileMenuItems.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => {
                if (item.label === 'Çıkış Yap') logout();
                if (item.label === 'Profilim') window.location.hash = 'settings/profile-edit';
                if (item.label === 'Ayarlar') window.location.hash = 'settings';
                if (item.label === 'Güvenlik') window.location.hash = 'security';
                setShowProfileMenu(false);
              }}
              style={{
                width: '100%',
                border: 'none',
                backgroundColor: 'var(--g360-surface)',
                padding: '10px 14px',
                display: 'flex',
                alignItems: 'center',
                gap: 9,
                textAlign: 'left',
                fontSize: 13,
                color: item.color || 'var(--g360-text-menu)',
                cursor: 'pointer',
              }}
              onMouseEnter={(event) => {
                event.currentTarget.style.backgroundColor =
                  'var(--g360-menu-hover)';
              }}
              onMouseLeave={(event) => {
                event.currentTarget.style.backgroundColor =
                  'var(--g360-surface)';
              }}
            >
              <span>{item.icon}</span>
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      )}

      {/* Bildirim kutusu */}
      {isManager && showNotifications && (
        <div
          ref={notificationMenuRef}
          style={{
            position: 'absolute',
            top: 58,
            right: 110,
            backgroundColor: 'var(--g360-surface)',
            border: '1px solid var(--g360-nav-border)',
            borderRadius: 10,
            width: 320,
            maxHeight: 400,
            overflowY: 'auto',
            zIndex: 100,
            boxShadow: 'var(--g360-menu-shadow)',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              padding: '10px 12px 10px 16px',
              borderBottom: '1px solid var(--g360-divider)',
            }}
          >
            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--g360-text-strong)' }}>Bildirimler</span>
            <button
              type="button"
              onClick={handleMarkAllRead}
              disabled={unreadCount === 0 || markingAllRead}
              aria-label="Tümünü okundu say"
              style={{
                padding: '5px 9px',
                border: '1px solid var(--g360-border-input)',
                borderRadius: 8,
                backgroundColor: 'var(--g360-surface)',
                color: 'var(--g360-brand-text)',
                fontFamily: 'inherit',
                fontSize: 11.5,
                fontWeight: 600,
                cursor: unreadCount === 0 || markingAllRead ? 'default' : 'pointer',
                opacity: unreadCount === 0 || markingAllRead ? 0.55 : 1,
                whiteSpace: 'nowrap',
              }}
            >
              {markingAllRead ? 'İşaretleniyor…' : 'Tümünü okundu say'}
            </button>
          </div>
          {markAllError && (
            <div
              role="alert"
              style={{
                padding: '10px 16px',
                borderBottom: '1px solid var(--g360-divider)',
                backgroundColor: 'var(--g360-danger-soft)',
                color: 'var(--g360-danger-text)',
                fontSize: 12,
                lineHeight: 1.4,
              }}
            >
              {markAllError}
            </div>
          )}

          {notificationError ? (
            <div
              role="alert"
              style={{
                padding: 20,
                color: 'var(--g360-danger-text)',
                fontSize: 13,
                textAlign: 'center',
              }}
            >
              <div>{notificationError}</div>
              <button
                type="button"
                onClick={() => setNotificationRefreshKey((value) => value + 1)}
                style={{
                  marginTop: 8,
                  padding: '6px 12px',
                  border: '1px solid var(--g360-danger-border)',
                  borderRadius: 8,
                  background: 'var(--g360-surface)',
                  color: 'var(--g360-danger-text)',
                  fontFamily: 'inherit',
                  fontSize: 12,
                  cursor: 'pointer',
                }}
              >
                Tekrar Dene
              </button>
            </div>
          ) : safeNotifications.length === 0 ? (
            <div
              style={{
                padding: 20,
                color: 'var(--g360-icon-muted)',
                fontSize: 13,
                textAlign: 'center',
              }}
            >
              Bildirim yok
            </div>
          ) : (
            safeNotifications.map((notification) => (
              <div
                key={notification.id}
                onClick={() => handleNotificationClick(notification)}
                style={{
                  cursor: notification.read === 0 ? 'pointer' : 'default',
                  padding: '12px 16px',
                  borderBottom: '1px solid var(--g360-divider)',
                  backgroundColor:
                    notification.read === 0
                      ? 'var(--g360-notification-unread-bg)'
                      : 'var(--g360-surface)',
                }}
              >
                <p
                  style={{
                    margin: 0,
                    fontSize: 13,
                    color: 'var(--g360-text-strong)',
                  }}
                >
                  {notification.message ||
                    notification.title}
                </p>

                <span
                  style={{
                    fontSize: 11,
                    color: 'var(--g360-notification-date)',
                  }}
                >
                  {formatNotificationDate(notification.created_at)}
                </span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

function useMediaQuery(query) {
  const [matches, setMatches] = useState(() => Boolean(window.matchMedia?.(query)?.matches));
  useEffect(() => {
    const media = window.matchMedia?.(query);
    if (!media) return undefined;
    const update = () => setMatches(media.matches);
    media.addEventListener?.("change", update);
    media.addListener?.(update);
    return () => {
      media.removeEventListener?.("change", update);
      media.removeListener?.(update);
    };
  }, [query]);
  return matches;
}

/* STK Başkanı panelinin gerçek üst barı: IL_SORUMLUSU için aynı Navbar düzeni. */
function ProvinceNavbar({ user, notifications }) {
  const { theme, toggleTheme, scopeEnabled, effectiveTheme } = useTheme();
  const mobile = useMediaQuery("(max-width: 900px)");
  const narrow = useMediaQuery("(max-width: 600px)");
  const isDark = effectiveTheme === "dark";
  const [showNotifications, setShowNotifications] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [managerNotifications, setManagerNotifications] = useState(notifications || []);
  const [unreadNotifications, setUnreadNotifications] = useState(
    () => (notifications || []).filter((notification) => notification.read === 0).length
  );
  const [serverUnread, setServerUnread] = useState(null);
  const [notificationError, setNotificationError] = useState("");
  const [notificationRefreshKey, setNotificationRefreshKey] = useState(0);
  const [markingAllRead, setMarkingAllRead] = useState(false);
  const [markAllError, setMarkAllError] = useState("");
  const profileTriggerRef = useRef(null);
  const profileMenuRef = useRef(null);
  const notificationTriggerRef = useRef(null);
  const notificationMenuRef = useRef(null);

  useEffect(() => {
    if (notifications) {
      setManagerNotifications(notifications);
      setUnreadNotifications(notifications.filter((notification) => notification.read === 0).length);
      setServerUnread(null);
      setNotificationError("");
      return;
    }
    let active = true;
    setServerUnread(null);
    setNotificationError("");
    getNotifications()
      .then((result) => {
        if (!active) return;
        const items = result?.notifications || [];
        setManagerNotifications(items);
        setUnreadNotifications(
          typeof result?.unreadCount === "number"
            ? result.unreadCount
            : items.filter((notification) => notification.read === 0).length
        );
        if (typeof result?.unreadCount === "number") setServerUnread(result.unreadCount);
      })
      .catch(() => {
        if (!active) return;
        setManagerNotifications([]);
        setUnreadNotifications(0);
        setNotificationError("Bildirimler yüklenemedi.");
      });
    return () => { active = false; };
  }, [notifications, notificationRefreshKey]);

  useEffect(() => {
    if (!showProfileMenu && !showNotifications) return undefined;
    const closeOpenMenus = (event) => {
      const target = event.target;
      const insideProfile = profileTriggerRef.current?.contains(target) || profileMenuRef.current?.contains(target);
      const insideNotifications = notificationTriggerRef.current?.contains(target) || notificationMenuRef.current?.contains(target);
      if (showProfileMenu && !insideProfile) setShowProfileMenu(false);
      if (showNotifications && !insideNotifications) setShowNotifications(false);
    };
    document.addEventListener("mousedown", closeOpenMenus);
    return () => document.removeEventListener("mousedown", closeOpenMenus);
  }, [showProfileMenu, showNotifications]);

  const unreadCount = serverUnread ?? unreadNotifications;
  const formatNotificationDate = (value) => {
    if (!value) return "";
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? String(value)
      : date.toLocaleString("tr-TR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  };
  const displayedUser = user || getStoredUser() || { name: "Kullanıcı", role: "", photo: null };
  const normalizedRole = String(displayedUser.role || "").trim().toUpperCase();
  const displayedRole = normalizedRole === "IL_SORUMLUSU" || normalizedRole === "İL SORUMLUSU" ? "İl Sorumlusu" : displayedUser.role;
  const profileMenuItems = [
    { label: "Profilim", icon: "user" },
    { label: "Güvenlik", icon: "shield" },
    { label: "Çıkış Yap", icon: "logout", color: "var(--g360-logout)" },
  ];

  const colors = isDark ? {
    bg: "var(--g360-surface)",
    border: "var(--g360-nav-border)",
    name: "var(--g360-text-strong)",
    role: "var(--g360-text-muted-2)",
    icon: "var(--g360-text-muted)",
    avatarBg: "var(--g360-avatar-bg)",
    avatarText: "var(--g360-brand-text)",
    hover: "var(--g360-bg-subtle)",
    dropdownBg: "var(--g360-surface)",
    dropdownBorder: "var(--g360-nav-border)",
    divider: "var(--g360-divider)",
    unread: "var(--g360-notification-unread-bg)",
    menuText: "var(--g360-text-menu)",
    cardText: "var(--g360-text-strong)",
    date: "var(--g360-notification-date)",
  } : {
    bg: "#ffffff",
    border: "#eeeeee",
    name: "#333333",
    role: "#999999",
    icon: "#444444",
    avatarBg: "#e3f0ed",
    avatarText: "#085a51",
    hover: "#f5f7f7",
    dropdownBg: "#ffffff",
    dropdownBorder: "#eeeeee",
    divider: "#f0f0f0",
    unread: "#f0faf8",
    menuText: "#555555",
    cardText: "#333333",
    date: "#aaaaaa",
  };

  const handleProfileClick = () => {
    setShowProfileMenu((previous) => !previous);
    setShowNotifications(false);
  };

  const handleNotificationsClick = () => {
    setShowNotifications((previous) => !previous);
    setShowProfileMenu(false);
  };

  const handleNotificationClick = async (notification) => {
    if (notification.read === 0) {
      try {
        await markNotificationRead(notification.id);
        setManagerNotifications((current) => current.map((item) => (
          item.id === notification.id ? { ...item, read: 1 } : item
        )));
        setUnreadNotifications((count) => Math.max(0, count - 1));
        setServerUnread((count) => (count === null ? null : Math.max(0, count - 1)));
      } catch {
        // Backend yalnızca oturumdaki yöneticinin kendi bildirimini günceller.
      }
    }
    setShowNotifications(false);
    const eventId = notification.eventId ?? notification.event_id;
    if (eventId) window.location.hash = `events/${eventId}`;
  };

  const handleMarkAllRead = async () => {
    if (markingAllRead || unreadCount === 0) return;
    setMarkingAllRead(true);
    setMarkAllError("");
    try {
      await markAllNotificationsRead();
      setManagerNotifications((current) => current.map((item) => ({ ...item, read: 1 })));
      setUnreadNotifications(0);
      setServerUnread(0);
    } catch (error) {
      const serverError = error?.response?.data?.error;
      setMarkAllError(
        typeof serverError === "string"
          ? serverError
          : serverError?.message || "Bildirimler okundu olarak işaretlenemedi."
      );
    } finally {
      setMarkingAllRead(false);
    }
  };

  const smartNotifications = managerNotifications;

  return (
    <div
      className="app-topbar"
      style={mobile ? {
        position: "sticky",
        zIndex: 90,
        top: 0,
        boxSizing: "border-box",
        height: 60,
        minHeight: 60,
        display: "flex",
        justifyContent: "flex-end",
        alignItems: "center",
        gap: 6,
        padding: "0 12px",
        backgroundColor: colors.bg,
        borderBottom: `1px solid ${colors.border}`,
      } : {
        position: "relative",
        display: "flex",
        justifyContent: "flex-end",
        alignItems: "center",
        gap: 18,
        padding: "10px 24px",
        minHeight: 52,
        backgroundColor: colors.bg,
        borderBottom: `1px solid ${colors.border}`,
      }}
    >
      {scopeEnabled && (
        <button
          type="button"
          className="g360-theme-toggle"
          aria-label={theme === "dark" ? "Açık moda geç" : "Karanlık moda geç"}
          title={theme === "dark" ? "Açık moda geç" : "Karanlık moda geç"}
          onClick={toggleTheme}
          style={{
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 8,
            border: 0,
            color: colors.icon,
            borderRadius: 8,
            backgroundColor: "transparent",
          }}
        >
          <MenuIcon name={theme === "dark" ? "sun" : "moon"} size={26} />
        </button>
      )}

      <button
        ref={notificationTriggerRef}
        type="button"
        aria-label={unreadCount > 0 ? `Bildirimler, ${unreadCount} okunmamış` : "Bildirimler"}
        aria-expanded={showNotifications}
        onClick={handleNotificationsClick}
        style={{
          position: "relative",
          cursor: "pointer",
          display: "flex",
          alignItems: "center",
          padding: 8,
          border: 0,
          color: colors.icon,
          borderRadius: 8,
          backgroundColor: showNotifications ? colors.hover : "transparent",
        }}
      >
        <MenuIcon name="bellFilled" size={22} />
        {unreadCount > 0 && (
          <span
            style={{
              position: "absolute",
              top: -3,
              right: -3,
              backgroundColor: "#e74c3c",
              color: "#fff",
              borderRadius: "50%",
              minWidth: 16,
              height: 16,
              padding: "0 3px",
              fontSize: 10,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              border: `2px solid ${colors.bg}`,
            }}
          >
            {unreadCount}
          </span>
        )}
      </button>

      <button
        ref={profileTriggerRef}
        type="button"
        aria-label={`Hesap menüsü, ${displayedUser.name}`}
        aria-expanded={showProfileMenu}
        onClick={handleProfileClick}
        style={{
          border: 0,
          font: "inherit",
          textAlign: "left",
          display: "flex",
          alignItems: "center",
          gap: 10,
          cursor: "pointer",
          padding: "5px 8px",
          borderRadius: 8,
          backgroundColor: showProfileMenu ? colors.hover : "transparent",
        }}
      >
        <div
          style={{
            width: 40,
            height: 40,
            borderRadius: "50%",
            backgroundColor: colors.avatarBg,
            color: colors.avatarText,
            overflow: "hidden",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          {displayedUser.photo ? (
            <img src={displayedUser.photo} alt="Profil" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
          ) : (
            <MenuIcon name="user" size={22} />
          )}
        </div>

        <div
          className="app-topbar__name"
          style={{
            display: narrow ? "none" : "flex",
            flexDirection: "column",
            lineHeight: 1.2,
          }}
        >
          <span style={{ fontWeight: 600, color: colors.name, fontSize: 14 }}>{displayedUser.name}</span>
          <span style={{ color: colors.role, fontSize: 11, marginTop: 3 }}>{displayedRole}</span>
        </div>

        <span
          style={{
            display: "flex",
            color: colors.role,
            marginLeft: 2,
            transform: showProfileMenu ? "rotate(180deg)" : "rotate(0deg)",
            transition: "transform 0.2s ease",
          }}
        >
          <MenuIcon name="chevronDown" size={16} />
        </span>
      </button>

      {showProfileMenu && (
        <div
          ref={profileMenuRef}
          style={{
            position: "absolute",
            top: mobile ? 58 : 60,
            right: 16,
            width: 190,
            backgroundColor: colors.dropdownBg,
            border: `1px solid ${colors.dropdownBorder}`,
            borderRadius: 10,
            boxShadow: "0 6px 18px rgba(0,0,0,0.12)",
            zIndex: 110,
            overflow: "hidden",
          }}
        >
          <div style={{ padding: "12px 14px", borderBottom: `1px solid ${colors.divider}` }}>
            <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: colors.cardText }}>{displayedUser.name}</p>
            <span style={{ fontSize: 11, color: colors.role }}>{displayedRole}</span>
          </div>
          {profileMenuItems.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => {
                if (item.label === "Çıkış Yap") logout();
                if (item.label === "Profilim") window.location.hash = "settings/profile-edit";
                if (item.label === "Güvenlik") window.location.hash = "security";
                setShowProfileMenu(false);
              }}
              style={{
                width: "100%",
                border: "none",
                backgroundColor: colors.dropdownBg,
                padding: "10px 14px",
                display: "flex",
                alignItems: "center",
                gap: 9,
                textAlign: "left",
                fontSize: 13,
                color: item.color || colors.menuText,
                cursor: "pointer",
              }}
            >
              <MenuIcon name={item.icon} size={17} />
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      )}

      {showNotifications && (
        <div
          ref={notificationMenuRef}
          style={{
            position: "absolute",
            top: mobile ? 58 : 60,
            right: 16,
            backgroundColor: colors.dropdownBg,
            border: `1px solid ${colors.dropdownBorder}`,
            borderRadius: 10,
            width: "min(320px, calc(100vw - 32px))",
            maxHeight: 400,
            overflowY: "auto",
            zIndex: 100,
            boxShadow: "0 6px 18px rgba(0,0,0,0.12)",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
              padding: "10px 12px 10px 16px",
              borderBottom: `1px solid ${colors.divider}`,
              fontSize: 13,
              fontWeight: 600,
              color: colors.cardText,
            }}
          >
            <span>Bildirimler</span>
            <button
              type="button"
              onClick={handleMarkAllRead}
              disabled={unreadCount === 0 || markingAllRead}
              aria-label="Tümünü okundu say"
              style={{
                padding: "5px 9px",
                border: `1px solid ${colors.dropdownBorder}`,
                borderRadius: 8,
                backgroundColor: colors.dropdownBg,
                color: colors.avatarText,
                fontFamily: "inherit",
                fontSize: 11.5,
                fontWeight: 600,
                cursor: unreadCount === 0 || markingAllRead ? "default" : "pointer",
                opacity: unreadCount === 0 || markingAllRead ? 0.55 : 1,
                whiteSpace: "nowrap",
              }}
            >
              {markingAllRead ? "İşaretleniyor…" : "Tümünü okundu say"}
            </button>
          </div>
          {markAllError && (
            <div role="alert" style={{ padding: "10px 16px", borderBottom: `1px solid ${colors.divider}`, backgroundColor: "var(--g360-danger-soft)", color: "var(--g360-danger-text)", fontSize: 12, lineHeight: 1.4 }}>
              {markAllError}
            </div>
          )}
          {notificationError ? (
            <div role="alert" style={{ padding: 20, color: "var(--g360-danger-text)", fontSize: 13, textAlign: "center" }}>
              <div>{notificationError}</div>
              <button
                type="button"
                onClick={() => setNotificationRefreshKey((value) => value + 1)}
                style={{ marginTop: 8, padding: "6px 12px", border: "1px solid var(--g360-danger-border)", borderRadius: 8, background: colors.dropdownBg, color: "var(--g360-danger-text)", fontFamily: "inherit", fontSize: 12, cursor: "pointer" }}
              >
                Tekrar Dene
              </button>
            </div>
          ) : smartNotifications.length === 0 ? (
            <div style={{ padding: 20, color: colors.role, fontSize: 13, textAlign: "center" }}>Bildirim yok</div>
          ) : (
            smartNotifications.map((notification) => (
              <div
                key={notification.id}
                onClick={() => handleNotificationClick(notification)}
                style={{
                  cursor: notification.read === 0 ? "pointer" : "default",
                  padding: "12px 16px",
                  borderBottom: `1px solid ${colors.divider}`,
                  backgroundColor: notification.read === 0 ? colors.unread : colors.dropdownBg,
                }}
              >
                <p style={{ margin: 0, fontSize: 13, color: colors.cardText }}>{notification.message || notification.title}</p>
                <span style={{ fontSize: 11, color: colors.date }}>{formatNotificationDate(notification.created_at)}</span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

export default function Navbar(props) {
  const stored = props.user || (typeof getStoredUser === "function" ? getStoredUser() : null);
  const role = String(stored?.role || "").trim().toUpperCase();
  if (role === "IL_SORUMLUSU" || role === "İL SORUMLUSU") return <ProvinceNavbar {...props} />;
  return <LegacyNavbar {...props} />;
}
