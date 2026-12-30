const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

// Yalnızca adında "test" geçen localhost veritabanı ve Redis DB 15 kullanılır.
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
  test('MFA güvenlik entegrasyon testleri', {
    skip: 'Güvenli izole TEST_DATABASE_URL tanımlı değil (localhost + adında "test" geçen ayrı veritabanı gerekli). Demo veritabanında çalıştırılmaz.',
  }, () => {});
} else {
  process.env.DATABASE_URL = TEST_DATABASE_URL;
  process.env.NODE_ENV = 'test';
  process.env.REDIS_URL = 'redis://127.0.0.1:6380/15';
  process.env.RATE_LIMIT_MAX = '100000';
  process.env.WRITE_RATE_LIMIT_MAX = '10000';
  process.env.MFA_ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

  const { PrismaClient, Role } = require('@prisma/client');
  const argon2 = require('argon2');
  const { redis, connectRedis, disconnectRedis } = require('../dist/db/redis');
  const { generateMfaSecret, generateTotp } = require('../dist/security/totp');
  const { decryptMfaSecret, isEncryptedMfaSecret } = require('../dist/security/mfaSecret');

  const prisma = new PrismaClient();
  const password = 'TestOnly-MfaSecurity-Pass-2026!';
  const hashPassword = async () => argon2.hash(password, { memoryCost: 4096, timeCost: 1, parallelism: 1 });
  const assertEncryptedSecret = (stored, expected) => {
    assert.equal(isEncryptedMfaSecret(stored), true);
    assert.notEqual(stored, expected);
    assert.equal(decryptMfaSecret(stored), expected);
  };
  let app;
  let server;
  let baseUrl;
  let organization;
  const users = [];
  let forwardedIpCounter = 0;

  async function loginRaw(email, options = {}) {
    forwardedIpCounter += 1;
    const response = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.20.0.${forwardedIpCounter}` },
      body: JSON.stringify({ organizationSlug: organization.slug, email, password, ...options }),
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

  async function login(email, options = {}) {
    const result = await loginRaw(email, options);
    assert.equal(result.status, 200, `${email} giriş yapabilmeli: ${JSON.stringify(result.body)}`);
    return result;
  }

  async function api(path, token, options = {}) {
    forwardedIpCounter += 1;
    const headers = {
      ...(options.body && !(options.body instanceof FormData) ? { 'content-type': 'application/json' } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
      'x-forwarded-for': options.headers?.['x-forwarded-for'] || `10.21.0.${forwardedIpCounter}`,
    };
    const response = await fetch(`${baseUrl}${path}`, { ...options, headers });
    const body = await response.json().catch(() => ({}));
    return { status: response.status, body };
  }

  async function createUser(role, label, provinceId = 34) {
    const hashed = await hashPassword();
    const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const user = await prisma.user.create({
      data: {
        organizationId: organization.id,
        provinceId,
        name: `Test ${label}`,
        email: `mfa-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${stamp}@test.local`,
        password: hashed,
        role,
        isVerified: true,
        isActive: true,
      },
    });
    users.push(user);
    return user;
  }

  const mfaHeaders = session => ({ 'x-csrf-token': session.csrf, cookie: session.csrfCookie });

  before(async () => {
    assert.ok(redis, 'Test için Redis bağlantısı yapılandırılmadı');
    assert.equal(Number(redis.options.db ?? 0), 15, 'Test Redis bağlantısı yalnızca DB 15 kullanmalı');
    await connectRedis();
    app = require('../dist/index').default;
    await new Promise(resolve => {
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
    organization = await prisma.organization.create({ data: { name: 'MFA Security Test', slug: `mfa-security-${stamp}` } });
  });

  after(async () => {
    const cleanupErrors = [];
    const step = async (name, fn) => { try { await fn(); } catch (error) { cleanupErrors.push(`${name}: ${error.message}`); } };
    await new Promise(resolve => setTimeout(resolve, 300));
    if (organization) {
      const ids = users.map(user => user.id);
      const auditWhere = { OR: [{ organizationId: organization.id }, ...(ids.length ? [{ userId: { in: ids } }] : [])] };
      await step('audit', () => prisma.auditLog.deleteMany({ where: auditWhere }));
      await step('users', () => prisma.user.deleteMany({ where: { organizationId: organization.id } }));
      await step('organization', () => prisma.organization.delete({ where: { id: organization.id } }));
      await step('cleanup-verify', async () => {
        const left = {
          organization: await prisma.organization.count({ where: { id: organization.id } }),
          users: await prisma.user.count({ where: { organizationId: organization.id } }),
          auditLogs: await prisma.auditLog.count({ where: auditWhere }),
        };
        assert.deepEqual(left, { organization: 0, users: 0, auditLogs: 0 });
      });
      await step('redis-own-mfa-keys', async () => {
        if (!redis || redis.status !== 'ready') return;
        const keys = await redis.keys('*');
        const ownKeys = keys.filter(key => ids.some(id => key.includes(id)));
        if (ownKeys.length) await redis.del(...ownKeys);
      });
    }
    await step('server', async () => {
      if (!server) return;
      await new Promise(resolve => { server.close(() => resolve()); server.closeAllConnections?.(); });
    });
    await step('prisma', () => prisma.$disconnect());
    await step('redis', async () => {
      if (redis && redis.status === 'ready') await disconnectRedis();
      else redis?.disconnect?.();
    });
    if (cleanupErrors.length) throw new AggregateError(cleanupErrors.map(error => new Error(error)), 'MFA test temizliği başarısız');
  });

  test('1-2) MFA kapalı kullanıcı kurulum başlatıp doğru kodla etkinleştirebilir', async () => {
    const user = await createUser(Role.IL_SORUMLUSU, 'Setup Enable');
    const session = await login(user.email);
    const setup = await api('/auth/mfa/setup', session.body.token, { method: 'POST', headers: mfaHeaders(session) });
    assert.equal(setup.status, 200);
    assert.ok(setup.body.secret);
    assert.match(setup.body.otpAuthUrl, /^otpauth:\/\/totp\//);

    const wrong = await api('/auth/mfa/enable', session.body.token, {
      method: 'POST', headers: mfaHeaders(session), body: JSON.stringify({ code: '000000' }),
    });
    assert.equal(wrong.status, 400);

    const enabled = await api('/auth/mfa/enable', session.body.token, {
      method: 'POST', headers: mfaHeaders(session), body: JSON.stringify({ code: generateTotp(setup.body.secret) }),
    });
    assert.equal(enabled.status, 200);
    assert.equal(enabled.body.backupCodes.length, 8);

    const stored = await prisma.user.findUnique({ where: { id: user.id }, select: { mfaEnabled: true, mfaSecret: true, backupCodesHash: true } });
    assert.equal(stored.mfaEnabled, true);
    assertEncryptedSecret(stored.mfaSecret, setup.body.secret);
    assert.equal(JSON.parse(stored.backupCodesHash).length, 8);

    const me = await api('/auth/me', session.body.token);
    assert.equal(me.body.user.mfaEnabled, true);
  });

  test('3-4) MFA etkin kullanıcı yeniden setup veya yanlış kodla MFA değerlerini değiştiremez', async () => {
    const user = await createUser(Role.ADMIN, 'Enabled Guard');
    const session = await login(user.email);
    const setup = await api('/auth/mfa/setup', session.body.token, { method: 'POST', headers: mfaHeaders(session) });
    assert.equal(setup.status, 200);
    const enabled = await api('/auth/mfa/enable', session.body.token, {
      method: 'POST', headers: mfaHeaders(session), body: JSON.stringify({ code: generateTotp(setup.body.secret) }),
    });
    assert.equal(enabled.status, 200);
    const before = await prisma.user.findUnique({ where: { id: user.id }, select: { mfaEnabled: true, mfaSecret: true, backupCodesHash: true } });

    const reset = await api('/auth/mfa/setup', session.body.token, { method: 'POST', headers: mfaHeaders(session) });
    assert.equal(reset.status, 409);
    assert.match(reset.body.error, /zaten etkin/i);

    const replay = await api('/auth/mfa/enable', session.body.token, {
      method: 'POST', headers: mfaHeaders(session), body: JSON.stringify({ code: '000000' }),
    });
    assert.equal(replay.status, 409);

    const after = await prisma.user.findUnique({ where: { id: user.id }, select: { mfaEnabled: true, mfaSecret: true, backupCodesHash: true } });
    assert.deepEqual(after, before);
  });

  test('3b) Eşzamanlı iki setup isteğinden yalnızca biri başarılı olur, aktif MFA oluşmaz', async () => {
    const user = await createUser(Role.IL_SORUMLUSU, 'Concurrent Setup');
    const session = await login(user.email);
    const headers = mfaHeaders(session);
    const [first, second] = await Promise.all([
      api('/auth/mfa/setup', session.body.token, { method: 'POST', headers }),
      api('/auth/mfa/setup', session.body.token, { method: 'POST', headers }),
    ]);
    assert.deepEqual([first.status, second.status].sort((a, b) => a - b), [200, 409]);
    const winner = first.status === 200 ? first : second;
    const stored = await prisma.user.findUnique({ where: { id: user.id }, select: { mfaEnabled: true, mfaSecret: true, backupCodesHash: true } });
    assert.equal(stored.mfaEnabled, false);
    assertEncryptedSecret(stored.mfaSecret, winner.body.secret);
    assert.equal(stored.backupCodesHash, null);
  });

  test('3c) Eşzamanlı setup ve enable tutarlı MFA kaydı bırakır', async () => {
    const user = await createUser(Role.IL_SORUMLUSU, 'Concurrent Setup Enable');
    const session = await login(user.email);
    const headers = mfaHeaders(session);
    const initial = await api('/auth/mfa/setup', session.body.token, { method: 'POST', headers });
    assert.equal(initial.status, 200);
    const initialSecret = initial.body.secret;

    const [setupAgain, enableAttempt] = await Promise.all([
      api('/auth/mfa/setup', session.body.token, { method: 'POST', headers }),
      api('/auth/mfa/enable', session.body.token, {
        method: 'POST', headers, body: JSON.stringify({ code: generateTotp(initialSecret) }),
      }),
    ]);

    const stored = await prisma.user.findUnique({ where: { id: user.id }, select: { mfaEnabled: true, mfaSecret: true, backupCodesHash: true } });
    assert.ok([200, 409].includes(setupAgain.status));
    assert.ok([200, 400, 409].includes(enableAttempt.status));
    if (stored.mfaEnabled) {
      assertEncryptedSecret(stored.mfaSecret, initialSecret);
      assert.equal(JSON.parse(stored.backupCodesHash || '[]').length, 8);
      assert.equal(enableAttempt.status, 200);
      assert.equal(setupAgain.status, 409);
      assert.equal(enableAttempt.body.backupCodes.length, 8);
    } else {
      assertEncryptedSecret(stored.mfaSecret, setupAgain.status === 200 ? setupAgain.body.secret : initialSecret);
      assert.equal(stored.backupCodesHash, null);
      assert.ok([400, 409].includes(enableAttempt.status));
    }
  });

  test('5) MFA kapatma mevcut şifre doğrulaması gerektirir', async () => {
    const user = await createUser(Role.IL_SORUMLUSU, 'Disable Password');
    const session = await login(user.email);
    const setup = await api('/auth/mfa/setup', session.body.token, { method: 'POST', headers: mfaHeaders(session) });
    const enabled = await api('/auth/mfa/enable', session.body.token, {
      method: 'POST', headers: mfaHeaders(session), body: JSON.stringify({ code: generateTotp(setup.body.secret) }),
    });
    assert.equal(enabled.status, 200);

    const wrong = await api('/auth/mfa/disable', session.body.token, {
      method: 'POST', headers: mfaHeaders(session), body: JSON.stringify({ password: 'YanlisParola123!' }),
    });
    assert.equal(wrong.status, 401);
    const stillEnabled = await prisma.user.findUnique({ where: { id: user.id }, select: { mfaEnabled: true } });
    assert.equal(stillEnabled.mfaEnabled, true);

    const disabled = await api('/auth/mfa/disable', session.body.token, {
      method: 'POST', headers: mfaHeaders(session), body: JSON.stringify({ password }),
    });
    assert.equal(disabled.status, 200);
    const stored = await prisma.user.findUnique({ where: { id: user.id }, select: { mfaEnabled: true, mfaSecret: true, backupCodesHash: true } });
    assert.deepEqual(stored, { mfaEnabled: false, mfaSecret: null, backupCodesHash: null });
  });

  test('6) Yedek kod girişi ve tek kullanımlık tüketim bozulmamıştır', async () => {
    const user = await createUser(Role.IL_SORUMLUSU, 'Backup Codes');
    const session = await login(user.email);
    const setup = await api('/auth/mfa/setup', session.body.token, { method: 'POST', headers: mfaHeaders(session) });
    const enabled = await api('/auth/mfa/enable', session.body.token, {
      method: 'POST', headers: mfaHeaders(session), body: JSON.stringify({ code: generateTotp(setup.body.secret) }),
    });
    assert.equal(enabled.status, 200);
    const backupCode = enabled.body.backupCodes[0];

    const mfaRequired = await loginRaw(user.email);
    assert.equal(mfaRequired.status, 202);
    assert.equal(mfaRequired.body.mfaRequired, true);

    const byBackup = await loginRaw(user.email, { backupCode });
    assert.equal(byBackup.status, 200);
    assert.ok(byBackup.body.token || byBackup.body.accessToken);

    const stored = await prisma.user.findUnique({ where: { id: user.id }, select: { backupCodesHash: true } });
    assert.equal(JSON.parse(stored.backupCodesHash).length, 7);

    const reused = await loginRaw(user.email, { backupCode });
    assert.equal(reused.status, 401);
    assert.equal(reused.body.mfaRequired, true);

    const byTotp = await loginRaw(user.email, { mfaCode: generateTotp(setup.body.secret) });
    assert.equal(byTotp.status, 200);
  });

  test('6b) Aynı yedek kod eşzamanlı iki girişte yalnızca bir kez tüketilir', async () => {
    const user = await createUser(Role.IL_SORUMLUSU, 'Concurrent Backup Code');
    const session = await login(user.email);
    const setup = await api('/auth/mfa/setup', session.body.token, { method: 'POST', headers: mfaHeaders(session) });
    const enabled = await api('/auth/mfa/enable', session.body.token, {
      method: 'POST', headers: mfaHeaders(session), body: JSON.stringify({ code: generateTotp(setup.body.secret) }),
    });
    assert.equal(enabled.status, 200);
    const backupCode = enabled.body.backupCodes[0];

    const [first, second] = await Promise.all([
      loginRaw(user.email, { backupCode }),
      loginRaw(user.email, { backupCode }),
    ]);
    assert.deepEqual([first.status, second.status].sort((a, b) => a - b), [200, 401]);
    const stored = await prisma.user.findUnique({ where: { id: user.id }, select: { backupCodesHash: true } });
    assert.equal(JSON.parse(stored.backupCodesHash).length, 7);
  });

  test('6c) Eski düz metin MFA secret ile giriş yapılır ve şifreli kayda yükseltilir', async () => {
    const user = await createUser(Role.IL_SORUMLUSU, 'Legacy Secret');
    const legacySecret = generateMfaSecret();
    await prisma.user.update({
      where: { id: user.id },
      data: { mfaEnabled: true, mfaSecret: legacySecret, backupCodesHash: null },
    });

    const result = await loginRaw(user.email, { mfaCode: generateTotp(legacySecret) });
    assert.equal(result.status, 200);
    const stored = await prisma.user.findUnique({ where: { id: user.id }, select: { mfaSecret: true } });
    assertEncryptedSecret(stored.mfaSecret, legacySecret);
  });

  test('7) MFA uç noktaları geçerli CSRF token ve cookie gerektirir', async () => {
    const user = await createUser(Role.IL_SORUMLUSU, 'CSRF Guard');
    const session = await login(user.email);

    const missing = await api('/auth/mfa/setup', session.body.token, { method: 'POST' });
    assert.equal(missing.status, 403);
    assert.match(missing.body.error, /CSRF/);

    const wrong = await api('/auth/mfa/setup', session.body.token, {
      method: 'POST', headers: { cookie: session.csrfCookie, 'x-csrf-token': `${session.csrf}0` },
    });
    assert.equal(wrong.status, 403);

    const noCookie = await api('/auth/mfa/setup', session.body.token, {
      method: 'POST', headers: { 'x-csrf-token': session.csrf },
    });
    assert.equal(noCookie.status, 403);

    const afterFailures = await prisma.user.findUnique({ where: { id: user.id }, select: { mfaSecret: true } });
    assert.equal(afterFailures.mfaSecret, null);

    const valid = await api('/auth/mfa/setup', session.body.token, { method: 'POST', headers: mfaHeaders(session) });
    assert.equal(valid.status, 200);
    assert.ok(valid.body.secret);
  });

  test('8) MFA doğrulama denemelerine kullanıcı bazlı rate-limit uygulanır', async () => {
    const user = await createUser(Role.IL_SORUMLUSU, 'Rate Limit');
    const session = await login(user.email);
    const setup = await api('/auth/mfa/setup', session.body.token, { method: 'POST', headers: mfaHeaders(session) });
    assert.equal(setup.status, 200);

    for (let attempt = 0; attempt < 9; attempt += 1) {
      const response = await api('/auth/mfa/enable', session.body.token, {
        method: 'POST', headers: mfaHeaders(session), body: JSON.stringify({ code: '000000' }),
      });
      assert.equal(response.status, 400, `Deneme ${attempt + 1} 400 dönmeli`);
    }
    const limited = await api('/auth/mfa/enable', session.body.token, {
      method: 'POST', headers: mfaHeaders(session), body: JSON.stringify({ code: '000000' }),
    });
    assert.equal(limited.status, 429);
    assert.equal(limited.body.code, 'RATE_LIMITED');
  });

  test('9-10) Başka kullanıcının MFA hesabına müdahale edilemez', async () => {
    const target = await createUser(Role.IL_SORUMLUSU, 'Target User');
    const targetSession = await login(target.email);
    const setup = await api('/auth/mfa/setup', targetSession.body.token, { method: 'POST', headers: mfaHeaders(targetSession) });
    const enabled = await api('/auth/mfa/enable', targetSession.body.token, {
      method: 'POST', headers: mfaHeaders(targetSession), body: JSON.stringify({ code: generateTotp(setup.body.secret) }),
    });
    assert.equal(enabled.status, 200);
    const targetBefore = await prisma.user.findUnique({ where: { id: target.id }, select: { mfaEnabled: true, mfaSecret: true, backupCodesHash: true } });

    const attacker = await createUser(Role.IL_SORUMLUSU, 'Attacker User');
    const attackerSession = await login(attacker.email);
    const attackerHeaders = mfaHeaders(attackerSession);
    const forgedSetup = await api('/auth/mfa/setup', attackerSession.body.token, {
      method: 'POST', headers: attackerHeaders, body: JSON.stringify({ userId: target.id, email: target.email }),
    });
    assert.equal(forgedSetup.status, 200);

    const attackerEnableTargetCode = await api('/auth/mfa/enable', attackerSession.body.token, {
      method: 'POST', headers: attackerHeaders, body: JSON.stringify({ code: generateTotp(setup.body.secret), userId: target.id }),
    });
    assert.equal(attackerEnableTargetCode.status, 400);

    const attackerDisable = await api('/auth/mfa/disable', attackerSession.body.token, {
      method: 'POST', headers: attackerHeaders, body: JSON.stringify({ password, userId: target.id }),
    });
    assert.equal(attackerDisable.status, 200);

    const targetAfter = await prisma.user.findUnique({ where: { id: target.id }, select: { mfaEnabled: true, mfaSecret: true, backupCodesHash: true } });
    assert.deepEqual(targetAfter, targetBefore);
    const attackerAfter = await prisma.user.findUnique({ where: { id: attacker.id }, select: { mfaEnabled: true, mfaSecret: true } });
    assert.deepEqual(attackerAfter, { mfaEnabled: false, mfaSecret: null });
  });
}
