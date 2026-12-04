const { test } = require('node:test');
const assert = require('node:assert/strict');
const { normalizeVolunteerImportRows } = require('../dist/db/volunteerImport');

test('geçerli satırları normalize eder', () => {
  const { rows, errors } = normalizeVolunteerImportRows([
    { name: ' Ayşe ', city: ' Ankara ', gender: 'Kadın', age: '24', education: 'Lisans' },
    { name: 'Mehmet', city: 'İzmir', gender: 'Erkek', age: 31, education: '' },
  ]);

  assert.equal(errors.length, 0);
  assert.deepEqual(rows, [
    { name: 'Ayşe', city: 'Ankara', gender: 'Kadın', age: 24, education: 'Lisans' },
    { name: 'Mehmet', city: 'İzmir', gender: 'Erkek', age: 31, education: 'Ön Lisans' },
  ]);
});

test('eksik ve geçersiz alanları satır bazında raporlar', () => {
  const { rows, errors } = normalizeVolunteerImportRows([
    { name: '', city: 'Ankara', gender: 'Kadın', age: 24 },
    { name: 'Ali', city: '', gender: 'Erkek', age: 30 },
    { name: 'Veli', city: 'Bursa', gender: 'Erkek', age: 0 },
    { name: 'Ayşe', city: 'Ankara', gender: 'Kadın', age: 24 },
  ]);

  assert.equal(rows.length, 1);
  assert.equal(errors.length, 3);
  assert.deepEqual(errors.map(error => error.index), [0, 1, 2]);
});
