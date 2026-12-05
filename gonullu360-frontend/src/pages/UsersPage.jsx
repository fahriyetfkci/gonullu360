import React, { useEffect, useState } from "react";
import G360PageShell from "../components/G360PageShell";
import { getAccountUsers } from "../services/api";

const ROLE_LABELS = { ADMIN: "Yönetici", MANAGER: "Yönetici", LIMITED: "Sınırlı Yetki", VOLUNTEER: "Gönüllü" };

const PERMISSIONS = [
  { label: "Anasayfa ve raporları görüntüleme", roles: ["ADMIN", "MANAGER", "LIMITED"] },
  { label: "Gönüllü kayıtlarını düzenleme", roles: ["ADMIN", "MANAGER"] },
  { label: "Başvuruları onaylama / reddetme", roles: ["ADMIN", "MANAGER"] },
  { label: "Etkinlik ve form yönetimi", roles: ["ADMIN", "MANAGER"] },
  { label: "Toplu veri yükleme ve onaylama", roles: ["ADMIN"] },
  { label: "SMS / e-posta gönderimi", roles: ["ADMIN", "MANAGER"] },
  { label: "Kullanıcı ve yetki yönetimi", roles: ["ADMIN"] },
];

const formatDate = (value) => (value ? new Date(value).toLocaleDateString("tr-TR") : "—");

export default function UsersPage() {
  const [users, setUsers] = useState([]);
  const [status, setStatus] = useState("loading");

  useEffect(() => {
    let active = true;
    getAccountUsers()
      .then((data) => { if (active) { setUsers(data?.users || []); setStatus("ready"); } })
      .catch(() => { if (active) setStatus("error"); });
    return () => { active = false; };
  }, []);

  return (
    <G360PageShell title="Kullanıcılar ve Yetkileri" subtitle="Kurumunuzdaki panel kullanıcıları ve rollerine göre erişim yetkileri">
      <section className="g360-card">
        <div className="g360-card-head">
          <div><h2>Kullanıcılar</h2><p className="g360-card-sub">{users.length} kullanıcı</p></div>
        </div>
        {status === "loading" && <div className="g360-empty">Kullanıcılar yükleniyor…</div>}
        {status === "error" && <div className="g360-alert g360-alert--error">Kullanıcı listesi alınamadı.</div>}
        {status === "ready" && (
          <div className="g360-table-wrap">
            <table className="g360-table">
              <thead><tr><th>Ad Soyad</th><th>E-posta</th><th>Rol</th><th>Durum</th><th>Son Giriş</th></tr></thead>
              <tbody>
                {users.map((user) => (
                  <tr key={user.id}>
                    <td><strong>{user.name || "—"}</strong></td>
                    <td>{user.email}</td>
                    <td><span className="g360-badge g360-badge--info">{ROLE_LABELS[user.role] || user.role}</span></td>
                    <td><span className={`g360-badge ${user.isActive === false ? "g360-badge--muted" : "g360-badge--success"}`}>{user.isActive === false ? "Pasif" : "Aktif"}</span></td>
                    <td>{formatDate(user.lastLoginAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!users.length && <div className="g360-empty">Kayıtlı kullanıcı bulunmuyor.</div>}
          </div>
        )}
      </section>

      <section className="g360-card">
        <div className="g360-card-head">
          <div><h2>Rol Yetkileri</h2><p className="g360-card-sub">Rollerin panelde erişebildiği işlemler</p></div>
        </div>
        <div className="g360-table-wrap">
          <table className="g360-table">
            <thead><tr><th>Yetki</th><th>Yönetici</th><th>Sınırlı Yetki</th></tr></thead>
            <tbody>
              {PERMISSIONS.map((permission) => (
                <tr key={permission.label}>
                  <td>{permission.label}</td>
                  <td>{permission.roles.includes("ADMIN") ? "✓" : "—"}</td>
                  <td>{permission.roles.includes("LIMITED") ? "✓" : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </G360PageShell>
  );
}
