/** Excel'in Türkçe kurulumunda doğrudan açılan, noktalı virgül ayraçlı UTF-8 CSV. */
export function toCsv(rows) {
  return '﻿' + rows.map(row => row.map(value => {
    let text = value === null || value === undefined ? '' : String(value);
    // Formül olarak çalışabilecek metinler etkisizleştirilir; sayılar olduğu gibi kalır.
    if (typeof value !== 'number' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return /[";\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  }).join(';')).join('\r\n');
}

export function downloadCsv(name, rows) {
  const url = URL.createObjectURL(new Blob([toCsv(rows)], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${name}-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export function parseCsv(source) {
  const text = source.replace(/^﻿/, '');
  const header = text.split(/\r?\n/, 1)[0];
  const delimiter = [';', '\t', ','].sort((a, b) => header.split(b).length - header.split(a).length)[0];
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') { cell += '"'; index += 1; }
      else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"' && cell === '') quoted = true;
    else if (char === delimiter) { row.push(cell); cell = ''; }
    else if (char === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; }
    else cell += char;
  }
  row.push(cell.replace(/\r$/, '')); rows.push(row);
  return rows.map(cells => cells.map(value => value.trim())).filter(cells => cells.some(Boolean));
}

const columns = {
  name: ['ad soyad', 'adsoyad', 'isim', 'ad'], city: ['il', 'şehir', 'sehir'], gender: ['cinsiyet'], age: ['yaş', 'yas'],
  education: ['eğitim', 'egitim', 'eğitim düzeyi'], phone: ['telefon', 'gsm'], email: ['e-posta', 'eposta', 'email', 'e-mail'],
};

/** Başlık satırındaki Türkçe sütun adlarını API alanlarına çevirir. */
export function volunteersFromCsv(source) {
  const [header = [], ...body] = parseCsv(source);
  const names = header.map(value => value.toLocaleLowerCase('tr-TR'));
  const indexes = Object.fromEntries(Object.entries(columns).map(([key, aliases]) => [key, names.findIndex(name => aliases.includes(name))]));
  const missing = ['name', 'city', 'gender', 'age'].filter(key => indexes[key] < 0);
  if (missing.length) throw new Error('Başlık satırında Ad Soyad, İl, Cinsiyet ve Yaş sütunları bulunmalıdır.');
  return body.map(cells => {
    const row = {};
    for (const [key, index] of Object.entries(indexes)) if (index >= 0 && cells[index]) row[key] = key === 'age' ? Number(cells[index]) : cells[index];
    return row;
  });
}
