const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../dist/index').default;

let server;
let baseUrl;

before(async () => {
  await new Promise(resolve => {
    server = app.listen(0, '127.0.0.1', () => {
      baseUrl = `http://127.0.0.1:${server.address().port}/api`;
      resolve();
    });
  });
});

after(async () => {
  await new Promise(resolve => server.close(resolve));
});

const list = async (query = '') => {
  const response = await fetch(`${baseUrl}/applications?page=1&limit=100${query}`);
  assert.equal(response.status, 200);
  return response.json();
};

test('başvuru listesi durum filtresini sunucuda uygular', async () => {
  const all = await list();
  const pending = await list(`&status=${encodeURIComponent('İşlem Bekliyor')}`);

  assert.ok(pending.applications.every(item => item.status === 'İşlem Bekliyor'), 'yalnızca İşlem Bekliyor kayıtları dönmeli');
  assert.ok(pending.pagination.total <= all.pagination.total, 'filtreli toplam, genel toplamdan büyük olamaz');

  const statuses = ['İşlem Bekliyor', 'Reddedildi', 'Aktif Gönüllü'];
  const totals = await Promise.all(statuses.map(status => list(`&status=${encodeURIComponent(status)}`).then(data => data.pagination.total)));
  assert.ok(totals.reduce((sum, value) => sum + value, 0) <= all.pagination.total);
});

test('"Tümü" ya da boş durum filtresi tüm başvuruları döndürür', async () => {
  const all = await list();
  const tumu = await list(`&status=${encodeURIComponent('Tümü')}`);
  const empty = await list('&status=');
  assert.equal(tumu.pagination.total, all.pagination.total);
  assert.equal(empty.pagination.total, all.pagination.total);
});
