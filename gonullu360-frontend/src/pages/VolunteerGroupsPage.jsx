import React, { useEffect, useState } from 'react';
import G360PageShell from '../components/G360PageShell';
import {
  addVolunteerGroupMembers,
  createVolunteerGroup,
  deleteVolunteerGroup,
  getStoredUser,
  getVolunteerGroupMembers,
  getVolunteerGroups,
  getVolunteers,
  removeVolunteerGroupMember,
} from '../services/api';
import './VolunteerGroupsPage.css';

const COLORS = ['#00a99d', '#1689ef', '#6c5ce7', '#e84393', '#f3a000', '#0f9f8a'];
const initials = (name = '') => name.split(' ').filter(Boolean).slice(0, 2).map(part => part[0]).join('').toLocaleUpperCase('tr-TR');
const errorMessage = (error, fallback) => {
  const value = error?.response?.data?.error;
  return (typeof value === 'string' ? value : value?.message) || fallback;
};

export default function VolunteerGroupsPage() {
  const sessionUser = getStoredUser() || {};
  const normalizedRole = String(sessionUser.role || '').trim().toUpperCase();
  // Yetki tablosu: grup yönetimi yalnızca ADMIN içindir; IL_SORUMLUSU ve diğer roller salt okunur görüntüler.
  const canManageGroups = normalizedRole === 'ADMIN';
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [selectedId, setSelectedId] = useState(null);
  const [form, setForm] = useState(null);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    getVolunteerGroups()
      .then(list => {
        if (!active) return;
        const next = Array.isArray(list) ? list : [];
        setGroups(next);
        setSelectedId(current => (next.some(group => group.id === current) ? current : next[0]?.id ?? null));
      })
      .catch(requestError => {
        if (!active) return;
        setError(errorMessage(requestError, 'Gruplar yüklenemedi. Lütfen tekrar deneyin.'));
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [reloadKey]);

  const selected = groups.find(group => group.id === selectedId) || groups[0] || null;

  const reload = () => setReloadKey(value => value + 1);

  const selectGroup = (id) => {
    setSelectedId(id);
    if (window.matchMedia?.('(max-width: 1100px)')?.matches) {
      requestAnimationFrame(() => document.getElementById('volunteer-group-detail')?.scrollIntoView({ behavior: 'smooth' }));
    }
  };

  const openCreateForm = () => {
    if (!canManageGroups) return;
    setFormError('');
    setForm(current => current ? null : { name: '', color: COLORS[0] });
  };

  const submitGroup = async (event) => {
    event.preventDefault();
    const name = form?.name?.trim() || '';
    if (name.length < 2) {
      setFormError('Grup adı en az 2 karakter olmalıdır.');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      const created = await createVolunteerGroup({ name, color: form.color || COLORS[0] });
      setForm(null);
      setSelectedId(created?.id ?? null);
      reload();
    } catch (requestError) {
      setFormError(errorMessage(requestError, 'Grup oluşturulamadı.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleted = () => {
    setSelectedId(null);
    reload();
  };

  const scopeLabel = sessionUser.provinceName || 'İl';

  return (
    <G360PageShell
      title="Gönüllü Gruplama"
      subtitle={canManageGroups
        ? `${scopeLabel} ilindeki gönüllüleri gruplayın; gruplar etkinlik ve iletişim çalışmalarında kullanılır`
        : `${scopeLabel} ilindeki gönüllü gruplarını ve üyelerini görüntüleyin`}
      actions={canManageGroups ? (
        <button type="button" className="g360-btn g360-btn--primary" onClick={openCreateForm}>
          {form ? 'Vazgeç' : 'Yeni grup'}
        </button>
      ) : undefined}
    >
      {canManageGroups && form && (
        <section className="g360-card vg-create-card">
          <h2>Yeni grup</h2>
          <form className="vg-create-form" onSubmit={submitGroup}>
            <label className="g360-field vg-name-field">
              <span>Grup adı</span>
              <input
                className="g360-input"
                aria-label="Grup adı"
                placeholder="Örn. Eğitim Gönüllüleri"
                required
                minLength={2}
                maxLength={80}
                value={form.name}
                onChange={event => setForm({ ...form, name: event.target.value })}
              />
            </label>
            <label className="g360-field vg-color-field">
              <span>Grup rengi</span>
              <input
                type="color"
                aria-label="Grup rengi"
                value={form.color}
                onChange={event => setForm({ ...form, color: event.target.value })}
              />
            </label>
            <div className="vg-color-presets" aria-label="Renk önerileri">
              {COLORS.map(color => (
                <button
                  key={color}
                  type="button"
                  className={form.color === color ? 'active' : ''}
                  style={{ backgroundColor: color }}
                  aria-label={`Renk ${color}`}
                  onClick={() => setForm({ ...form, color })}
                />
              ))}
            </div>
            <button type="submit" className="g360-btn g360-btn--primary" disabled={saving}>
              {saving ? 'Kaydediliyor…' : 'Kaydet'}
            </button>
          </form>
          {formError && <div className="g360-alert g360-alert--error" role="alert" style={{ marginTop: 12, marginBottom: 0 }}>{formError}</div>}
        </section>
      )}

      {error && (
        <div className="g360-alert g360-alert--error" role="alert">
          {error}{' '}
          <button type="button" className="vg-link-button" onClick={reload}>Tekrar Dene</button>
        </div>
      )}

      {loading && !groups.length && !error && (
        <section className="g360-card"><div className="g360-empty">Gruplar yükleniyor…</div></section>
      )}

      {!loading && !error && !groups.length && (
        <section className="g360-card">
          <div className="g360-empty">
            <strong>Henüz grup yok</strong>
            {canManageGroups
              ? 'İlinizdeki gönüllüleri gruplamak için “Yeni grup” butonunu kullanın.'
              : 'İlinizde henüz gönüllü grubu bulunmuyor.'}
          </div>
        </section>
      )}

      {selected && (
        <div className="vg-layout">
          <section className="g360-card vg-list-card">
            <div className="g360-card-head">
              <div>
                <h2>Gruplar</h2>
                <p className="g360-card-sub">{groups.length} grup</p>
              </div>
            </div>
            <ul className="vg-group-list">
              {groups.map(group => (
                <li key={group.id}>
                  <button
                    type="button"
                    aria-current={group.id === selected.id ? 'true' : undefined}
                    className={group.id === selected.id ? 'active' : ''}
                    onClick={() => selectGroup(group.id)}
                  >
                    <i style={{ backgroundColor: group.color }} aria-hidden="true" />
                    <span>{group.name}</span>
                    <strong>{group.memberCount ?? 0}</strong>
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <div id="volunteer-group-detail" className="vg-detail">
            <GroupDetail
              key={selected.id}
              group={selected}
              canManage={canManageGroups}
              onChanged={reload}
              onDeleted={handleDeleted}
            />
          </div>
        </div>
      )}
    </G360PageShell>
  );
}

function GroupDetail({ group, canManage, onChanged, onDeleted }) {
  const [members, setMembers] = useState([]);
  const [loadingMembers, setLoadingMembers] = useState(true);
  const [membersError, setMembersError] = useState('');
  const [membersReloadKey, setMembersReloadKey] = useState(0);
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const [candidates, setCandidates] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);

  useEffect(() => {
    let active = true;
    setLoadingMembers(true);
    setMembersError('');
    getVolunteerGroupMembers(group.id)
      .then(list => { if (active) setMembers(Array.isArray(list) ? list : []); })
      .catch(requestError => {
        if (!active) return;
        setMembers([]);
        setMembersError(errorMessage(requestError, 'Grup üyeleri yüklenemedi.'));
      })
      .finally(() => { if (active) setLoadingMembers(false); });
    return () => { active = false; };
  }, [group.id, membersReloadKey]);

  useEffect(() => {
    if (!canManage || query.length < 2) {
      setCandidates([]);
      setSearching(false);
      setSearchError('');
      return undefined;
    }
    let active = true;
    setSearching(true);
    setSearchError('');
    getVolunteers({ search: query, page: 1, limit: 10, sortField: 'fullName', sortDirection: 'asc' })
      .then(data => {
        if (!active) return;
        const memberIds = new Set(members.map(member => member.id));
        setCandidates((data?.volunteers || []).filter(volunteer => !memberIds.has(volunteer.id)));
      })
      .catch(() => {
        if (!active) return;
        setCandidates([]);
        setSearchError('Gönüllü araması yapılamadı.');
      })
      .finally(() => { if (active) setSearching(false); });
    return () => { active = false; };
  }, [query, members, canManage]);

  const reloadMembers = () => setMembersReloadKey(value => value + 1);

  const addMember = async (volunteer) => {
    setBusy(true);
    setActionError('');
    try {
      await addVolunteerGroupMembers(group.id, [volunteer.id]);
      setText('');
      setQuery('');
      setCandidates([]);
      reloadMembers();
      onChanged();
    } catch (requestError) {
      setActionError(errorMessage(requestError, 'Gönüllü gruba eklenemedi.'));
    } finally {
      setBusy(false);
    }
  };

  const removeMember = async (member) => {
    setBusy(true);
    setActionError('');
    try {
      await removeVolunteerGroupMember(group.id, member.id);
      reloadMembers();
      onChanged();
    } catch (requestError) {
      setActionError(errorMessage(requestError, 'Gönüllü gruptan çıkarılamadı.'));
    } finally {
      setBusy(false);
    }
  };

  const deleteGroup = async () => {
    if (!window.confirm(`“${group.name}” grubu silinsin mi? Gönüllüler silinmez.`)) return;
    setBusy(true);
    setActionError('');
    try {
      await deleteVolunteerGroup(group.id);
      onDeleted();
    } catch (requestError) {
      setActionError(errorMessage(requestError, 'Grup silinemedi.'));
      setBusy(false);
    }
  };

  const activeCount = members.filter(member => member.active).length;
  const averageAge = members.length
    ? Math.round(members.reduce((total, member) => total + Number(member.age || 0), 0) / members.length)
    : null;

  return (
    <>
      <section className="g360-card">
        <div className="g360-card-head">
          <div>
            <h2><span className="vg-color-dot" style={{ backgroundColor: group.color }} aria-hidden="true" />{group.name}</h2>
            <p className="g360-card-sub">{canManage ? 'Gönüllü grubu' : 'İlinize ait gönüllü grubu'}</p>
          </div>
          {canManage && (
            <button type="button" className="g360-btn g360-btn--danger g360-btn--sm" disabled={busy} onClick={deleteGroup}>
              Grubu sil
            </button>
          )}
        </div>
        <div className="g360-stat-grid vg-stats">
          <div className="g360-stat"><small>Üye</small><strong>{loadingMembers ? '—' : members.length}</strong></div>
          <div className="g360-stat"><small>Aktif üye</small><strong>{loadingMembers ? '—' : activeCount}</strong></div>
          <div className="g360-stat"><small>Ortalama yaş</small><strong>{loadingMembers ? '—' : averageAge ?? '—'}</strong></div>
        </div>
      </section>

      {canManage && (
        <section className="g360-card">
          <div className="g360-card-head">
            <div>
              <h2>Üye ekle</h2>
              <p className="g360-card-sub">Yalnızca ilinizdeki gönüllüler eklenebilir</p>
            </div>
          </div>
          <input
            type="search"
            className="g360-input"
            aria-label="Gruba eklenecek gönüllü"
            placeholder="Gönüllü adı yazın"
            value={text}
            onChange={event => setText(event.target.value)}
          />
          {query.length >= 2 && searching && <div className="vg-search-message">Gönüllüler aranıyor…</div>}
          {searchError && <div className="g360-alert g360-alert--error vg-inline-alert" role="alert">{searchError}</div>}
          {query.length >= 2 && !searching && !searchError && candidates.length === 0 && (
            <div className="vg-search-message">Eklenebilecek gönüllü bulunamadı.</div>
          )}
          {candidates.length > 0 && (
            <ul className="vg-candidates">
              {candidates.map(volunteer => (
                <li key={volunteer.id}>
                  <span className="vg-candidate-person">
                    <span className="vg-avatar" aria-hidden="true">{initials(volunteer.name)}</span>
                    <span>
                      <strong>{volunteer.name}</strong>
                      <small>{volunteer.city || '—'} · {volunteer.education || '—'} · {volunteer.age ?? '—'} yaş</small>
                    </span>
                  </span>
                  <button
                    type="button"
                    className="g360-btn g360-btn--sm"
                    disabled={busy}
                    aria-label={`${volunteer.name} gruba ekle`}
                    onClick={() => addMember(volunteer)}
                  >
                    + Ekle
                  </button>
                </li>
              ))}
            </ul>
          )}
          {actionError && <div className="g360-alert g360-alert--error vg-inline-alert" role="alert">{actionError}</div>}
        </section>
      )}

      <section className="g360-card">
        <div className="g360-card-head">
          <div>
            <h2>Üyeler</h2>
            <p className="g360-card-sub">Gruptaki gönüllüler</p>
          </div>
        </div>
        {membersError && (
          <div className="g360-alert g360-alert--error" role="alert">
            {membersError}{' '}
            <button type="button" className="vg-link-button" onClick={reloadMembers}>Tekrar Dene</button>
          </div>
        )}
        {loadingMembers && !members.length && <div className="g360-empty">Üyeler yükleniyor…</div>}
        {!loadingMembers && !membersError && !members.length && (
          <div className="g360-empty">
            <strong>Bu grupta henüz üye yok</strong>
            {canManage ? 'Yukarıdaki arama alanından gönüllü ekleyebilirsiniz.' : 'Bu grupta görüntülenecek üye bulunmuyor.'}
          </div>
        )}
        {members.length > 0 && (
          <div className="g360-table-wrap">
            <table className="g360-table vg-members-table">
              <thead>
                <tr><th>Gönüllü</th><th>İl</th><th>Eğitim</th><th>Yaş</th><th>Durum</th>{canManage && <th><span hidden>İşlem</span></th>}</tr>
              </thead>
              <tbody>
                {members.map(member => (
                  <tr key={member.id}>
                    <td data-label="Gönüllü">
                      <div className="vg-person">
                        <span className="vg-avatar" aria-hidden="true">{initials(member.name)}</span>
                        <span>
                          <strong>{member.name}</strong>
                          <small>{member.volunteerCode || `#${String(member.id).padStart(5, '0')}`}</small>
                        </span>
                      </div>
                    </td>
                    <td data-label="İl">{member.city || '—'}</td>
                    <td data-label="Eğitim">{member.education || '—'}</td>
                    <td data-label="Yaş">{member.age ?? '—'}</td>
                    <td data-label="Durum"><span className={`g360-badge ${member.active ? 'g360-badge--success' : 'g360-badge--muted'}`}>{member.active ? 'Aktif' : 'Pasif'}</span></td>
                    {canManage && (
                      <td data-label="" className="vg-member-action">
                        <button
                          type="button"
                          className="g360-btn g360-btn--sm"
                          disabled={busy}
                          aria-label={`${member.name} gruptan çıkar`}
                          onClick={() => removeMember(member)}
                        >
                          Çıkar
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
