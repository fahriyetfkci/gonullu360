const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

// Demo veritabanını korumak için testler yalnızca adında "test" geçen, localhost'taki
// ayrı bir TEST_DATABASE_URL üzerinde çalışır. Demo veritabanı kesinlikle reddedilir.
function isSafeTestDatabaseUrl(value) {
  if (!value) return false;
  try {
    const url = new URL(value);
    const databaseName = url.pathname.replace(/^\//, '');
    if (!databaseName) return false;
    if (databaseName === 'gonullu360_province_dev' || databaseName === 'gonullu360') return false;
    if (!/test/i.test(databaseName)) return false;
    return ['localhost', '127.0.0.1'].includes(url.hostname);
  } catch {
    return false;
  }
}

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const ENABLED = isSafeTestDatabaseUrl(TEST_DATABASE_URL);

if (!ENABLED) {
  test('başvuru listesi durum filtresi entegrasyon testleri', {
    skip: 'Güvenli izole TEST_DATABASE_URL tanımlı değil (localhost + adında "test" geçen ayrı veritabanı gerekli). Demo veritabanında çalıştırılmaz.',
  }, () => {});
} else {
  process.env.DATABASE_URL = TEST_DATABASE_URL;
  process.env.NODE_ENV = 'test';
  // Testler yalnızca Redis DB 15'i kullanır; DB 0'daki diğer uygulama anahtarlarına dokunulmaz.
  process.env.REDIS_URL = 'redis://127.0.0.1:6380/15';

  const { PrismaClient } = require('@prisma/client');
  const jwt = require('jsonwebtoken');
  const { redis, connectRedis, disconnectRedis } = require('../dist/db/redis');
  const prisma = new PrismaClient();
  let app;
  let server;
  let baseUrl;
  let organization;
  let token;
  let volunteerToken;

  before(async () => {
    assert.ok(redis, 'Test için Redis bağlantısı yapılandırılmadı');
    assert.equal(Number(redis.options.db ?? 0), 15, 'Test Redis bağlantısı yalnızca DB 15 kullanmalı');
    await connectRedis();
    // Rate limit store'ları modül yüklenirken Redis'e bağlanmaya çalışır; app bundan sonra yüklenir.
    app = require('../dist/index').default;
    const { config } = require('../dist/config');

    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        baseUrl = `http://127.0.0.1:${server.address().port}/api`;
        resolve();
      });
    });

    const expectedDatabase = new URL(TEST_DATABASE_URL).pathname.replace(/^\//, '');
    const dbRows = await prisma.$queryRawUnsafe('SELECT current_database() AS db');
    assert.equal(dbRows[0].db, expectedDatabase, 'Bağlanılan veritabanı TEST_DATABASE_URL ile uyuşmuyor');
    assert.notEqual(dbRows[0].db, 'gonullu360_province_dev', 'Demo veritabanında test çalıştırılamaz');

    const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    organization = await prisma.organization.create({
      data: { name: 'Application Status Filter Test', slug: `application-status-filter-${stamp}` },
    });
    await prisma.application.createMany({
      data: [
        { organizationId: organization.id, name: 'Bekleyen Başvuru 1', city: 'Ankara', gender: 'Kadın', age: 24, status: 'İşlem Bekliyor' },
        { organizationId: organization.id, name: 'Bekleyen Başvuru 2', city: 'İstanbul', gender: 'Erkek', age: 26, status: 'İşlem Bekliyor' },
        { organizationId: organization.id, name: 'Reddedilen Başvuru', city: 'Ankara', gender: 'Kadın', age: 28, status: 'Reddedildi' },
      ],
    });
    token = jwt.sign({
      id: 'status-filter-admin', email: 'status-filter-admin@test.local', role: 'ADMIN', organizationId: organization.id,
    }, config.jwtSecret, { expiresIn: '5m' });
    volunteerToken = jwt.sign({
      id: 'status-filter-volunteer', email: 'status-filter-volunteer@test.local', role: 'VOLUNTEER', organizationId: organization.id,
    }, config.jwtSecret, { expiresIn: '5m' });
  });

  after(async () => {
    const cleanupErrors = [];
    const runCleanupStep = async (name, fn) => {
      try { await fn(); } catch (error) { cleanupErrors.push({ name, error }); }
    };
    if (organization) {
      await runCleanupStep('application temizliği', () => prisma.application.deleteMany({ where: { organizationId: organization.id } }));
      await runCleanupStep('organization temizliği', () => prisma.organization.delete({ where: { id: organization.id } }));
      await runCleanupStep('kalan kayıt doğrulaması', async () => {
        assert.equal(await prisma.application.count({ where: { organizationId: organization.id } }), 0);
        assert.equal(await prisma.organization.count({ where: { id: organization.id } }), 0);
      });
    }
    await runCleanupStep('HTTP server kapatma', async () => {
      if (!server) return;
      await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('HTTP server 5000 ms içinde kapanmadı')), 5000);
        timeout.unref?.();
        server.close((error) => { clearTimeout(timeout); if (error) reject(error); else resolve(); });
        server.closeAllConnections?.();
      });
    });
    await runCleanupStep('Prisma bağlantısını kapatma', () => prisma.$disconnect());
    await runCleanupStep('Redis bağlantısını kapatma', async () => {
      if (!redis || redis.status === 'end') return;
      if (redis.status === 'ready') await disconnectRedis();
      else redis.disconnect();
    });
    if (cleanupErrors.length > 0) {
      const summary = cleanupErrors.map(({ name, error }) => `${name}: ${error instanceof Error ? error.message : String(error)}`).join('; ');
      throw new AggregateError(cleanupErrors.map(({ error }) => error), `Test temizliği başarısız (${cleanupErrors.length} hata): ${summary}`);
    }
  });

  const list = async (query = '') => {
    const response = await fetch(`${baseUrl}/applications?page=1&limit=100${query}`, {
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(response.status, 200);
    return response.json();
  };

  test('başvuru listesi durum filtresini sunucuda uygular', async () => {
    const all = await list();
    const pending = await list(`&status=${encodeURIComponent('İşlem Bekliyor')}`);

    assert.equal(all.pagination.total, 3);
    assert.equal(pending.pagination.total, 2);
    assert.ok(pending.applications.every(item => item.status === 'İşlem Bekliyor'), 'yalnızca İşlem Bekliyor kayıtları dönmeli');
    assert.equal((await list(`&status=${encodeURIComponent('Reddedildi')}`)).pagination.total, 1);
    assert.equal((await list(`&status=${encodeURIComponent('Aktif Gönüllü')}`)).pagination.total, 0);

    const statuses = ['İşlem Bekliyor', 'Reddedildi', 'Aktif Gönüllü'];
    const totals = await Promise.all(statuses.map(status => list(`&status=${encodeURIComponent(status)}`).then(data => data.pagination.total)));
    assert.equal(totals.reduce((sum, value) => sum + value, 0), all.pagination.total);
  });

  test('"Tümü" ya da boş durum filtresi tüm başvuruları döndürür', async () => {
    const all = await list();
    const tumu = await list(`&status=${encodeURIComponent('Tümü')}`);
    const empty = await list('&status=');
    assert.equal(tumu.pagination.total, all.pagination.total);
    assert.equal(empty.pagination.total, all.pagination.total);
  });

  test('geçersiz kimlik doğrulaması 401, VOLUNTEER rolü 403 alır', async () => {
    const invalid = await fetch(`${baseUrl}/applications?page=1&limit=100`, {
      headers: { authorization: 'Bearer gecersiz-token' },
    });
    assert.equal(invalid.status, 401);
    const volunteer = await fetch(`${baseUrl}/applications?page=1&limit=100`, {
      headers: { authorization: `Bearer ${volunteerToken}` },
    });
    assert.equal(volunteer.status, 403);
  });
}
