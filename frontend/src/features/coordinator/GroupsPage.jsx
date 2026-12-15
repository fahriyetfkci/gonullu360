import { useRef, useState } from 'react';
import DataTable from '../../components/DataTable';
import { apiClient } from '../../services/client';
import { Badge, Card, errorMessage, Page, Person, Stats, Status, useApi, useDebounced } from './ui';

export default function GroupsPage() {
  const { data: groups, loading, error, reload } = useApi('/coordination/groups');
  const [selectedId, setSelectedId] = useState(null), [form, setForm] = useState(null), [formError, setFormError] = useState(''), [saving, setSaving] = useState(false);
  const detail = useRef(null);
  const selected = groups?.find(group => group.id === selectedId) || groups?.[0];

  // Dar ekranda ayrıntı listenin altında kalır; seçilince oraya kaydırılır.
  function select(id) {
    setSelectedId(id);
    if (window.matchMedia?.('(max-width: 1100px)')?.matches) requestAnimationFrame(() => detail.current?.scrollIntoView({ behavior: 'smooth' }));
  }

  async function create(event) {
    event.preventDefault(); setSaving(true); setFormError('');
    try {
      const response = await apiClient.post('/coordination/groups', form);
      setSelectedId(response.data.data.id); setForm(null); reload();
    } catch (err) { setFormError(errorMessage(err, 'Grup oluşturulamadı.')); }
    finally { setSaving(false); }
  }

  return <Page title="Gönüllü Gruplama" subtitle="Gruplar etkinliklerde ve toplu gönderimlerde kullanılır" actions={<button type="button" className="coord-btn is-primary" onClick={() => setForm(form ? null : { name: '', color: '#0f9b8e' })}>{form ? 'Vazgeç' : 'Yeni grup'}</button>}>
    {form && <Card title="Yeni grup"><form className="coord-filters" onSubmit={create}>
      <input className="coord-input" aria-label="Grup adı" placeholder="Grup adı" required minLength={2} maxLength={80} value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} />
      <input className="coord-input" type="color" aria-label="Grup rengi" value={form.color} onChange={event => setForm({ ...form, color: event.target.value })} />
      <button className="coord-btn is-primary" disabled={saving}>Kaydet</button>
    </form><Status error={formError} /></Card>}
    <Status loading={loading && !groups} error={error} onRetry={reload} empty={groups && !groups.length && 'Henüz grup yok.'} />
    {selected && <div className="coord-split">
      <Card title="Gruplar" subtitle={`${groups.length} grup`}><ul className="coord-list">{groups.map(group => <li key={group.id}><button type="button" aria-current={group.id === selected.id} onClick={() => select(group.id)}><i className="coord-dot" style={{ background: group.color }} /><span className="is-grow">{group.name}</span><strong>{group.memberCount}</strong></button></li>)}</ul></Card>
      <div ref={detail} className="coord-anchor"><GroupDetail key={selected.id} group={selected} onChanged={reload} /></div>
    </div>}
  </Page>;
}

function GroupDetail({ group, onChanged }) {
  const { data: members, loading, error, reload } = useApi(`/coordination/groups/${group.id}/members`);
  const [text, setText] = useState(''), [busy, setBusy] = useState(false), [actionError, setActionError] = useState('');
  const query = useDebounced(text.trim());
  const results = useApi('/volunteers', { search: query, limit: 10 });
  const memberIds = new Set(members?.map(member => member.id));
  const candidates = query.length >= 2 ? results.data?.volunteers.filter(row => !memberIds.has(row.id)) || [] : [];

  async function act(request) {
    setBusy(true); setActionError('');
    try { await request(); reload(); onChanged(); return true; }
    catch (err) { setActionError(errorMessage(err)); return false; }
    finally { setBusy(false); }
  }
  const base = `/coordination/groups/${group.id}`;

  return <div className="coord-stack">
    <Card title={group.name} subtitle={`${group.eventCount} etkinlikte kullanılıyor`} action={<button type="button" className="coord-btn is-small is-danger" disabled={busy || group.eventCount > 0} title={group.eventCount > 0 ? 'Etkinliklerde kullanılan grup silinemez' : undefined} onClick={() => { if (window.confirm(`${group.name} grubu silinsin mi? Gönüllüler silinmez.`)) act(() => apiClient.delete(base)); }}>Grubu sil</button>}>
      <Stats items={[
        { label: 'Üye', value: members?.length }, { label: 'Aktif', value: members?.filter(member => member.active).length },
        { label: 'Ortalama yaş', value: members?.length ? Math.round(members.reduce((sum, member) => sum + member.age, 0) / members.length) : '—' },
      ]} />
    </Card>
    <Card title="Üye ekle">
      <input className="coord-input" style={{ width: '100%' }} type="search" aria-label="Gruba eklenecek gönüllü" placeholder="Gönüllü adı yazın" value={text} onChange={event => setText(event.target.value)} />
      {query.length >= 2 && <Status loading={results.loading} error={results.error} empty={!results.loading && !candidates.length && 'Eklenebilecek gönüllü bulunamadı.'} />}
      {!results.loading && <ul className="coord-list">{candidates.map(row => <li key={row.id}><button type="button" disabled={busy} onClick={() => act(() => apiClient.post(`${base}/members`, { volunteerIds: [row.id] }))}><span className="is-grow"><strong>{row.name}</strong><small>{row.city} · {row.education}</small></span><span>+ Ekle</span></button></li>)}</ul>}
      <Status error={actionError} />
    </Card>
    <Card title="Üyeler" flush><Status loading={loading && !members} error={error} onRetry={reload} empty={members && !members.length && 'Bu grupta henüz üye yok.'} />
      {members?.length > 0 && <DataTable className="coord-table">
        <thead><tr><th>Gönüllü</th><th>İl</th><th>Eğitim</th><th className="is-num">Yaş</th><th>Durum</th><th><span hidden>İşlem</span></th></tr></thead>
        <tbody>{members.map(member => <tr key={member.id}><td><Person name={member.name} href={`#profile/${member.id}`} /></td><td>{member.city}</td><td>{member.education}</td><td className="is-num">{member.age}</td><td><Badge tone={member.active ? 'success' : 'neutral'}>{member.active ? 'Aktif' : 'Pasif'}</Badge></td><td><button type="button" className="coord-btn is-small" disabled={busy} aria-label={`${member.name} gruptan çıkar`} onClick={() => act(() => apiClient.delete(`${base}/members/${member.id}`))}>Çıkar</button></td></tr>)}</tbody>
      </DataTable>}
    </Card>
  </div>;
}
