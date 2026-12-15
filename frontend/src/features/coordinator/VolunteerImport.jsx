import { useRef, useState } from 'react';
import { Button, Figures, Icon, Notice, Section, Tag } from '../../components/workspace';
import DataTable from '../../components/DataTable';
import { apiClient } from '../../services/client';
import { downloadCsv, volunteersFromCsv } from './csv';
import { errorMessage } from './ui';

const labels = { name: 'Ad Soyad', city: 'İl', gender: 'Cinsiyet', age: 'Yaş', education: 'Eğitim', phone: 'Telefon', email: 'E-posta', row: 'satır' };
const columns = ['name', 'city', 'gender', 'age', 'education', 'phone', 'email'];
const PREVIEW_ROWS = 10;
const problems = row => [...['name', 'city', 'gender'].filter(key => !row[key]), ...(Number.isInteger(row.age) && row.age >= 1 && row.age <= 120 ? [] : ['age'])];

export default function VolunteerImport() {
  const [rows, setRows] = useState(null), [fileName, setFileName] = useState(''), [result, setResult] = useState(null), [error, setError] = useState(''), [saving, setSaving] = useState(false), [over, setOver] = useState(false);
  const input = useRef(null);

  async function choose(file) {
    setRows(null); setResult(null); setError('');
    if (!file) return;
    try {
      const parsed = volunteersFromCsv(await file.text());
      if (!parsed.length) throw new Error('Dosyada gönüllü satırı yok.');
      if (parsed.length > 500) throw new Error('Tek seferde en fazla 500 gönüllü yüklenebilir.');
      setFileName(file.name); setRows(parsed);
    } catch (err) { setError(err.message); }
    finally { if (input.current) input.current.value = ''; }
  }
  async function upload() {
    setSaving(true); setError('');
    try { const response = await apiClient.post('/coordination/volunteers/import', { rows }); setResult(response.data.data); setRows(null); }
    catch (err) { setError(errorMessage(err, 'Liste yüklenemedi.')); }
    finally { setSaving(false); }
  }
  const faulty = rows?.filter(row => problems(row).length).length || 0;

  return <div className="ws-cols">
    <div className="ws-stack">
      <div className={`import-drop${over ? ' is-over' : ''}${rows ? ' is-compact' : ''}`} onDragOver={event => { event.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={event => { event.preventDefault(); setOver(false); choose(event.dataTransfer.files[0]); }}>
        <Icon name="upload" size={rows ? 22 : 30} />
        <div><h2>{rows ? fileName : 'Gönüllü listenizi buraya bırakın'}</h2><p>{rows ? `${rows.length} satır okundu` : 'CSV dosyası, tek seferde en fazla 500 kişi'}</p></div>
        <Button onClick={() => input.current?.click()}>{rows ? 'Başka dosya seç' : 'Dosya seç'}</Button>
        <input ref={input} hidden type="file" accept=".csv,text/csv" aria-label="CSV dosyası" onChange={event => choose(event.target.files[0])} />
      </div>
      {error && <Notice>{error}</Notice>}
      {result && <><Notice tone="success">{result.created} gönüllü eklendi. <a href="#volunteers">Listeyi aç</a></Notice>
        <Figures items={[{ label: 'Eklenen', value: result.created }, { label: 'Zaten kayıtlı, atlanan', value: result.duplicates }, { label: 'Hatalı satır', value: result.errors.length, tone: result.errors.length ? 'warning' : undefined }]} />
        {result.errors.length > 0 && <Section title="Eklenemeyen satırlar"><ul className="ws-rows">{result.errors.slice(0, 20).map(item => <li key={item.row}><strong>{item.row}. kayıt</strong> <span className="ws-muted">{item.fields.map(field => labels[field] || field).join(', ')} eksik veya geçersiz</span></li>)}</ul>{result.errors.length > 20 && <p className="ws-hint">ve {result.errors.length - 20} satır daha</p>}</Section>}</>}
      {rows && <Section flush title="Yüklemeden önce kontrol edin" note={rows.length > PREVIEW_ROWS ? `${rows.length} satırın ilk ${PREVIEW_ROWS} tanesi` : `${rows.length} satır`} action={faulty ? <Tag tone="warning">{faulty} satırda eksik var</Tag> : <Tag tone="success">Zorunlu alanlar tam</Tag>}>
        <DataTable className="ws-table"><thead><tr>{columns.map(key => <th key={key}>{labels[key]}</th>)}</tr></thead>
          <tbody>{rows.slice(0, PREVIEW_ROWS).map((row, index) => { const missing = problems(row); return <tr key={index}>{columns.map(key => <td key={key} className={missing.includes(key) ? 'is-missing' : ''}>{Number.isNaN(row[key]) ? 'Geçersiz' : row[key] || (missing.includes(key) ? 'Eksik' : '–')}</td>)}</tr>; })}</tbody></DataTable>
        <div className="import-foot"><span className="ws-muted">Eksik satırlar atlanır, kalanlar eklenir.</span><div className="ws-actions"><Button disabled={saving} onClick={() => setRows(null)}>Vazgeç</Button><Button primary disabled={saving} onClick={upload}>{saving ? 'Yükleniyor…' : 'Gönüllü olarak ekle'}</Button></div></div>
      </Section>}
    </div>

    <Section title="Dosya nasıl olmalı?" className="ws-sticky">
      <dl className="import-columns">{columns.map((key, index) => <div key={key}><dt>{labels[key]}</dt><dd className={index < 4 ? 'is-required' : ''}>{index < 4 ? 'Zorunlu' : 'İsteğe bağlı'}</dd></div>)}</dl>
      <p className="ws-muted" style={{ margin: '14px 0' }}>Excel’de “Farklı Kaydet” menüsünden “CSV UTF-8” türünü seçin. Telefonu veya e-postası sistemde olan kişiler ikinci kez eklenmez.</p>
      <Button icon="download" onClick={() => downloadCsv('gonullu-sablonu', [['Ad Soyad', 'İl', 'Cinsiyet', 'Yaş', 'Eğitim', 'Telefon', 'E-posta']])}>Boş şablonu indir</Button>
    </Section>
  </div>;
}
