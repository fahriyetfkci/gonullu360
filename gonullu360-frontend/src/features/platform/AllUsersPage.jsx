import React, { useCallback, useEffect, useState } from 'react';
import { G360Dialog } from '../../components/G360PageShell';
import { errorMessage, getAllUsers, updatePlatformUser } from './platformApi';
import { ActionMenu, ConfirmDialog, Field, PageHeader, ROLE_LABELS, TemporaryPassword, relativeTime } from './platformUi';

const initials = name => String(name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toLocaleUpperCase('tr-TR');

export default function AllUsersPage() {
  const [users, setUsers] = useState([]);
  const [organizations, setOrganizations] = useState([]);
  const [search, setSearch] = useState('');
  const [organizationId, setOrganizationId] = useState('');
  const [status, setStatus] = useState('loading');
  const [editing, setEditing] = useState(null);
  const [toggling, setToggling] = useState(null);
  const [notice, setNotice] = useState('');

  const load = useCallback(() => {
    getAllUsers({ search, organizationId })
      .then(result => { setUsers(result.users); setOrganizations(result.organizations); setStatus('ready'); })
      .catch(() => setStatus('error'));
  }, [search, organizationId]);

  useEffect(() => {
    const timer = setTimeout(load, 250);
    return () => clearTimeout(timer);
  }, [load]);

  return (
    <div className="pf-stack">
      <PageHeader title="Tüm Kullanıcılar" subtitle="Bütün STK’lardaki panel kullanıcıları" />
      {notice && <div className="g360-alert g360-alert--success">{notice}</div>}

      <section className="g360-card">
        <div className="g360-card-head pf-head-wrap">
          <div><h2>Kullanıcılar</h2><p className="g360-card-sub">{users.length} kullanıcı</p></div>
          <div className="pf-toolbar">
            <select className="g360-input pf-select" aria-label="STK filtresi" value={organizationId} onChange={event => setOrganizationId(event.target.value)}>
              <option value="">Tüm STK’lar</option>
              {organizations.map(org => <option key={org.id} value={org.id}>{org.name}</option>)}
            </select>
            <input className="g360-input pf-search-input" placeholder="Ad, e-posta ya da STK" aria-label="Kullanıcı ara" value={search} onChange={event => setSearch(event.target.value)} />
          </div>
        </div>
        {status === 'loading' && <div className="g360-empty">Kullanıcılar yükleniyor…</div>}
        {status === 'error' && <div className="g360-alert g360-alert--error">Kullanıcı listesi alınamadı.</div>}
        {status === 'ready' && (
          <div className="g360-table-wrap">
            <table className="g360-table">
              <thead><tr><th>Kullanıcı</th><th>STK</th><th>Rol</th><th>Unvan</th><th>Son giriş</th><th>Durum</th><th /></tr></thead>
              <tbody>
                {users.map(user => (
                  <tr key={user.id}>
                    <td>
                      <span className="pf-cell-org">
                        <span className="pf-avatar">{initials(user.name)}</span>
                        <span><strong>{user.name}</strong><small>{user.email}</small></span>
                      </span>
                    </td>
                    <td>{user.organization?.name || '—'}</td>
                    <td>
                      {user.isSuperAdmin
                        ? <span className="g360-badge g360-badge--success">Süper Admin</span>
                        : <span className="g360-badge g360-badge--info">{ROLE_LABELS[user.role] || user.role}</span>}
                    </td>
                    <td className="pf-muted">{user.jobTitle || '—'}</td>
                    <td className="pf-muted">{user.lastLoginAt ? relativeTime(user.lastLoginAt) : 'Hiç'}</td>
                    <td><span className={`g360-badge ${user.isActive ? 'g360-badge--success' : 'g360-badge--muted'}`}>{user.isActive ? 'Aktif' : 'Pasif'}</span></td>
                    <td>
                      {!user.isSuperAdmin && (
                        <ActionMenu items={[
                          { label: 'Düzenle / parola sıfırla', onClick: () => setEditing(user) },
                          { label: user.isActive ? 'Pasifleştir' : 'Etkinleştir', onClick: () => setToggling(user) },
                        ]} />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!users.length && <div className="g360-empty">Aramaya uyan kullanıcı yok.</div>}
          </div>
        )}
      </section>

      {editing && <EditUserDialog user={editing} onClose={() => setEditing(null)} onDone={load} />}
      {toggling && (
        <ToggleUserDialog user={toggling} onClose={() => setToggling(null)} onDone={message => { setToggling(null); setNotice(message); load(); }} />
      )}
    </div>
  );
}

function EditUserDialog({ user, onClose, onDone }) {
  const [form, setForm] = useState({ name: user.name, email: user.email, phone: user.phone || '', jobTitle: user.jobTitle || '', role: user.role });
  const [resetPassword, setResetPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [password, setPassword] = useState('');
  const set = key => event => setForm({ ...form, [key]: event.target.value });

  const submit = async () => {
    setError('');
    if (!form.name.trim() || !/^\S+@\S+\.\S+$/.test(form.email)) { setError('Ad soyad ve geçerli bir e-posta girin.'); return; }
    setBusy(true);
    try {
      const result = await updatePlatformUser(user.id, { ...form, phone: form.phone || null, jobTitle: form.jobTitle || null, resetPassword });
      onDone();
      if (result.temporaryPassword) setPassword(result.temporaryPassword); else onClose();
    } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };

  return (
    <G360Dialog title="Kullanıcıyı düzenle" subtitle={user.organization?.name} onClose={onClose} footer={password ? (
      <button type="button" className="g360-btn g360-btn--primary" onClick={onClose}>Tamam</button>
    ) : (
      <>
        {error && <span className="g360-feedback pf-error-text">{error}</span>}
        <button type="button" className="g360-btn" onClick={onClose}>Vazgeç</button>
        <button type="button" className="g360-btn g360-btn--primary" disabled={busy} onClick={submit}>{busy ? 'Kaydediliyor…' : 'Kaydet'}</button>
      </>
    )}>
      {password ? <TemporaryPassword password={password} note={`${form.email} için yeni geçici parola. Açık oturumları kapatıldı; bu parola bir daha gösterilmez.`} /> : (
        <>
          <div className="pf-form-grid">
            <Field label="Ad soyad"><input className="g360-input" value={form.name} onChange={set('name')} /></Field>
            <Field label="E-posta"><input className="g360-input" type="email" value={form.email} onChange={set('email')} /></Field>
            <Field label="Telefon"><input className="g360-input" value={form.phone} onChange={set('phone')} /></Field>
            <Field label="Unvan"><input className="g360-input" value={form.jobTitle} onChange={set('jobTitle')} /></Field>
            <Field label="Rol">
              <select className="g360-input" value={form.role} onChange={set('role')}>
                <option value="ADMIN">Yönetici</option><option value="VOLUNTEER">Gönüllü</option>
              </select>
            </Field>
          </div>
          <label className="g360-switch pf-mt">
            <input type="checkbox" checked={resetPassword} onChange={event => setResetPassword(event.target.checked)} /><i />
            Parolayı sıfırla (yeni geçici parola üretilir)
          </label>
        </>
      )}
    </G360Dialog>
  );
}

function ToggleUserDialog({ user, onClose, onDone }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const confirm = async () => {
    setBusy(true); setError('');
    try {
      await updatePlatformUser(user.id, { isActive: !user.isActive });
      onDone(user.isActive ? `${user.name} pasifleştirildi.` : `${user.name} etkinleştirildi.`);
    } catch (err) { setError(errorMessage(err)); setBusy(false); }
  };
  return (
    <ConfirmDialog
      title={user.isActive ? 'Kullanıcı pasifleştirilsin mi?' : 'Kullanıcı etkinleştirilsin mi?'}
      message={user.isActive ? `${user.name} panele giriş yapamaz ve açık oturumları kapatılır. Oluşturduğu kayıtlar korunur.` : `${user.name} yeniden giriş yapabilecek.`}
      confirmLabel={user.isActive ? 'Pasifleştir' : 'Etkinleştir'} danger={user.isActive} busy={busy} error={error} onConfirm={confirm} onClose={onClose}
    />
  );
}
