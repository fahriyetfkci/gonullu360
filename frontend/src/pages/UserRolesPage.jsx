import { useMemo, useState } from 'react';
import StkLayout from '../features/stk/StkLayout';
import StkIcon from '../features/stk/StkIcon';
import { useAuth } from '../features/auth/AuthProvider';
import { isCoordinator } from '../features/auth/roles';
import { PROVINCES, REGIONS } from '../features/stk/turkey';
import {
  DEFAULT_MATRIX, DEFAULT_USERS, LEVELS, MATRIX_KEY, MODULES, ROLES, USERS_KEY, logActivity, useStoredState,
} from '../features/stk/usersStore';
import './UserRolesPage.css';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ROLE_BY_ID = Object.fromEntries(ROLES.map(role => [role.id, role]));
const SORTED_PROVINCES = [...PROVINCES].sort((a, b) => a.name.localeCompare(b.name, 'tr'));
const EMPTY_FORM = { name: '', email: '', role: 'coordinator', scope: '' };

function initials(name = '') {
  return name.trim().split(/\s+/).slice(0, 2).map(part => part.charAt(0).toLocaleUpperCase('tr-TR')).join('');
}

function scopeLabel(user) {
  const role = ROLE_BY_ID[user.role];
  if (!role || role.scope === 'org') return 'Kurum geneli';
  if (role.scope === 'region') return REGIONS[user.scope] || '—';
  return PROVINCES.find(item => item.key === user.scope)?.name || '—';
}

