import { useState } from 'react';
import DataTable from '../../components/DataTable';
import { apiClient } from '../../services/client';
import { useAuth } from '../auth/AuthProvider';
import { Badge, Card, errorMessage, formatDateTime, Page, Person, Status, Tabs, useApi } from './ui';

export const roleLabels = { ADMIN: 'Yönetici', PRESIDENT: 'Genel Başkan', COORDINATOR: 'Gönüllü Koordinatörü', VOLUNTEER: 'Gönüllü' };
const tones = { ADMIN: 'success', PRESIDENT: 'success', COORDINATOR: 'info' };
// [yetki, yönetici, genel başkan, koordinatör, gönüllü] — sunucudaki authorize() kurallarıyla aynı olmalıdır.
const matrix = [
  ['Gönüllü ekleme, düzenleme, silme', 1, 1, 1, 0], ['Toplu gönüllü yükleme', 1, 1, 1, 0], ['Gönüllü gruplama', 1, 1, 1, 0], ['Başvuru inceleme ve onaylama', 1, 1, 1, 0],
  ['Etkinlik yönetimi ve katılım girişi', 1, 1, 1, 0], ['Form yönetimi', 1, 1, 1, 0], ['Toplu e-posta gönderme', 1, 1, 1, 0], ['Rapor görüntüleme ve dışa aktarma', 1, 1, 1, 0],
  ['Kullanıcıları görüntüleme', 1, 1, 1, 0], ['Kullanıcı rolü atama', 1, 1, 0, 0], ['Kendi profilini düzenleme', 1, 1, 1, 1],
];

export function UsersPage() {
  const { user: current } = useAuth();
  const isAdmin = ['ADMIN', 'PRESIDENT'].includes(current?.role);
  const { data: users, loading, error, reload } = useApi('/coordination/users');
  const [tab, setTab] = useState('users'), [busy, setBusy] = useState(false), [actionError, setActionError] = useState('');
  async function changeRole(user, role) {
    if (!window.confirm(`${user.name} kullanıcısının rolü “${roleLabels[role]}” yapılsın mı? Açık oturumları kapatılır.`)) return;
    setBusy(true); setActionError('');
    try { await apiClient.patch(`/coordination/users/${user.id}/role`, { role }); reload(); }
    catch (err) { setActionError(errorMessage(err, 'Rol değiştirilemedi.')); }
    finally { setBusy(false); }
  }
  return <Page title="Kullanıcılar ve Yetkiler" subtitle={isAdmin ? 'Kurum kullanıcılarının rollerini yönetin' : 'Rol değişikliklerini yalnızca yönetici yapabilir'}>
    <Tabs value={tab} onChange={setTab} items={[{ id: 'users', label: 'Kullanıcılar', count: users?.length || 0 }, { id: 'matrix', label: 'Rol ve yetki matrisi' }]} />
    <Status error={actionError} />
    {tab === 'users' ? <Card flush><Status loading={loading && !users} error={error} onRetry={reload} />
      {users && <DataTable className="coord-table"><thead><tr><th>Kullanıcı</th><th>Rol</th><th>Son giriş</th><th>Durum</th></tr></thead>
        <tbody>{users.map(user => <tr key={user.id}><td><Person name={user.name} note={user.email} /></td>
          <td>{isAdmin && user.id !== current.id ? <select className="coord-input" aria-label={`${user.name} rolü`} disabled={busy} value={user.role} onChange={event => changeRole(user, event.target.value)}>{Object.entries(roleLabels).map(([role, label]) => <option key={role} value={role}>{label}</option>)}</select> : <Badge tone={tones[user.role]}>{roleLabels[user.role] || user.role}</Badge>}</td>
          <td>{formatDateTime(user.lastLoginAt)}</td><td><Badge tone={user.isActive && user.isVerified ? 'success' : 'warning'}>{!user.isActive ? 'Pasif' : user.isVerified ? 'Aktif' : 'E-posta doğrulanmadı'}</Badge></td></tr>)}</tbody>
      </DataTable>}
    </Card> : <Card flush><DataTable className="coord-table coord-matrix"><thead><tr><th>Yetki</th>{Object.values(roleLabels).map(label => <th key={label}>{label}</th>)}</tr></thead>
      <tbody>{matrix.map(([label, ...allowed]) => <tr key={label}><td>{label}</td>{allowed.map((value, index) => <td key={index}>{value ? 'Var' : '—'}</td>)}</tr>)}</tbody></DataTable></Card>}
  </Page>;
}
