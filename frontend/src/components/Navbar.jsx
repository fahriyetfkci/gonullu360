import React, { useEffect, useState } from 'react';
import { getNotifications, markNotificationRead } from '../services/api';

import { Icon } from './workspace/Icon';
import { useAuth } from '../features/auth/AuthProvider';
import { isStaff } from '../features/auth/roles';
import { useStkEmbedded } from '../features/stk/StkEmbed';

export default function Navbar({ user, notifications }) {
  const { user: sessionUser, logout } = useAuth();
  const embedded = useStkEmbedded();
  const [showNotifications, setShowNotifications] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [managerNotifications, setManagerNotifications] = useState(notifications || []);

  useEffect(() => {
    if (notifications) {
      setManagerNotifications(notifications);
      return;
    }

    if (embedded || !isStaff(sessionUser?.role)) {
      setManagerNotifications([]);
      return;
    }

    let active = true;
    getNotifications()
      .then((result) => {
        if (active) setManagerNotifications(result?.notifications || []);
      })
      .catch(() => {
        if (active) setManagerNotifications([]);
      });

    return () => { active = false; };
  }, [notifications, sessionUser?.role, embedded]);

  const safeNotifications = managerNotifications;

  const unreadCount = safeNotifications.filter(
    (notification) => notification.read === 0
  ).length;

  const displayedUser = user || sessionUser || { name: 'Yönetici', role: 'ADMIN', photo: null };
  const displayedRole = { ADMIN: 'Yönetici', COORDINATOR: 'Gönüllü Koordinatörü', VOLUNTEER: 'Gönüllü' }[String(displayedUser.role).toUpperCase()] || displayedUser.role;

  const handleProfileClick = () => {
    setShowProfileMenu((previous) => !previous);
    setShowNotifications(false);
  };

  const handleNotificationsClick = () => {
    setShowNotifications((previous) => !previous);
    setShowProfileMenu(false);
  };

  const handleNotificationClick = async (notification) => {
    if (notification.read !== 0) return;
    try {
      await markNotificationRead(notification.id);
      setManagerNotifications((current) => current.map((item) => (
        item.id === notification.id ? { ...item, read: 1 } : item
      )));
    } catch {
      // Backend yalnızca oturumdaki yöneticinin kendi bildirimini günceller.
    }
  };

  // Gönüllü Koordinatörü panelinde açılan sayfalarda üst çubuğu StkLayout gösterir.
  if (embedded) return null;

  return (
    <div
      className="app-topbar"
      style={{
        display: 'flex',
        justifyContent: 'flex-end',
        alignItems: 'center',
        gap: 18,
        padding: '10px 24px',
        minHeight: 52,
        backgroundColor: '#fff',
        borderBottom: '1px solid #eee',
      }}
    >
      {/* Profil alanı */}
      <button
        type="button"
        aria-label={`Hesap menüsü, ${displayedUser.name}`}
        aria-expanded={showProfileMenu}
        onClick={handleProfileClick}
        style={{
          border: 0,
          font: 'inherit',
          textAlign: 'left',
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
            width: 40,
            height: 40,
            borderRadius: '50%',
            backgroundColor: '#e3f0ed',
            color: '#085a51',
            overflow: 'hidden',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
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
            <Icon name="person" size={22} />
          )}
        </div>

        {/* Kullanıcı adı ve rol */}
        <div
          className="app-topbar__name"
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
            display: 'flex',
            color: '#666',
            marginLeft: 2,
            transform: showProfileMenu
              ? 'rotate(180deg)'
              : 'rotate(0deg)',
            transition: 'transform 0.2s ease',
          }}
        >
          <Icon name="down" size={16} />
        </span>
      </button>

      {/* Bildirim ikonu en sağda */}
      <button
        type="button"
        aria-label={unreadCount > 0 ? `Bildirimler, ${unreadCount} okunmamış` : 'Bildirimler'}
        aria-expanded={showNotifications}
        style={{
          position: 'relative',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          padding: 8,
          border: 0,
          color: '#444',
          borderRadius: 8,
          backgroundColor: showNotifications
            ? '#f5f7f7'
            : 'transparent',
        }}
        onClick={handleNotificationsClick}
      >
        <Icon name="bell" size={22} />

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
      </button>

      {/* Profil menüsü */}
      {showProfileMenu && (
        <div
          style={{
            position: 'absolute',
            top: 60,
            right: 16,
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
            {
              label: 'Çıkış Yap',
              icon: 'logout',
              color: '#e74c3c',
            },
          ].map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => {
                if (item.label === 'Çıkış Yap') logout().catch(() => undefined);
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
              <Icon name={item.icon} size={17} />
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      )}

      {/* Bildirim kutusu */}
      {showNotifications && (
        <div
          style={{
            position: 'absolute',
            top: 60,
            right: 16,
            backgroundColor: '#fff',
            border: '1px solid #eee',
            borderRadius: 10,
            width: 'min(320px, calc(100vw - 32px))',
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
                  {notification.created_at ? new Date(notification.created_at).toLocaleString('tr-TR', { dateStyle: 'long', timeStyle: 'short' }) : ''}
                </span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
