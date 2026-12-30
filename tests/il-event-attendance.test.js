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
  test('İl Sorumlusu katılım saati ve yoklama entegrasyon testleri', {
    skip: 'Güvenli izole TEST_DATABASE_URL tanımlı değil (localhost + adında "test" geçen ayrı veritabanı gerekli). Demo veritabanında çalıştırılmaz.',
  }, () => {});
} else {
  process.env.DATABASE_URL = TEST_DATABASE_URL;
  process.env.NODE_ENV = 'test';
  // Testler yalnızca Redis DB 15'i kullanır; DB 0'daki diğer uygulama anahtarlarına dokunulmaz.
  process.env.REDIS_URL = 'redis://127.0.0.1:6380/15';

  const { PrismaClient, Role } = require('@prisma/client');
  const argon2 = require('argon2');
  const { redis, connectRedis, disconnectRedis } = require('../dist/db/redis');

  const prisma = new PrismaClient();
  const password = 'TestOnly-IlAttendance-Pass-2026!';
  let app;
  let server;
  let baseUrl;
  let organization;
  let adminUser;
  let ilAnkara;
  let ilIstanbul;
  let volunteerUser;
  let ankara;
  let istanbul;
  let ankVol1;
  let ankVol2;
  let istVol1;
  let istVol2;
  let eventAnkara;
  let eventIstanbul;
  let ankParticipant;
  let istParticipant;
  let crossParticipant;
  let tokenIlAnkara;
  let tokenIlIstanbul;
  let tokenAdmin;
  let tokenVolunteer;

  async function login(email) {
    const response = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ organizationSlug: organization.slug, email, password }),
    });
    const body = await response.json().catch(() => ({}));
    assert.equal(response.status, 200, `${email} giriş yapabilmeli: ${JSON.stringify(body)}`);
    return body.token;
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

    ankara = await ensureProvince(6, 'Ankara');
    istanbul = await ensureProvince(34, 'İstanbul');
    const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    organization = await prisma.organization.create({
      data: { name: 'IL Attendance Test', slug: `il-attendance-${stamp}` },
    });
    const hashed = await argon2.hash(password, { memoryCost: 4096, timeCost: 1, parallelism: 1 });

    adminUser = await prisma.user.create({
      data: { organizationId: organization.id, name: 'Test Yoklama Admin', email: `admin-attendance-${stamp}@test.local`, password: hashed, role: Role.ADMIN, isVerified: true, isActive: true },
    });
    ilAnkara = await prisma.user.create({
      data: { organizationId: organization.id, provinceId: ankara.id, name: 'Test Yoklama IL Ankara', email: `il-ankara-attendance-${stamp}@test.local`, password: hashed, role: Role.IL_SORUMLUSU, isVerified: true, isActive: true },
    });
    ilIstanbul = await prisma.user.create({
      data: { organizationId: organization.id, provinceId: istanbul.id, name: 'Test Yoklama IL İstanbul', email: `il-istanbul-attendance-${stamp}@test.local`, password: hashed, role: Role.IL_SORUMLUSU, isVerified: true, isActive: true },
    });
    volunteerUser = await prisma.user.create({
      data: { organizationId: organization.id, provinceId: ankara.id, name: 'Test Yoklama Gönüllü', email: `volunteer-attendance-${stamp}@test.local`, password: hashed, role: Role.VOLUNTEER, isVerified: true, isActive: true },
    });

    ankVol1 = await prisma.volunteer.create({ data: { organizationId: organization.id, provinceId: ankara.id, name: 'Ankara Katılımcı 1', city: 'Ankara', gender: 'Kadın', age: 22, education: 'Lisans', active: true } });
    ankVol2 = await prisma.volunteer.create({ data: { organizationId: organization.id, provinceId: ankara.id, name: 'Ankara Katılımcı 2', city: 'Ankara', gender: 'Erkek', age: 24, education: 'Lisans', active: true } });
    istVol1 = await prisma.volunteer.create({ data: { organizationId: organization.id, provinceId: istanbul.id, name: 'İstanbul Katılımcı 1', city: 'İstanbul', gender: 'Kadın', age: 23, education: 'Lisans', active: true } });
    istVol2 = await prisma.volunteer.create({ data: { organizationId: organization.id, provinceId: istanbul.id, name: 'İstanbul Katılımcı 2', city: 'İstanbul', gender: 'Erkek', age: 25, education: 'Lisans', active: true } });

    eventAnkara = await prisma.event.create({
      data: {
        organizationId: organization.id, provinceId: ankara.id, name: 'Ankara Yoklama Etkinliği', slug: `ankara-yoklama-${stamp}`,
        date: new Date('2026-12-20T09:00:00.000Z'), time: '09:00', endTime: '12:00', type: 'IN_PERSON', address: 'Ankara Çankaya',
        capacity: 40, status: 'SCHEDULED', completed: false, createdById: ilAnkara.id,
      },
    });
    eventIstanbul = await prisma.event.create({
      data: {
        organizationId: organization.id, provinceId: istanbul.id, name: 'İstanbul Yoklama Etkinliği', slug: `istanbul-yoklama-${stamp}`,
        date: new Date('2026-12-21T09:00:00.000Z'), time: '09:00', endTime: '12:00', type: 'IN_PERSON', address: 'İstanbul Kadıköy',
        capacity: 40, status: 'SCHEDULED', completed: false, createdById: ilIstanbul.id,
      },
    });

    ankParticipant = await prisma.eventParticipant.create({ data: { eventId: eventAnkara.id, volunteerId: ankVol1.id } });
    await prisma.eventParticipant.create({ data: { eventId: eventAnkara.id, volunteerId: ankVol2.id } });
    istParticipant = await prisma.eventParticipant.create({ data: { eventId: eventIstanbul.id, volunteerId: istVol1.id } });
    // Aynı etkinlikte başka ilin gönüllüsü bulunsa bile IL bu katılımcıya erişememeli.
    crossParticipant = await prisma.eventParticipant.create({ data: { eventId: eventAnkara.id, volunteerId: istVol2.id } });

    tokenIlAnkara = await login(ilAnkara.email);
    tokenIlIstanbul = await login(ilIstanbul.email);
    tokenAdmin = await login(adminUser.email);
    tokenVolunteer = await login(volunteerUser.email);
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
      const testUserIds = [adminUser, ilAnkara, ilIstanbul, volunteerUser].filter(Boolean).map(user => user.id);
      const auditWhere = {
        OR: [
          { organizationId: organization.id },
          ...(testUserIds.length ? [{ userId: { in: testUserIds } }] : []),
        ],
      };
      await runCleanupStep('auditLog temizliği', () => prisma.auditLog.deleteMany({ where: auditWhere }));
      await runCleanupStep('event temizliği', () => prisma.event.deleteMany({ where: { organizationId: organization.id } }));
      await runCleanupStep('volunteer temizliği', () => prisma.volunteer.deleteMany({ where: { organizationId: organization.id } }));
      await runCleanupStep('user temizliği', () => prisma.user.deleteMany({ where: { organizationId: organization.id } }));
      await runCleanupStep('organization temizliği', () => prisma.organization.delete({ where: { id: organization.id } }));
      await runCleanupStep('kalan kayıt doğrulaması', async () => {
        const leftover = {
          organization: await prisma.organization.count({ where: { id: organization.id } }),
          users: await prisma.user.count({ where: { organizationId: organization.id } }),
          events: await prisma.event.count({ where: { organizationId: organization.id } }),
          volunteers: await prisma.volunteer.count({ where: { organizationId: organization.id } }),
          eventParticipants: await prisma.eventParticipant.count({ where: { event: { organizationId: organization.id } } }),
          auditLogs: await prisma.auditLog.count({ where: auditWhere }),
        };
        assert.deepEqual(
          leftover,
          { organization: 0, users: 0, events: 0, volunteers: 0, eventParticipants: 0, auditLogs: 0 },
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

  test('1) IL kendi ilindeki katılımcı için nullable decimal katılım saati kaydedebilir ve detayda görür', async () => {
    const saved = await api(`/events/${eventAnkara.id}/participants/${ankParticipant.id}/hours`, tokenIlAnkara, {
      method: 'PATCH', body: JSON.stringify({ attendanceHours: 2.5 }),
    });
    assert.equal(saved.status, 200);
    assert.equal(saved.body.data.attendanceHours, 2.5);
    assert.equal(saved.body.data.attended, null);

    const stored = await prisma.eventParticipant.findUnique({ where: { id: ankParticipant.id } });
    assert.equal(Number(stored.attendanceHours), 2.5);
    assert.equal(stored.attended, null);

    const detail = await api(`/events/${eventAnkara.id}`, tokenIlAnkara);
    assert.equal(detail.status, 200);
    const row = detail.body.data.applications.find(item => item.id === ankParticipant.id);
    assert.ok(row);
    assert.equal(row.attendanceHours, 2.5);
    assert.equal(row.attended, null);
  });

  test('2) Yoklama durumu ile katılım saati birbirinden bağımsız güncellenir', async () => {
    const attendance = await api(`/events/${eventAnkara.id}/participants/${ankParticipant.id}/attendance`, tokenIlAnkara, {
      method: 'PATCH', body: JSON.stringify({ attended: true }),
    });
    assert.equal(attendance.status, 200);
    assert.equal(attendance.body.data.attended, true);
    assert.equal(attendance.body.data.attendanceHours, 2.5);

    const hours = await api(`/events/${eventAnkara.id}/participants/${ankParticipant.id}/hours`, tokenIlAnkara, {
      method: 'PATCH', body: JSON.stringify({ attendanceHours: 4.25 }),
    });
    assert.equal(hours.status, 200);
    assert.equal(hours.body.data.attendanceHours, 4.25);
    assert.equal(hours.body.data.attended, true);

    const cleared = await api(`/events/${eventAnkara.id}/participants/${ankParticipant.id}/hours`, tokenIlAnkara, {
      method: 'PATCH', body: JSON.stringify({ attendanceHours: null }),
    });
    assert.equal(cleared.status, 200);
    assert.equal(cleared.body.data.attendanceHours, null);
    assert.equal(cleared.body.data.attended, true);

    const stored = await prisma.eventParticipant.findUnique({ where: { id: ankParticipant.id } });
    assert.equal(stored.attendanceHours, null);
    assert.equal(stored.attended, true);
  });

  test('3) Katılım saati 0–24 aralığında ve en fazla iki ondalık basamakla doğrulanır', async () => {
    const minute = await api(`/events/${eventAnkara.id}/participants/${ankParticipant.id}/hours`, tokenIlAnkara, {
      method: 'PATCH', body: JSON.stringify({ attendanceHours: 0 }),
    });
    assert.equal(minute.status, 200);
    assert.equal(minute.body.data.attendanceHours, 0);

    const max = await api(`/events/${eventAnkara.id}/participants/${ankParticipant.id}/hours`, tokenIlAnkara, {
      method: 'PATCH', body: JSON.stringify({ attendanceHours: 24 }),
    });
    assert.equal(max.status, 200);
    assert.equal(max.body.data.attendanceHours, 24);

    for (const invalid of [-0.5, 24.01, 2.555, '2', true]) {
      const response = await api(`/events/${eventAnkara.id}/participants/${ankParticipant.id}/hours`, tokenIlAnkara, {
        method: 'PATCH', body: JSON.stringify({ attendanceHours: invalid }),
      });
      assert.equal(response.status, 422, `Geçersiz saat ${JSON.stringify(invalid)} reddedilmeli`);
    }
  });

  test('4) IL başka ilin etkinliğine/katılımcısına veya başka ilin gönüllüsüne atomik olarak erişemez', async () => {
    const otherEvent = await api(`/events/${eventIstanbul.id}/participants/${istParticipant.id}/hours`, tokenIlAnkara, {
      method: 'PATCH', body: JSON.stringify({ attendanceHours: 3 }),
    });
    assert.equal(otherEvent.status, 404);

    const otherEventAttendance = await api(`/events/${eventIstanbul.id}/participants/${istParticipant.id}/attendance`, tokenIlAnkara, {
      method: 'PATCH', body: JSON.stringify({ attended: true }),
    });
    assert.equal(otherEventAttendance.status, 404);

    const crossVolunteerHours = await api(`/events/${eventAnkara.id}/participants/${crossParticipant.id}/hours`, tokenIlAnkara, {
      method: 'PATCH', body: JSON.stringify({ attendanceHours: 5 }),
    });
    assert.equal(crossVolunteerHours.status, 404);

    const crossVolunteerAttendance = await api(`/events/${eventAnkara.id}/participants/${crossParticipant.id}/attendance`, tokenIlAnkara, {
      method: 'PATCH', body: JSON.stringify({ attended: true }),
    });
    assert.equal(crossVolunteerAttendance.status, 404);

    const crossRow = await prisma.eventParticipant.findUnique({ where: { id: crossParticipant.id } });
    assert.equal(crossRow.attendanceHours, null);
    assert.equal(crossRow.attended, null);

    const istanbulRow = await prisma.eventParticipant.findUnique({ where: { id: istParticipant.id } });
    assert.equal(istanbulRow.attendanceHours, null);
    assert.equal(istanbulRow.attended, null);

    // ADMIN mevcut yetkisini korur; VOLUNTEER erişemez.
    const adminHours = await api(`/events/${eventAnkara.id}/participants/${crossParticipant.id}/hours`, tokenAdmin, {
      method: 'PATCH', body: JSON.stringify({ attendanceHours: 5 }),
    });
    assert.equal(adminHours.status, 200);
    assert.equal(adminHours.body.data.attendanceHours, 5);

    const volunteerHours = await api(`/events/${eventAnkara.id}/participants/${ankParticipant.id}/hours`, tokenVolunteer, {
      method: 'PATCH', body: JSON.stringify({ attendanceHours: 6 }),
    });
    assert.equal(volunteerHours.status, 403);
  });

  test('5) Toplu yoklama yalnızca yoklamayı günceller, katılım saatlerini değiştirmez', async () => {
    const hours = await api(`/events/${eventAnkara.id}/participants/${ankParticipant.id}/hours`, tokenIlAnkara, {
      method: 'PATCH', body: JSON.stringify({ attendanceHours: 6.5 }),
    });
    assert.equal(hours.status, 200);

    const bulk = await api(`/events/${eventAnkara.id}/participants/attendance`, tokenIlAnkara, {
      method: 'PATCH', body: JSON.stringify({ participantIds: [ankParticipant.id, crossParticipant.id], attended: false }),
    });
    assert.equal(bulk.status, 200);
    assert.equal(bulk.body.data.updated, 1);

    const ankRow = await prisma.eventParticipant.findUnique({ where: { id: ankParticipant.id } });
    assert.equal(Number(ankRow.attendanceHours), 6.5);
    assert.equal(ankRow.attended, false);

    const crossRow = await prisma.eventParticipant.findUnique({ where: { id: crossParticipant.id } });
    assert.equal(Number(crossRow.attendanceHours), 5);
    assert.equal(crossRow.attended, null);
  });
}
