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
  test('İl Sorumlusu hesap ve kişisel ayarlar entegrasyon testleri', {
    skip: 'Güvenli izole TEST_DATABASE_URL tanımlı değil (localhost + adında "test" geçen ayrı veritabanı gerekli). Demo veritabanında çalıştırılmaz.',
  }, () => {});
} else {
  process.env.DATABASE_URL = TEST_DATABASE_URL;
  process.env.NODE_ENV = 'test';
  // Testler yalnızca Redis DB 15'i kullanır; DB 0'daki diğer uygulama anahtarlarına dokunulmaz.
  process.env.REDIS_URL = 'redis://127.0.0.1:6380/15';
  process.env.MFA_ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

  const { PrismaClient, Role } = require('@prisma/client');
  const argon2 = require('argon2');
  const { redis, connectRedis, disconnectRedis } = require('../dist/db/redis');
  const { generateTotp } = require('../dist/security/totp');

  const prisma = new PrismaClient();
  let app;
  const password = 'TestOnly-IlAccount-Pass-2026!';
  const newPassword = 'TestOnly-IlAccount-New-Pass-2026!';
  let server;
  let baseUrl;
  let organization;
  let ilUser;
  let adminUser;
  let volunteerUser;
  let tokenIl;
  let csrfIl = '';
  let csrfIlCookie = '';
  let tokenAdmin;
  let tokenVolunteer;

  async function login(email, loginPassword = password) {
    const response = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ organizationSlug: organization.slug, email, password: loginPassword }),
    });
    const body = await response.json().catch(() => ({}));
    const setCookies = typeof response.headers.getSetCookie === 'function'
      ? response.headers.getSetCookie()
      : [response.headers.get('set-cookie') || ''];
    const csrfCookie = setCookies.find(cookie => cookie.startsWith('csrf_token='));
    const csrfCookieHeader = csrfCookie ? csrfCookie.split(';')[0] : '';
    const csrf = csrfCookieHeader ? decodeURIComponent(csrfCookieHeader.slice('csrf_token='.length)) : '';
    return { status: response.status, body, csrf, csrfCookie: csrfCookieHeader };
  }

  async function api(path, token, options = {}) {
    const headers = { ...(options.body ? { 'content-type': 'application/json' } : {}), ...(options.headers || {}) };
    if (token) headers.authorization = `Bearer ${token}`;
    const response = await fetch(`${baseUrl}${path}`, { ...options, headers });
    const body = await response.json().catch(() => ({}));
    return { status: response.status, body };
  }

  async function ensureProvince(plateCode, name) {
    const existing = await prisma.province.findFirst({ where: { plateCode } });
    if (existing) return existing;
    return prisma.province.create({ data: { plateCode, name } });
  }

  before(async () => {
    assert.ok(redis, 'Test için Redis bağlantısı yapılandırılmadı');
    assert.equal(Number(redis.options.db ?? 0), 15, 'Test Redis bağlantısı yalnızca DB 15 kullanmalı');
    await connectRedis();
    // Rate limit store'ları modül yüklenirken Redis'e bağlanmaya çalışır; app bundan sonra yüklenir.
    app = require('../dist/index').default;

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

    const istanbul = await ensureProvince(34, 'İstanbul');
    const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    organization = await prisma.organization.create({
      data: { name: 'IL Account Settings Test', slug: `il-account-settings-${stamp}` },
    });
    const hashed = await argon2.hash(password, { memoryCost: 4096, timeCost: 1, parallelism: 1 });

    ilUser = await prisma.user.create({
      data: {
        organizationId: organization.id, provinceId: istanbul.id, name: 'Test İl Hesap',
        email: `il-account-${stamp}@test.local`, password: hashed, role: Role.IL_SORUMLUSU,
        isVerified: true, isActive: true,
      },
    });
    adminUser = await prisma.user.create({
      data: {
        organizationId: organization.id, name: 'Test Yönetici Hesap',
        email: `admin-account-${stamp}@test.local`, password: hashed, role: Role.ADMIN,
        isVerified: true, isActive: true,
      },
    });
    volunteerUser = await prisma.user.create({
      data: {
        organizationId: organization.id, provinceId: istanbul.id, name: 'Test Gönüllü Hesap',
        email: `volunteer-account-${stamp}@test.local`, password: hashed, role: Role.VOLUNTEER,
        isVerified: true, isActive: true,
      },
    });

    const ilLogin = await login(ilUser.email);
    tokenIl = ilLogin.body.token;
    csrfIl = ilLogin.csrf;
    csrfIlCookie = ilLogin.csrfCookie;
    tokenAdmin = (await login(adminUser.email)).body.token;
    tokenVolunteer = (await login(volunteerUser.email)).body.token;
    assert.ok(tokenIl && csrfIl && tokenAdmin && tokenVolunteer, 'Test kullanıcıları giriş yapabilmeli');
  });

  after(async () => {
    const cleanupErrors = [];
    const runCleanupStep = async (name, fn) => {
      try {
        await fn();
      } catch (error) {
        cleanupErrors.push({ name, error });
      }
    };

    await runCleanupStep('asenkron audit yazımlarını bekleme', () => new Promise((resolve) => setTimeout(resolve, 300)));

    if (organization) {
      const testUserIds = [ilUser, adminUser, volunteerUser].filter(Boolean).map(user => user.id);
      const auditWhere = {
        OR: [
          { organizationId: organization.id },
          ...(testUserIds.length ? [{ userId: { in: testUserIds } }] : []),
        ],
      };
      await runCleanupStep('auditLog temizliği', () => prisma.auditLog.deleteMany({ where: auditWhere }));
      await runCleanupStep('user temizliği', () => prisma.user.deleteMany({ where: { organizationId: organization.id } }));
      await runCleanupStep('organization temizliği', () => prisma.organization.delete({ where: { id: organization.id } }));
      await runCleanupStep('kalan kayıt doğrulaması', async () => {
        const leftover = {
          organization: await prisma.organization.count({ where: { id: organization.id } }),
          users: await prisma.user.count({ where: { organizationId: organization.id } }),
          auditLogs: await prisma.auditLog.count({ where: auditWhere }),
        };
        assert.deepEqual(
          leftover,
          { organization: 0, users: 0, auditLogs: 0 },
          `Geçici test kayıtlarının temizliği doğrulanamadı: ${JSON.stringify(leftover)}`,
        );
      });
    }

    await runCleanupStep('HTTP server kapatma', async () => {
      if (!server) return;
      await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('HTTP server 5000 ms içinde kapanmadı')), 5000);
        timeout.unref?.();
        server.close((error) => {
          clearTimeout(timeout);
          if (error) reject(error);
          else resolve();
        });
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

  test('1) IL kendi profilini görebilir ve güncelleyebilir; yetki alanlarını değiştiremez', async () => {
    const beforeProfile = await api('/account/profile', tokenIl);
    assert.equal(beforeProfile.status, 200);
    assert.equal(beforeProfile.body.id, ilUser.id);
    assert.equal(beforeProfile.body.organization.id, organization.id);

    const updated = await api('/account/profile', tokenIl, {
      method: 'PUT',
      body: JSON.stringify({ phone: '0538 000 00 00', jobTitle: 'İstanbul İl Sorumlusu', emailNotifications: false, systemNotifications: false }),
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.phone, '0538 000 00 00');
    assert.equal(updated.body.jobTitle, 'İstanbul İl Sorumlusu');
    assert.equal(updated.body.emailNotifications, false);
    assert.equal(updated.body.systemNotifications, false);

    const rejectedRole = await api('/account/profile', tokenIl, {
      method: 'PUT', body: JSON.stringify({ role: 'ADMIN' }),
    });
    assert.equal(rejectedRole.status, 422);
    const rejectedProvince = await api('/account/profile', tokenIl, {
      method: 'PUT', body: JSON.stringify({ provinceId: 6 }),
    });
    assert.equal(rejectedProvince.status, 422);

    const persisted = await prisma.user.findUnique({ where: { id: ilUser.id } });
    assert.equal(persisted.role, Role.IL_SORUMLUSU);
    assert.equal(persisted.provinceId, ilUser.provinceId);
  });

  test('2) Kullanıcı listesi IL ve VOLUNTEER için kapalı, ADMIN için açık kalır', async () => {
    const ilUsers = await api('/account/users', tokenIl);
    assert.equal(ilUsers.status, 403);
    const volunteerProfile = await api('/account/profile', tokenVolunteer);
    assert.equal(volunteerProfile.status, 403);
    const adminUsers = await api('/account/users', tokenAdmin);
    assert.equal(adminUsers.status, 200);
    assert.ok(adminUsers.body.users.some(user => user.id === ilUser.id));
  });

  test('3) Parola değiştirme doğrulaması, mevcut parola kontrolü ve oturum güvenliği çalışır', async () => {
    const weak = await api('/account/password', tokenIl, {
      method: 'PUT', body: JSON.stringify({ currentPassword: password, newPassword: 'zayif' }),
    });
    assert.equal(weak.status, 422);

    const wrongCurrent = await api('/account/password', tokenIl, {
      method: 'PUT', body: JSON.stringify({ currentPassword: 'YanlisParola123!', newPassword }),
    });
    assert.equal(wrongCurrent.status, 401);

    const same = await api('/account/password', tokenIl, {
      method: 'PUT', body: JSON.stringify({ currentPassword: password, newPassword: password }),
    });
    assert.equal(same.status, 400);

    const changed = await api('/account/password', tokenIl, {
      method: 'PUT', body: JSON.stringify({ currentPassword: password, newPassword }),
    });
    assert.equal(changed.status, 200);

    const oldLogin = await login(ilUser.email, password);
    assert.equal(oldLogin.status, 401);
    const newLogin = await login(ilUser.email, newPassword);
    assert.equal(newLogin.status, 200);
    tokenIl = newLogin.body.token;
    csrfIl = newLogin.csrf;
    csrfIlCookie = newLogin.csrfCookie;

    const profile = await prisma.user.findUnique({ where: { id: ilUser.id }, select: { password: true } });
    assert.notEqual(profile.password, password);
  });

  test('4) IL kendi MFA ayarını açıp kapatabilir', async () => {
    const mfaHeaders = { 'x-csrf-token': csrfIl, cookie: csrfIlCookie };
    const setup = await api('/auth/mfa/setup', tokenIl, { method: 'POST', headers: mfaHeaders });
    assert.equal(setup.status, 200);
    assert.ok(setup.body.secret);

    const invalidCode = await api('/auth/mfa/enable', tokenIl, {
      method: 'POST', headers: mfaHeaders, body: JSON.stringify({ code: '000000' }),
    });
    assert.equal(invalidCode.status, 400);

    const enabled = await api('/auth/mfa/enable', tokenIl, {
      method: 'POST', headers: mfaHeaders, body: JSON.stringify({ code: generateTotp(setup.body.secret) }),
    });
    assert.equal(enabled.status, 200);
    assert.equal(enabled.body.backupCodes.length, 8);

    const meEnabled = await api('/auth/me', tokenIl);
    assert.equal(meEnabled.status, 200);
    assert.equal(meEnabled.body.user.mfaEnabled, true);

    const wrongDisable = await api('/auth/mfa/disable', tokenIl, {
      method: 'POST', headers: mfaHeaders, body: JSON.stringify({ password: 'YanlisParola123!' }),
    });
    assert.equal(wrongDisable.status, 401);

    const disabled = await api('/auth/mfa/disable', tokenIl, {
      method: 'POST', headers: mfaHeaders, body: JSON.stringify({ password: newPassword }),
    });
    assert.equal(disabled.status, 200);
    const meDisabled = await api('/auth/me', tokenIl);
    assert.equal(meDisabled.body.user.mfaEnabled, false);
  });

  test('5) Kişisel bildirim tercihleri profil uç noktası üzerinden kalıcı kaydedilir', async () => {
    const saved = await api('/account/profile', tokenIl, {
      method: 'PUT', body: JSON.stringify({ emailNotifications: true, systemNotifications: true }),
    });
    assert.equal(saved.status, 200);
    const reloaded = await api('/account/profile', tokenIl);
    assert.equal(reloaded.body.emailNotifications, true);
    assert.equal(reloaded.body.systemNotifications, true);
  });
}