function formatDate(value) {
  if (!value) return 'Henüz giriş yapmadı';
  return new Date(value).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function ScopeSelect({ role, value, onChange, id }) {
  const scope = ROLE_BY_ID[role]?.scope;
  if (scope === 'region') {
    return (
      <select id={id} className="stk-select" value={value} onChange={event => onChange(event.target.value)}>
        <option value="">Bölge seçin</option>
        {Object.entries(REGIONS).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
      </select>
    );
  }
  if (scope === 'city') {
    return (
      <select id={id} className="stk-select" value={value} onChange={event => onChange(event.target.value)}>
        <option value="">İl seçin</option>
        {SORTED_PROVINCES.map(item => <option key={item.key} value={item.key}>{item.name}</option>)}
      </select>
    );
  }
  return <input id={id} className="stk-input" value="Kurum geneli" disabled />;
}

export default function UserRolesPage() {
  const { user: me } = useAuth();
  const [tab, setTab] = useState('users');
  const [users, setUsers] = useStoredState(USERS_KEY, DEFAULT_USERS);
  const [matrix, setMatrix] = useStoredState(MATRIX_KEY, DEFAULT_MATRIX);
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [confirmId, setConfirmId] = useState(null);
  const [notice, setNotice] = useState('');

  // Gönüllü Koordinatörü yalnızca kendi yetkilerini görür; üst yönetimin (STK Genel Başkanı) kullanıcıları
  // ve yetkileri ona gösterilmez. Kullanıcıları düzenleyebilmesi, kendi yetkisindeki "Kullanıcılar ve Yetkiler"
  // düzeyinin "Düzenle" olmasına bağlıdır.
  const coordinatorView = isCoordinator(me?.role);
  const myRoleId = coordinatorView ? 'coordinator' : 'president';
  const visibleRoles = useMemo(() => (coordinatorView ? ROLES.filter(role => !role.locked) : ROLES), [coordinatorView]);
  const canManageUsers = !coordinatorView || matrix['users-roles']?.coordinator === 'edit';

  // Giriş yapan kişi gerçek veriden gelir ve listenin başında gösterilir.
  const currentUser = useMemo(() => ({
    id: 'me', name: me?.name || 'Yönetici', email: me?.email || '', role: myRoleId, scope: '', active: true,
    lastLogin: me?.lastLoginAt || null, isMe: true,
  }), [me, myRoleId]);

  const allUsers = useMemo(
    () => [currentUser, ...users.filter(item => !coordinatorView || (ROLE_BY_ID[item.role] && !ROLE_BY_ID[item.role].locked))],
    [currentUser, users, coordinatorView],
  );

  const visibleUsers = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase('tr-TR');
    return allUsers.filter(item => {
      if (roleFilter !== 'all' && item.role !== roleFilter) return false;
      if (!needle) return true;
      return `${item.name} ${item.email}`.toLocaleLowerCase('tr-TR').includes(needle);
    });
  }, [allUsers, query, roleFilter]);

  const roleCounts = useMemo(() => allUsers.reduce((acc, item) => ({ ...acc, [item.role]: (acc[item.role] || 0) + 1 }), {}), [allUsers]);

  const flash = message => { setNotice(message); window.setTimeout(() => setNotice(''), 3000); };
  const updateUser = (id, patch) => setUsers(list => list.map(item => (item.id === id ? { ...item, ...patch } : item)));

  function submitForm(event) {
    event.preventDefault();
    const next = {};
    if (form.name.trim().length < 3) next.name = 'Ad soyad en az 3 karakter olmalı.';
    if (!EMAIL_RE.test(form.email.trim())) next.email = 'Geçerli bir e-posta adresi girin.';
    else if (allUsers.some(item => item.email.toLocaleLowerCase('tr-TR') === form.email.trim().toLocaleLowerCase('tr-TR'))) next.email = 'Bu e-posta ile kayıtlı bir kullanıcı var.';
    if (ROLE_BY_ID[form.role]?.scope !== 'org' && !form.scope) next.scope = 'Sorumluluk alanını seçin.';
    setErrors(next);
    if (Object.keys(next).length) return;
    setUsers(list => [...list, {
      id: `demo-${Date.now()}`, name: form.name.trim(), email: form.email.trim(), role: form.role,
      scope: ROLE_BY_ID[form.role]?.scope === 'org' ? '' : form.scope, active: true, lastLogin: null,
    }]);
    logActivity(me, 'Kullanıcı ekledi', `${form.name.trim()} · ${ROLE_BY_ID[form.role]?.label}`, 'Kullanıcı');
    setForm(EMPTY_FORM);
    setFormOpen(false);
    flash(`${form.name.trim()} eklendi.`);
  }

  const setField = (field, value) => {
    setForm(current => ({ ...current, [field]: value, ...(field === 'role' ? { scope: '' } : {}) }));
    setErrors(current => ({ ...current, [field]: undefined }));
  };

  const setLevel = (moduleId, roleId, level) => {
    setMatrix(current => ({ ...current, [moduleId]: { ...current[moduleId], [roleId]: level } }));
    const moduleLabel = MODULES.find(item => item.id === moduleId)?.label;
    const levelLabel = LEVELS.find(item => item.id === level)?.label;
    logActivity(me, 'Yetki değiştirdi', `${ROLE_BY_ID[roleId]?.label} · ${moduleLabel}: ${levelLabel}`, 'Yetki');
  };
  const editableRoles = ROLES.filter(role => !role.locked);

  return (
    <StkLayout activePage="users-roles" title="Kullanıcılar ve Yetkiler">
      <div className="stk-page-head">
        <div>
          <h2>Kullanıcılar ve Yetkiler</h2>
          <p>{coordinatorView
            ? 'Panel kullanıcılarını görüntüleyin ve kendi erişim yetkilerinizi inceleyin'
            : 'Panel kullanıcılarını, rollerini ve hangi modüllere erişebileceklerini yönetin'}</p>
        </div>
      </div>

      <div className="ur-banner" role="note">
        <StkIcon name="info" size={18} />
        <span>
          <strong>Önizleme modu:</strong> Giriş yapan hesabınız gerçek veriden gelir. Diğer kullanıcılar örnek kayıtlardır;
          eklediğiniz kullanıcılar ve yetki ayarları yalnızca bu tarayıcıda saklanır ve sunucuya gönderilmez.
          {coordinatorView && !canManageUsers && ' Kullanıcıları yalnızca görüntüleyebilirsiniz; düzenleme yetkisi STK Genel Başkanı tarafından verilir.'}
        </span>
      </div>

      <div className="ur-tabs" role="tablist" aria-label="Kullanıcılar ve yetkiler sekmeleri">
        <button type="button" role="tab" aria-selected={tab === 'users'} className={tab === 'users' ? 'is-active' : ''} onClick={() => setTab('users')}>
          Kullanıcı yönetimi <span className="ur-count">{allUsers.length}</span>
        </button>
        <button type="button" role="tab" aria-selected={tab === 'matrix'} className={tab === 'matrix' ? 'is-active' : ''} onClick={() => setTab('matrix')}>
          {coordinatorView ? 'Yetkilerim' : 'Rol ve yetki matrisi'}
        </button>
      </div>

      {notice && <div className="ur-toast" role="status">{notice}</div>}

      {tab === 'users' && (
        <>
          <div className="ur-toolbar">
            <label className="ur-search">
              <StkIcon name="search" size={17} />
              <span className="stk-sr">Kullanıcı ara</span>
              <input value={query} onChange={event => setQuery(event.target.value)} placeholder="İsim veya e-posta ile ara" />
            </label>
            <label className="stk-sr" htmlFor="ur-role-filter">Rol filtresi</label>
            <select id="ur-role-filter" className="stk-select" value={roleFilter} onChange={event => setRoleFilter(event.target.value)}>
              <option value="all">Tüm roller</option>
              {visibleRoles.map(role => <option key={role.id} value={role.id}>{role.label}</option>)}
            </select>
            {canManageUsers && <button type="button" className="stk-btn ur-toolbar__add" onClick={() => { setFormOpen(open => !open); setErrors({}); }} aria-expanded={formOpen}>
              <StkIcon name={formOpen ? 'x' : 'users'} size={17} /> {formOpen ? 'Vazgeç' : 'Kullanıcı ekle'}
            </button>}
          </div>

          {canManageUsers && formOpen && (
            <form className="stk-card ur-form" onSubmit={submitForm} noValidate>
              <div className="stk-card__head"><div><h3>Yeni kullanıcı</h3><p>Kullanıcıya rolüne uygun erişim verilir</p></div></div>
              <div className="ur-form__grid">
                <div className="ur-field">
                  <label htmlFor="ur-name">Ad soyad</label>
                  <input id="ur-name" className="stk-input" value={form.name} onChange={event => setField('name', event.target.value)} aria-invalid={!!errors.name} />
                  {errors.name && <small className="ur-error">{errors.name}</small>}
                </div>
                <div className="ur-field">
                  <label htmlFor="ur-email">E-posta</label>
                  <input id="ur-email" type="email" className="stk-input" value={form.email} onChange={event => setField('email', event.target.value)} aria-invalid={!!errors.email} />
                  {errors.email && <small className="ur-error">{errors.email}</small>}
                </div>
                <div className="ur-field">
                  <label htmlFor="ur-role">Rol</label>
                  <select id="ur-role" className="stk-select" value={form.role} onChange={event => setField('role', event.target.value)}>
                    {editableRoles.map(role => <option key={role.id} value={role.id}>{role.label}</option>)}
                  </select>
                </div>
                <div className="ur-field">
                  <label htmlFor="ur-scope">Sorumluluk alanı</label>
                  <ScopeSelect id="ur-scope" role={form.role} value={form.scope} onChange={value => setField('scope', value)} />
                  {errors.scope && <small className="ur-error">{errors.scope}</small>}
                </div>
              </div>
              <div className="ur-form__actions">
                <button type="submit" className="stk-btn">Kullanıcıyı ekle</button>
              </div>
            </form>
          )}

          <section className="stk-card">
            <div className="stk-table-wrap">
              <table className="stk-table ur-table">
                <thead>
                  <tr>
                    <th scope="col">Kullanıcı</th>
                    <th scope="col">Rol</th>
                    <th scope="col">Sorumluluk alanı</th>
                    <th scope="col">Son giriş</th>
                    <th scope="col">Durum</th>
                    <th scope="col"><span className="stk-sr">İşlemler</span></th>
                  </tr>
                </thead>
                <tbody>
                  {visibleUsers.length === 0 && (
                    <tr><td colSpan={6} className="stk-empty">Aramanızla eşleşen kullanıcı yok.</td></tr>
                  )}
                  {visibleUsers.map(item => (
                    <tr key={item.id} className={item.active ? '' : 'is-passive'}>
                      <td>
                        <div className="ur-user">
                          <span className={`ur-avatar ur-avatar--${item.role}`}>{initials(item.name)}</span>
                          <span><strong>{item.name}{item.isMe && <em className="ur-me">Siz</em>}</strong><small>{item.email}</small></span>
                        </div>
                      </td>
                      <td>
                        {item.isMe || !canManageUsers ? (
                          <span className={`ur-role ur-role--${item.role}`}>{ROLE_BY_ID[item.role].label}</span>
                        ) : (
                          <select
                            className={`ur-role ur-role--${item.role} ur-role--select`}
                            aria-label={`${item.name} rolü`}
                            value={item.role}
                            onChange={event => { updateUser(item.id, { role: event.target.value, scope: '' }); logActivity(me, 'Rol atadı', `${item.name} · ${ROLE_BY_ID[event.target.value]?.label}`, 'Yetki'); flash(`${item.name} için rol güncellendi. Sorumluluk alanını seçin.`); }}
                          >
                            {editableRoles.map(role => <option key={role.id} value={role.id}>{role.label}</option>)}
                          </select>
                        )}
                      </td>
                      <td>
                        {item.isMe || !canManageUsers || ROLE_BY_ID[item.role]?.scope === 'org' ? scopeLabel(item) : (
                          <ScopeSelect role={item.role} value={item.scope} onChange={value => updateUser(item.id, { scope: value })} />
                        )}
                      </td>
                      <td className="ur-date">{formatDate(item.lastLogin)}</td>
                      <td><span className={`stk-badge${item.active ? ' stk-badge--success' : ''}`}>{item.active ? 'Aktif' : 'Pasif'}</span></td>
                      <td className="ur-actions">
                        {item.isMe || !canManageUsers ? <span className="ur-muted">—</span> : confirmId === item.id ? (
                          <span className="ur-confirm">
                            Kaldırılsın mı?
                            <button type="button" className="ur-link ur-link--danger" onClick={() => { setUsers(list => list.filter(row => row.id !== item.id)); setConfirmId(null); logActivity(me, 'Kullanıcı kaldırdı', item.name, 'Kullanıcı'); flash(`${item.name} kaldırıldı.`); }}>Evet</button>
                            <button type="button" className="ur-link" onClick={() => setConfirmId(null)}>Vazgeç</button>
                          </span>
                        ) : (
                          <>
                            <button type="button" className="ur-link" onClick={() => { updateUser(item.id, { active: !item.active }); logActivity(me, item.active ? 'Kullanıcıyı pasif yaptı' : 'Kullanıcıyı aktif yaptı', item.name, 'Kullanıcı'); }}>{item.active ? 'Pasif yap' : 'Aktif yap'}</button>
                            <button type="button" className="ur-link ur-link--danger" onClick={() => setConfirmId(item.id)}>Kaldır</button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {tab === 'matrix' && coordinatorView && (
        <section className="stk-card">
          <div className="stk-card__head">
            <div>
              <h3>Yetkilerim</h3>
              <p>{ROLE_BY_ID.coordinator.label} rolünün modüllerdeki erişim düzeyi. Yetkiler STK Genel Başkanı tarafından belirlenir.</p>
            </div>
            <span className="ur-role ur-role--coordinator">{ROLE_BY_ID.coordinator.label}</span>
          </div>
          <div className="stk-table-wrap">
            <table className="stk-table ur-matrix ur-matrix--mine">
              <thead>
                <tr>
                  <th scope="col">Modül</th>
                  <th scope="col">Erişim düzeyi</th>
                </tr>
              </thead>
              <tbody>
                {MODULES.map(module => {
                  const level = matrix[module.id]?.coordinator || 'none';
                  return (
                    <tr key={module.id}>
                      <th scope="row">{module.label}</th>
                      <td><span className={`ur-level ur-level--${level}`}>{LEVELS.find(item => item.id === level)?.label}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="ur-legend">
            <span><i className="ur-level ur-level--edit" /> Düzenle: görüntüleme ve değişiklik</span>
            <span><i className="ur-level ur-level--view" /> Görüntüle: yalnızca okuma</span>
            <span><i className="ur-level ur-level--none" /> Yok: menüde görünmez</span>
          </div>
        </section>
      )}

      {tab === 'matrix' && !coordinatorView && (
        <>
          <section className="ur-roles" aria-label="Roller">
            {ROLES.map(role => (
              <div key={role.id} className="ur-role-card">
                <span className={`ur-role ur-role--${role.id}`}>{role.label}</span>
                <p>{role.description}</p>
                <small>{roleCounts[role.id] || 0} kullanıcı · {role.scope === 'org' ? 'Kurum geneli' : role.scope === 'region' ? 'Bölge bazlı' : 'İl bazlı'}</small>
              </div>
            ))}
          </section>

          <section className="stk-card">
            <div className="stk-card__head">
              <div>
                <h3>Yetki matrisi</h3>
                <p>Her rolün modüllerdeki erişim düzeyi. STK Genel Başkanı her modülde tam yetkilidir.</p>
              </div>
              <button type="button" className="stk-btn stk-btn--ghost" onClick={() => { setMatrix(DEFAULT_MATRIX); logActivity(me, 'Yetkileri sıfırladı', 'Varsayılan yetki matrisi', 'Yetki'); flash('Yetkiler varsayılan ayarlara döndürüldü.'); }}>
                Varsayılana dön
              </button>
            </div>
            <div className="stk-table-wrap">
              <table className="stk-table ur-matrix">
                <thead>
                  <tr>
                    <th scope="col">Modül</th>
                    {ROLES.map(role => <th key={role.id} scope="col">{role.label}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {MODULES.map(module => (
                    <tr key={module.id}>
                      <th scope="row">{module.label}</th>
                      {ROLES.map(role => (
                        <td key={role.id}>
                          {role.locked ? (
                            <span className="ur-level ur-level--edit">Tam yetki</span>
                          ) : (
                            <select
                              className={`ur-level ur-level--${matrix[module.id]?.[role.id] || 'none'}`}
                              aria-label={`${role.label} – ${module.label}`}
                              value={matrix[module.id]?.[role.id] || 'none'}
                              onChange={event => setLevel(module.id, role.id, event.target.value)}
                            >
                              {LEVELS.map(level => <option key={level.id} value={level.id}>{level.label}</option>)}
                            </select>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="ur-legend">
              <span><i className="ur-level ur-level--edit" /> Düzenle: görüntüleme ve değişiklik</span>
              <span><i className="ur-level ur-level--view" /> Görüntüle: yalnızca okuma</span>
              <span><i className="ur-level ur-level--none" /> Yok: menüde görünmez</span>
            </div>
          </section>
        </>
      )}
    </StkLayout>
  );
}
