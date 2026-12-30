// Excel'in Türkçe kurulumunda doğrudan açılan, noktalı virgül ayraçlı UTF-8 CSV.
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
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
