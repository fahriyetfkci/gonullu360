import { useState } from 'react';
import { Button, Empty, Icon, Meter, Notice, Section, Segments, Tag, Workspace } from '../components/workspace';
import { provinces } from '../features/coordinator/turkey';
import { errorMessage, formatDateTime, initials, Status, useApi, useDebounced } from '../features/coordinator/ui';
import VolunteerImport from '../features/coordinator/VolunteerImport';
import { apiClient } from '../services/client';
import './data-entry.css';

const initial = { name: '', city: '', gender: '', age: '', education: '', phone: '', email: '', address: '', coverLetter: '' };
const educations = ['İlkokul', 'Ortaokul', 'Lise', 'Üniversite', 'Yüksek Lisans', 'Mezun / Çalışan'];
const required = { name: 'Ad soyad', city: 'Şehir', gender: 'Cinsiyet', age: 'Yaş', education: 'Eğitim' };
const tones = { 'İşlem Bekliyor': 'info', 'İncelemede': 'warning', 'Reddedildi': 'danger' };

export default function DataEntryPage() {
  const [mode, setMode] = useState('single');
  const recent = useApi('/applications', { limit: 5 });
  return <Workspace title="Veri Girişi" subtitle="Tek bir başvuru kaydedin ya da hazır listenizi toplu yükleyin." actions={<Segments label="Giriş türü" value={mode} onChange={setMode} items={[{ id: 'single', label: 'Tek başvuru' }, { id: 'import', label: 'Toplu yükleme' }]} />}>
    {mode === 'single' ? <ApplicationForm recent={recent} /> : <VolunteerImport />}
  </Workspace>;
}

function ApplicationForm({ recent }) {
  const [form, setForm] = useState(initial), [saving, setSaving] = useState(false), [error, setError] = useState('');
  const change = event => setForm({ ...form, [event.target.name]: event.target.value });
  const name = useDebounced(form.name.trim(), 400);
  const searchable = name.length >= 5;
  const matches = useApi('/volunteers', { search: searchable ? name : '', limit: 3 });
  const similar = searchable && !matches.loading ? matches.data?.volunteers || [] : [];
  const missing = Object.keys(required).filter(key => !String(form[key]).trim());

  async function submit(event) {
    event.preventDefault(); setSaving(true); setError('');
    try {
      const response = await apiClient.post('/applications', { ...form, age: Number(form.age) });
      window.location.hash = `application/${response.data.data.id}`;
    } catch (err) { setError(errorMessage(err, 'Başvuru kaydedilemedi. Alanları kontrol edip tekrar deneyin.')); setSaving(false); }
  }

  return <div className="ws-cols">
    <form className="ws-panel" onSubmit={submit}>
      <div className="ws-formrow">
        <div><h2>Kişi</h2><p>Bu bölümdeki tüm alanlar zorunludur.</p></div>
        <div className="ws-grid">
          <label className="ws-field">Ad Soyad<input className="ws-input" name="name" required maxLength={200} autoComplete="off" value={form.name} onChange={change} /></label>
          {similar.length > 0 && <div className="entry-similar"><Icon name="alert" /><div><strong>Benzer isimde gönüllü var</strong>{similar.map(item => <a key={item.id} href={`#profile/${item.id}`} target="_blank" rel="noreferrer">{item.name}, {item.city}</a>)}</div></div>}
          <fieldset className="ws-field s8"><legend className="ws-legend">Cinsiyet</legend><div className="ws-choice">{['Kadın', 'Erkek'].map(value => <label key={value}><input type="radio" name="gender" required value={value} checked={form.gender === value} onChange={change} />{value}</label>)}</div></fieldset>
          <label className="ws-field s4">Yaş<input className="ws-input" name="age" type="number" min={1} max={120} required value={form.age} onChange={change} /></label>
          <label className="ws-field s6">Şehir<input className="ws-input" name="city" list="entry-cities" required maxLength={200} autoComplete="off" placeholder="Yazmaya başlayın" value={form.city} onChange={change} /></label>
          <datalist id="entry-cities">{provinces.map(item => <option key={item.name} value={item.name} />)}</datalist>
          <label className="ws-field s6">Eğitim Düzeyi<select className="ws-input" name="education" required value={form.education} onChange={change}><option value="">Seçin</option>{educations.map(value => <option key={value}>{value}</option>)}</select></label>
        </div>
      </div>
      <div className="ws-formrow">
        <div><h2>İletişim</h2><p>E-posta girilirse toplu gönderimlere de eklenebilir.</p></div>
        <div className="ws-grid">
          <label className="ws-field s6">Telefon<input className="ws-input" name="phone" type="tel" maxLength={40} placeholder="05XX XXX XX XX" value={form.phone} onChange={change} /></label>
          <label className="ws-field s6">E-posta<input className="ws-input" name="email" type="email" maxLength={200} placeholder="ad@ornek.com" value={form.email} onChange={change} /></label>
          <label className="ws-field">Adres<input className="ws-input" name="address" maxLength={4000} value={form.address} onChange={change} /></label>
        </div>
      </div>
      <div className="ws-formrow">
        <div><h2>Ön yazı</h2><p>Neden gönüllü olmak istiyor, ne yapabilir?</p></div>
        <label className="ws-field">Ön Yazı<textarea className="ws-input" name="coverLetter" maxLength={4000} value={form.coverLetter} onChange={change} /><small>İsteğe bağlı</small></label>
      </div>
      {error && <div style={{ marginBottom: 22 }}><Notice>{error}</Notice></div>}
      <div className="ws-formfoot"><span className="ws-hint">Kayıttan sonra başvuru inceleme sayfası açılır.</span><div className="ws-actions"><Button disabled={saving} onClick={() => { setForm(initial); setError(''); }}>Temizle</Button><Button primary type="submit" disabled={saving}>{saving ? 'Kaydediliyor…' : 'Başvuruyu Kaydet'}</Button></div></div>
    </form>

    <div className="ws-stack ws-sticky">
      <section className="entry-card" aria-label="Başvuru özeti">
        <div className="entry-card__top"><span aria-hidden="true">{form.name.trim() ? initials(form.name) : <Icon name="person" size={24} />}</span><div><h2>{form.name.trim() || 'Yeni başvuru'}</h2><p>{[form.city, form.age && `${form.age} yaşında`].filter(Boolean).join(', ') || 'Bilgiler girildikçe dolar'}</p></div></div>
        <div className="entry-card__progress"><p><span>Zorunlu bilgiler</span><b>{5 - missing.length} / 5</b></p><Meter value={5 - missing.length} max={5} tone={missing.length ? undefined : 'full'} /><small>{missing.length ? `Eksik: ${missing.map(key => required[key].toLocaleLowerCase('tr-TR')).join(', ')}` : 'Kaydetmeye hazır'}</small></div>
      </section>
      <Section title="Son başvurular" action={<a href="#applications">Tümü</a>}>
        <Status loading={recent.loading && !recent.data} error={recent.error} onRetry={recent.reload} />
        {recent.data?.applications?.length === 0 && <Empty title="Henüz başvuru yok" />}
        {recent.data?.applications?.length > 0 && <ul className="ws-rows">{recent.data.applications.map(item => <li key={item.id} className="entry-recent"><div><a href={`#application/${item.id}`}>{item.name}</a><small>{item.city} · {formatDateTime(item.applicationDate)}</small></div><Tag tone={tones[item.status]}>{item.status}</Tag></li>)}</ul>}
      </Section>
    </div>
  </div>;
}
