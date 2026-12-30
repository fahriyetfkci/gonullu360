const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { resolveProvinceIdFromList } = require('../dist/utils/provinceMapping');

const provinces = [
  { id: 34, name: 'İstanbul' },
  { id: 6, name: 'Ankara' },
  { id: 35, name: 'İzmir' },
  { id: 41, name: 'Kocaeli' },
  { id: 16, name: 'Bursa' },
  { id: 58, name: 'Sivas' },
  { id: 7, name: 'Antalya' },
  { id: 42, name: 'Konya' },
];

test('şehir adını büyük/küçük harf ve boşluklardan bağımsız olarak doğru il id’sine eşler', () => {
  assert.equal(resolveProvinceIdFromList(provinces, 'İstanbul'), 34);
  assert.equal(resolveProvinceIdFromList(provinces, '  İSTANBUL  '), 34);
  assert.equal(resolveProvinceIdFromList(provinces, 'Ankara'), 6);
  assert.equal(resolveProvinceIdFromList(provinces, 'İzmir'), 35);
  assert.equal(resolveProvinceIdFromList(provinces, 'Kocaeli'), 41);
  assert.equal(resolveProvinceIdFromList(provinces, 'Bursa'), 16);
  assert.equal(resolveProvinceIdFromList(provinces, 'Sivas'), 58);
  assert.equal(resolveProvinceIdFromList(provinces, 'Antalya'), 7);
  assert.equal(resolveProvinceIdFromList(provinces, 'Konya'), 42);
});

test('bilinmeyen, boş veya birden fazla ille eşleşen şehir için yanlış il atamaz', () => {
  assert.equal(resolveProvinceIdFromList(provinces, 'Bilinmeyen Şehir'), null);
  assert.equal(resolveProvinceIdFromList(provinces, ''), null);
  assert.equal(resolveProvinceIdFromList(provinces, '   '), null);
  assert.equal(resolveProvinceIdFromList(provinces, null), null);
  assert.equal(resolveProvinceIdFromList(provinces, undefined), null);
  assert.equal(resolveProvinceIdFromList([...provinces, { id: 99, name: 'İstanbul' }], 'İstanbul'), null);
});

test('demo snapshot başvurularında İstanbul kayıtları 34 kapsamına girer, diğer iller karışmaz', () => {
  const snapshotPath = path.resolve(__dirname, '..', 'prisma', 'demo-snapshot.json');
  const snapshot = JSON.parse(fs.readFileSync(snapshotPath, 'utf8'));
  const mapped = snapshot.applications.map(application => ({
    ...application,
    provinceId: resolveProvinceIdFromList(provinces, application.city),
  }));

  const istanbulApplications = mapped.filter(application => application.city === 'İstanbul');
  assert.equal(istanbulApplications.length, 4);
  assert.ok(istanbulApplications.every(application => application.provinceId === 34));

  const istanbulProvinceApplications = mapped.filter(application => application.provinceId === 34);
  assert.equal(istanbulProvinceApplications.length, 4);
  assert.ok(istanbulProvinceApplications.every(application => application.city === 'İstanbul'));
  assert.ok(mapped.filter(application => application.city !== 'İstanbul').every(application => application.provinceId !== 34));

  for (const [city, expectedProvinceId] of [['Ankara', 6], ['İzmir', 35], ['Kocaeli', 41], ['Bursa', 16], ['Sivas', 58], ['Antalya', 7], ['Konya', 42]]) {
    const cityApplications = mapped.filter(application => application.city === city);
    assert.ok(cityApplications.length > 0, `${city} başvurusu snapshot'ta bulunmalıdır`);
    assert.ok(cityApplications.every(application => application.provinceId === expectedProvinceId));
  }

  // IL İstanbul sorgusunun provinceId filtresiyle yalnızca İstanbul başvurularını döndürdüğünü doğrula.
  const visibleToIstanbul = mapped.filter(application => application.provinceId === 34);
  assert.equal(visibleToIstanbul.length, 4);
  assert.ok(visibleToIstanbul.every(application => application.city === 'İstanbul'));
});
