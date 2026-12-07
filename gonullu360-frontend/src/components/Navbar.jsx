import React, { useEffect, useRef, useState } from 'react';
import { getNotifications, getStoredUser, logout, markNotificationRead } from '../services/api';

export default function Navbar({ user, notifications }) {
  const [showNotifications, setShowNotifications] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [managerNotifications, setManagerNotifications] = useState(notifications || []);
  const [unreadNotifications, setUnreadNotifications] = useState(
    () => (notifications || []).filter((notification) => notification.read === 0).length
  );
  // Sunucunun verdiği gerçek okunmamış sayısı (listede yalnızca son 20 bildirim gelir).
  const [serverUnread, setServerUnread] = useState(null);
  const profileTriggerRef = useRef(null);
  const profileMenuRef = useRef(null);
  const notificationTriggerRef = useRef(null);
  const notificationMenuRef = useRef(null);

  useEffect(() => {
    if (notifications) {
      setManagerNotifications(notifications);
      setUnreadNotifications(notifications.filter((notification) => notification.read === 0).length);
      setServerUnread(null);
      return;
    }

    let active = true;
    // Yeni istek başlarken önceki sunucu sayacı kullanılmasın.
    setServerUnread(null);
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
        if (active) setManagerNotifications([]);
      });

    return () => { active = false; };
  }, [notifications]);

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
  const displayedUser = user || getStoredUser() || { name: 'Yönetici', role: 'ADMIN', photo: null };
  const displayedRole = String(displayedUser.role).toUpperCase() === 'ADMIN' ? 'Yönetici' : displayedUser.role;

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
    } else if (formId) {
      window.location.hash = `forms/responses/${formId}`;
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
        backgroundColor: '#fff',
        borderBottom: '1px solid #eee',
        position: 'sticky',
        top: 0,
        zIndex: 100,
        boxShadow: '0 2px 10px rgba(32, 45, 60, 0.05)',
      }}
    >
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
            ? '#f5f7f7'
            : 'transparent',
        }}
      >
        {/* Profil fotoğrafı veya varsayılan ikon */}
        <div
          style={{
            width: 38,
            height: 38,
            borderRadius: '50%',
            backgroundColor: '#f1f3f5',
            overflow: 'hidden',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            border: '1px solid #ddd',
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
          ) : (
            <span
              style={{
                fontSize: 20,
                color: '#888',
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
              color: '#333',
              fontSize: 14,
            }}
          >
            {displayedUser.name}
          </span>

          <span
            style={{
              color: '#999',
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
            color: '#888',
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

      {/* Bildirim ikonu en sağda */}
      <div
        ref={notificationTriggerRef}
        style={{
          position: 'relative',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          padding: 6,
          borderRadius: 8,
          backgroundColor: showNotifications
            ? '#f5f7f7'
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
              backgroundColor: '#e74c3c',
              color: '#fff',
              borderRadius: '50%',
              minWidth: 16,
              height: 16,
              padding: '0 3px',
              fontSize: 10,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              border: '2px solid #fff',
            }}
          >
            {unreadCount}
          </span>
        )}
      </div>

      {/* Profil menüsü */}
      {showProfileMenu && (
        <div
          ref={profileMenuRef}
          style={{
            position: 'absolute',
            top: 58,
            right: 72,
            width: 190,
            backgroundColor: '#fff',
            border: '1px solid #eee',
            borderRadius: 10,
            boxShadow: '0 6px 18px rgba(0,0,0,0.12)',
            zIndex: 110,
            overflow: 'hidden',
          }}
        >
          {/* Menü üst bilgisi */}
          <div
            style={{
              padding: '12px 14px',
              borderBottom: '1px solid #f0f0f0',
            }}
          >
            <p
              style={{
                margin: 0,
                fontSize: 13,
                fontWeight: 600,
                color: '#333',
              }}
            >
              {displayedUser.name}
            </p>

            <span
              style={{
                fontSize: 11,
                color: '#999',
              }}
            >
              {displayedRole}
            </span>
          </div>

          {[
            { label: 'Profilim', icon: '👤' },
            { label: 'Ayarlar', icon: '⚙️' },
            {
              label: 'Çıkış Yap',
              icon: '🚪',
              color: '#e74c3c',
            },
          ].map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => {
                if (item.label === 'Çıkış Yap') logout();
                if (item.label === 'Profilim') window.location.hash = 'settings/profile-edit';
                if (item.label === 'Ayarlar') window.location.hash = 'settings';
                setShowProfileMenu(false);
              }}
              style={{
                width: '100%',
                border: 'none',
                backgroundColor: '#fff',
                padding: '10px 14px',
                display: 'flex',
                alignItems: 'center',
                gap: 9,
                textAlign: 'left',
                fontSize: 13,
                color: item.color || '#555',
                cursor: 'pointer',
              }}
              onMouseEnter={(event) => {
                event.currentTarget.style.backgroundColor =
                  '#f7f9f9';
              }}
              onMouseLeave={(event) => {
                event.currentTarget.style.backgroundColor =
                  '#fff';
              }}
            >
              <span>{item.icon}</span>
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      )}

      {/* Bildirim kutusu */}
      {showNotifications && (
        <div
          ref={notificationMenuRef}
          style={{
            position: 'absolute',
            top: 58,
            right: 24,
            backgroundColor: '#fff',
            border: '1px solid #eee',
            borderRadius: 10,
            width: 320,
            maxHeight: 400,
            overflowY: 'auto',
            zIndex: 100,
            boxShadow: '0 6px 18px rgba(0,0,0,0.12)',
          }}
        >
          <div
            style={{
              padding: '12px 16px',
              borderBottom: '1px solid #f0f0f0',
              fontSize: 13,
              fontWeight: 600,
              color: '#333',
            }}
          >
            Bildirimler
          </div>

          {safeNotifications.length === 0 ? (
            <div
              style={{
                padding: 20,
                color: '#888',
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
                  borderBottom: '1px solid #f0f0f0',
                  backgroundColor:
                    notification.read === 0
                      ? '#f0faf8'
                      : '#fff',
                }}
              >
                <p
                  style={{
                    margin: 0,
                    fontSize: 13,
                    color: '#333',
                  }}
                >
                  {notification.message ||
                    notification.title}
                </p>

                <span
                  style={{
                    fontSize: 11,
                    color: '#aaa',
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
