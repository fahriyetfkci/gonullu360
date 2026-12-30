import React, { useCallback, useEffect, useState } from 'react';
import { G360Dialog } from '../../components/G360PageShell';
import { PlatformIcon } from './PlatformSidebar';
import {
  addOrganizationUser, createOrganization, deleteOrganization, errorMessage, getOrganizations, getPlans, updateOrganization,
} from './platformApi';
import { takeSupportNotice } from './supportMode';
import {
  ActionMenu, CITIES, ConfirmDialog, Field, ORG_STATUS, ORG_TYPES, PageHeader, StatusBadge, TemporaryPassword, formatDate, formatMoney, formatNumber, toInputDate,
} from './platformUi';

export default function OrganizationsPage({ onChanged }) {
  const [organizations, setOrganizations] = useState([]);
  const [plans, setPlans] = useState([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('loading');
  const [notice, setNotice] = useState(takeSupportNotice);
  const [dialog, setDialog] = useState(null); // { type: 'create' | 'edit' | 'user' | 'delete' | 'suspend', org }

  const load = useCallback(() => {
    setStatus('loading');
    Promise.all([getOrganizations(search), getPlans()])
      .then(([orgs, planList]) => { setOrganizations(orgs); setPlans(planList); setStatus('ready'); })
      .catch(() => setStatus('error'));
  }, [search]);

  useEffect(() => {
    const timer = setTimeout(load, 250);
    return () => clearTimeout(timer);
  }, [load]);

  const done = message => { setDialog(null); setNotice(message); load(); onChanged?.(); };

  return (
    <div className="pf-stack">
      <PageHeader
        title="STK Yönetimi" subtitle="Platformdaki kurumlar, abonelikleri ve erişimleri"
        actions={<button type="button" className="g360-btn g360-btn--primary" onClick={() => setDialog({ type: 'create' })}>+ Yeni STK</button>}
      />
      {notice && <div className="g360-alert g360-alert--success">{notice}</div>}

      <section className="g360-card">
        <div className="g360-card-head pf-head-wrap">
          <div><h2>STK’lar</h2><p className="g360-card-sub">{organizations.length} kurum</p></div>
          <input className="g360-input pf-search-input" placeholder="STK ara (ad, adres, il)" aria-label="STK ara" value={search} onChange={event => setSearch(event.target.value)} />
        </div>
        {status === 'loading' && !organizations.length && <div className="g360-empty">STK’lar yükleniyor…</div>}
        {status === 'error' && <div className="g360-alert g360-alert--error">STK listesi alınamadı.</div>}
        {(status === 'ready' || organizations.length > 0) && (
          <div className="g360-table-wrap">
            <table className="g360-table">
              <thead><tr><th>STK</th><th>Paket</th><th>Durum</th><th className="pf-num">Gönüllü</th><th className="pf-num">Kullanıcı</th><th>Abonelik bitişi</th><th>Kayıt</th><th /></tr></thead>
              <tbody>
                {organizations.map(org => (
                  <tr key={org.id}>
                    <td>
                      <span className="pf-cell-org">
                        <span className="pf-org-avatar"><PlatformIcon name="building" size={16} /></span>
                        <span><strong>{org.name}</strong><small>gonullu360.com/{org.slug}{org.city ? ` · ${org.city}` : ''}</small></span>
                      </span>
                    </td>
                    <td>{org.subscription?.planName || '—'}</td>
                    <td><StatusBadge map={ORG_STATUS} value={org.status} /></td>
                    <td className="pf-num">{formatNumber(org.volunteerCount)}</td>
                    <td className="pf-num">{formatNumber(org.userCount)}</td>
                    <td>{formatDate(org.subscription?.endsAt)}</td>
                    <td className="pf-muted">{formatDate(org.createdAt)}</td>
                    <td>
                      <span className="pf-row-actions">
                      <button type="button" className="g360-btn g360-btn--sm" disabled={org.status === 'SUSPENDED'}
                        title={org.status === 'SUSPENDED' ? 'Askıdaki STK için destek modu açılamaz' : 'STK’daki hesapları listele ve demo olarak gir'}
                        onClick={() => { window.location.hash = `orgs/${org.id}/support`; }}>
                        Destek modu
                      </button>
                      <ActionMenu items={[
                        { label: 'Abonelik ve bilgileri düzenle', onClick: () => setDialog({ type: 'edit', org }) },
                        { label: 'Kullanıcı ekle', onClick: () => setDialog({ type: 'user', org }) },
                        { label: org.status === 'SUSPENDED' ? 'Askıdan çıkar' : 'Askıya al', onClick: () => setDialog({ type: 'suspend', org }) },
                        { label: 'STK’yı sil', danger: true, onClick: () => setDialog({ type: 'delete', org }) },
                      ]} />
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {status === 'ready' && !organizations.length && <div className="g360-empty">{search ? 'Aramaya uyan STK yok.' : 'Henüz STK yok.'}</div>}
          </div>
        )}
      </section>

      {dialog?.type === 'create' && <CreateOrganizationDialog plans={plans} onClose={() => setDialog(null)} onDone={() => { load(); onChanged?.(); }} />}
      {dialog?.type === 'edit' && <EditOrganizationDialog org={dialog.org} plans={plans} onClose={() => setDialog(null)} onDone={() => done('STK bilgileri kaydedildi.')} />}
      {dialog?.type === 'user' && <AddUserDialog org={dialog.org} onClose={() => setDialog(null)} onDone={load} />}
      {dialog?.type === 'suspend' && <SuspendDialog org={dialog.org} onClose={() => setDialog(null)} onDone={done} />}
      {dialog?.type === 'delete' && <DeleteDialog org={dialog.org} onClose={() => setDialog(null)} onDone={done} />}
    </div>
  );
}

function CreateOrganizationDialog({ plans, onClose, onDone }) {
  const [form, setForm] = useState({ name: '', type: 'Dernek', city: '', planId: plans[0]?.id || '', trial: true, presidentName: '', presidentEmail: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const set = key => event => setForm({ ...form, [key]: event.target.value });

  const submit = async () => {
    setError('');
    if (!form.name.trim() || !form.presidentName.trim() || !/^\S+@\S+\.\S+$/.test(form.presidentEmail)) { setError('Kurum adı, Genel Başkan adı ve geçerli e-posta zorunludur.'); return; }
    if (!form.planId) { setError('Önce Paketler sayfasından bir paket oluşturun.'); return; }
    setBusy(true);
    try { setResult(await createOrganization(form)); onDone(); } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };

  if (result) {
    return (
      <G360Dialog title="STK oluşturuldu" onClose={onClose} footer={<button type="button" className="g360-btn g360-btn--primary" onClick={onClose}>Tamam</button>}>
        <p className="pf-dialog-text"><strong>{result.organization.name}</strong> oluşturuldu. Panel adresi: <code>gonullu360.com/{result.organization.slug}</code></p>
        <TemporaryPassword password={result.temporaryPassword} note={`Genel Başkan (${form.presidentEmail}) için geçici parola. İlk girişte değiştirmesini isteyin; bu parola bir daha gösterilmez.`} />
      </G360Dialog>
    );
  }

  return (
    <G360Dialog title="Yeni STK oluştur" wide onClose={onClose} footer={(
      <>
        {error && <span className="g360-feedback pf-error-text">{error}</span>}
        <button type="button" className="g360-btn" onClick={onClose}>Vazgeç</button>
        <button type="button" className="g360-btn g360-btn--primary" disabled={busy} onClick={submit}>{busy ? 'Oluşturuluyor…' : 'Oluştur'}</button>
      </>
    )}>
      <div className="pf-form-grid">
        <Field label="Kurum adı" wide><input className="g360-input" value={form.name} onChange={set('name')} /></Field>
        <Field label="Tür"><select className="g360-select g360-input" value={form.type} onChange={set('type')}>{ORG_TYPES.map(item => <option key={item}>{item}</option>)}</select></Field>
        <Field label="Merkez il"><select className="g360-select g360-input" value={form.city} onChange={set('city')}><option value="">Seçin</option>{CITIES.map(item => <option key={item}>{item}</option>)}</select></Field>
        <Field label="Paket"><select className="g360-select g360-input" value={form.planId} onChange={set('planId')}>{plans.map(plan => <option key={plan.id} value={plan.id}>{plan.name} ({formatMoney(plan.price)})</option>)}</select></Field>
        <Field label="Başlangıç">
          <select className="g360-select g360-input" value={form.trial ? 'trial' : 'paid'} onChange={event => setForm({ ...form, trial: event.target.value === 'trial' })}>
            <option value="trial">14 günlük deneme</option><option value="paid">Ücretli (1 yıl)</option>
          </select>
        </Field>
        <Field label="Genel Başkan adı"><input className="g360-input" value={form.presidentName} onChange={set('presidentName')} /></Field>
        <Field label="Genel Başkan e-postası"><input className="g360-input" type="email" value={form.presidentEmail} onChange={set('presidentEmail')} /></Field>
      </div>
      <p className="pf-hint">Genel Başkan için geçici parola, oluşturma sonrasında bir kez gösterilir.</p>
    </G360Dialog>
  );
}

function EditOrganizationDialog({ org, plans, onClose, onDone }) {
  const sub = org.subscription || {};
  const [form, setForm] = useState({
    name: org.name, slug: org.slug, type: org.type || '', city: org.city || '', contactEmail: org.contactEmail || '', status: org.status,
    planId: sub.planId || plans[0]?.id || '', startsAt: toInputDate(sub.startsAt || new Date()), endsAt: toInputDate(sub.endsAt || new Date(Date.now() + 365 * 864e5)),
    price: sub.price ?? plans[0]?.price ?? 0, period: sub.period || 'Yıllık',
  });
  const [createInvoice, setCreateInvoice] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = key => event => setForm({ ...form, [key]: event.target.value });

  const changePlan = event => {
    const plan = plans.find(item => item.id === event.target.value);
    setForm({ ...form, planId: event.target.value, price: plan?.price ?? form.price, period: plan?.period || form.period });
  };

  const submit = async () => {
    setError('');
    if (!form.planId) { setError('Paket seçin.'); return; }
    setBusy(true);
    try {
      await updateOrganization(org.id, {
        name: form.name, slug: form.slug, type: form.type || null, city: form.city || null, contactEmail: form.contactEmail || null, status: form.status,
        subscription: { planId: form.planId, startsAt: form.startsAt, endsAt: form.endsAt, price: Number(form.price) || 0, period: form.period },
        createInvoice,
      });
      onDone();
    } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };

  return (
    <G360Dialog title={org.name} subtitle="Abonelik ve kurum bilgileri" wide onClose={onClose} footer={(
      <>
        {error && <span className="g360-feedback pf-error-text">{error}</span>}
        <button type="button" className="g360-btn" onClick={onClose}>Vazgeç</button>
        <button type="button" className="g360-btn g360-btn--primary" disabled={busy} onClick={submit}>{busy ? 'Kaydediliyor…' : 'Kaydet'}</button>
      </>
    )}>
      <div className="pf-form-grid">
        <Field label="Kurum adı"><input className="g360-input" value={form.name} onChange={set('name')} /></Field>
        <Field label="Panel adresi" hint="gonullu360.com/…"><input className="g360-input" value={form.slug} onChange={set('slug')} /></Field>
        <Field label="Tür"><select className="g360-input" value={form.type} onChange={set('type')}><option value="">—</option>{ORG_TYPES.map(item => <option key={item}>{item}</option>)}</select></Field>
        <Field label="Merkez il"><select className="g360-input" value={form.city} onChange={set('city')}><option value="">—</option>{CITIES.map(item => <option key={item}>{item}</option>)}</select></Field>
        <Field label="İletişim e-postası"><input className="g360-input" type="email" value={form.contactEmail} onChange={set('contactEmail')} /></Field>
        <Field label="Durum">
          <select className="g360-input" value={form.status} onChange={set('status')}>
            {Object.entries(ORG_STATUS).map(([value, item]) => <option key={value} value={value}>{item.label}</option>)}
          </select>
        </Field>
        <Field label="Paket"><select className="g360-input" value={form.planId} onChange={changePlan}>{plans.map(plan => <option key={plan.id} value={plan.id}>{plan.name} ({formatMoney(plan.price)})</option>)}</select></Field>
        <Field label="Dönem"><input className="g360-input" value={form.period} onChange={set('period')} /></Field>
        <Field label="Başlangıç"><input className="g360-input" type="date" value={form.startsAt} onChange={set('startsAt')} /></Field>
        <Field label="Bitiş"><input className="g360-input" type="date" value={form.endsAt} onChange={set('endsAt')} /></Field>
        <Field label="Ücret ($)"><input className="g360-input" type="number" min="0" value={form.price} onChange={set('price')} /></Field>
      </div>
      <label className="g360-switch pf-mt">
        <input type="checkbox" checked={createInvoice} onChange={event => setCreateInvoice(event.target.checked)} /><i />
        Bu güncelleme için ödenmiş fatura kaydı oluştur
      </label>
    </G360Dialog>
  );
}

function AddUserDialog({ org, onClose, onDone }) {
  const [form, setForm] = useState({ name: '', email: '', phone: '', jobTitle: '', role: 'ADMIN' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [password, setPassword] = useState('');
  const set = key => event => setForm({ ...form, [key]: event.target.value });

  const submit = async () => {
    setError('');
    if (!form.name.trim() || !/^\S+@\S+\.\S+$/.test(form.email)) { setError('Ad soyad ve geçerli bir e-posta girin.'); return; }
    setBusy(true);
    try { const result = await addOrganizationUser(org.id, form); setPassword(result.temporaryPassword); onDone(); } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };

  return (
    <G360Dialog title="Kullanıcı ekle" subtitle={org.name} onClose={onClose} footer={password ? (
      <button type="button" className="g360-btn g360-btn--primary" onClick={onClose}>Tamam</button>
    ) : (
      <>
        {error && <span className="g360-feedback pf-error-text">{error}</span>}
        <button type="button" className="g360-btn" onClick={onClose}>Vazgeç</button>
        <button type="button" className="g360-btn g360-btn--primary" disabled={busy} onClick={submit}>{busy ? 'Ekleniyor…' : 'Ekle'}</button>
      </>
    )}>
      {password ? <TemporaryPassword password={password} note={`${form.email} için geçici parola. Bu parola bir daha gösterilmez.`} /> : (
        <div className="pf-form-grid">
          <Field label="Ad soyad"><input className="g360-input" value={form.name} onChange={set('name')} /></Field>
          <Field label="E-posta"><input className="g360-input" type="email" value={form.email} onChange={set('email')} /></Field>
          <Field label="Telefon"><input className="g360-input" value={form.phone} onChange={set('phone')} /></Field>
          <Field label="Unvan"><input className="g360-input" value={form.jobTitle} onChange={set('jobTitle')} placeholder="Örn. İstanbul İl Başkanı" list="pf-title-options" /></Field>
          <datalist id="pf-title-options">{['Genel Başkan', 'Gönüllü Koordinatörü', 'Bölge Başkanı', 'İl Başkanı', 'İl Gönüllü Sorumlusu'].map(title => <option key={title} value={title} />)}</datalist>
          <Field label="Rol">
            <select className="g360-input" value={form.role} onChange={set('role')}>
              <option value="ADMIN">Yönetici</option><option value="VOLUNTEER">Gönüllü</option>
            </select>
          </Field>
        </div>
      )}
    </G360Dialog>
  );
}

function SuspendDialog({ org, onClose, onDone }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const suspended = org.status === 'SUSPENDED';
  const confirm = async () => {
    setBusy(true); setError('');
    try {
      const status = suspended ? (org.subscription?.status === 'TRIAL' ? 'TRIAL' : 'ACTIVE') : 'SUSPENDED';
      await updateOrganization(org.id, { status });
      onDone(suspended ? `${org.name} erişimi açıldı.` : `${org.name} askıya alındı.`);
    } catch (err) { setError(errorMessage(err)); setBusy(false); }
  };
  return (
    <ConfirmDialog
      title={suspended ? 'Askıdan çıkarılsın mı?' : 'STK askıya alınsın mı?'}
      message={suspended ? `${org.name} kullanıcıları yeniden giriş yapabilecek.` : `${org.name} kullanıcıları panele giriş yapamaz ve açık oturumları kapatılır. Veriler silinmez.`}
      confirmLabel={suspended ? 'Askıdan çıkar' : 'Askıya al'}
      danger={!suspended} busy={busy} error={error} onConfirm={confirm} onClose={onClose}
    />
  );
}

function DeleteDialog({ org, onClose, onDone }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const confirm = async () => {
    setBusy(true); setError('');
    try { await deleteOrganization(org.id); onDone(`${org.name} silindi.`); } catch (err) { setError(errorMessage(err)); setBusy(false); }
  };
  return (
    <ConfirmDialog
      title={`${org.name} silinsin mi?`}
      message="Yalnızca gönüllü, etkinlik veya form kaydı olmayan STK’lar silinebilir; kullanıcıları da silinir. Bu işlem geri alınamaz. Veri içeren STK’lar için askıya almayı kullanın."
      confirmLabel="Kalıcı olarak sil" danger busy={busy} error={error} onConfirm={confirm} onClose={onClose}
    />
  );
}
