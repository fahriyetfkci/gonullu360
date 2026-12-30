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
  test('İl Sorumlusu dashboard entegrasyon testleri', {
    skip: 'Güvenli izole TEST_DATABASE_URL tanımlı değil (localhost + adında "test" geçen ayrı veritabanı gerekli). Demo veritabanında çalıştırılmaz.',
  }, () => {});
} else {
  process.env.DATABASE_URL = TEST_DATABASE_URL;
  process.env.NODE_ENV = 'test';
  // Testler yalnızca Redis DB 15'i kullanır; DB 0'daki diğer uygulama anahtarlarına dokunulmaz.
  process.env.REDIS_URL = 'redis://127.0.0.1:6380/15';
  process.env.RATE_LIMIT_MAX = '100000';
  process.env.WRITE_RATE_LIMIT_MAX = '10000';

  const { PrismaClient, Role } = require('@prisma/client');
  const jwt = require('jsonwebtoken');
  const { redis, connectRedis, disconnectRedis } = require('../dist/db/redis');

  const prisma = new PrismaClient();
  let app;
  let config;
  let server;
  let baseUrl;
  let organization;
  let otherOrganization;
  let ankara;
  let istanbul;
  let emptyProvince;
  let passiveProvince;
  let admin;
  let otherAdmin;
  let ilAnkara;
  let ilIstanbul;
  let ilEmpty;
  let ilPassiveProvince;
  let ilNoProvince;
  let ilInactive;
  let volunteerUser;
  let tokenAdmin;
  let tokenOtherAdmin;
  let tokenIlAnkara;
  let tokenIlIstanbul;
  let tokenIlEmpty;
  let tokenIlPassiveProvince;
  let tokenIlNoProvince;
  let tokenIlInactive;
  let tokenVolunteer;
  let ankaraCompletedEvent;
  let ankaraUpcomingEvent;
  let ankaraCancelledEvent;
  let ankaraOtherYearEvent;
  let istanbulEvent;
  let otherOrgEvent;
  let ankaraActive;
  let ankaraPassive;
  let ankaraPrior;
  let ankaraEmpty;
  let istanbulVolunteer;
  let otherOrgVolunteer;
  let generalNotification;
  let ankaraNotification;
  let wrongProvinceNotification;
  let formNotification;
  let istanbulNotification;
  let adminNotification;
  let stamp;
  let currentYear;
  let targetYear;

  function sign(user, role = user.role) {
    return jwt.sign({
      id: user.id,
      email: user.email,
      role,
      organizationId: user.organizationId,
      provinceId: user.provinceId ?? null,
    }, config.jwtSecret, { expiresIn: '10m' });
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
    ({ config } = require('../dist/config'));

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

    stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    currentYear = new Date().getFullYear();
    targetYear = currentYear + 1;
    ankara = await ensureProvince(6, 'Ankara');
    istanbul = await ensureProvince(34, 'İstanbul');
    const maxProvince = await prisma.province.aggregate({ _max: { plateCode: true } });
    const nextPlate = (maxProvince._max.plateCode ?? 81) + 1;
    emptyProvince = await prisma.province.create({ data: { name: `Boş Dashboard İli ${stamp}`, plateCode: nextPlate, isActive: true } });
    passiveProvince = await prisma.province.create({ data: { name: `Pasif Dashboard İli ${stamp}`, plateCode: nextPlate + 1, isActive: false } });

    organization = await prisma.organization.create({ data: { name: 'Province Dashboard Test', slug: `province-dashboard-${stamp}` } });
    otherOrganization = await prisma.organization.create({ data: { name: 'Province Dashboard Other Org', slug: `province-dashboard-other-${stamp}` } });

    admin = await prisma.user.create({ data: { organizationId: organization.id, name: 'Dashboard Yöneticisi', email: `dash-admin-${stamp}@test.local`, password: 'test', role: Role.ADMIN, isVerified: true, isActive: true } });
    otherAdmin = await prisma.user.create({ data: { organizationId: otherOrganization.id, name: 'Diğer Organizasyon Yöneticisi', email: `dash-other-admin-${stamp}@test.local`, password: 'test', role: Role.ADMIN, isVerified: true, isActive: true } });
    ilAnkara = await prisma.user.create({ data: { organizationId: organization.id, provinceId: ankara.id, name: 'Ankara İl Sorumlusu', email: `dash-il-${stamp}@test.local`, password: 'test', role: Role.IL_SORUMLUSU, isVerified: true, isActive: true } });
    ilIstanbul = await prisma.user.create({ data: { organizationId: organization.id, provinceId: istanbul.id, name: 'İstanbul İl Sorumlusu', email: `dash-il-ist-${stamp}@test.local`, password: 'test', role: Role.IL_SORUMLUSU, isVerified: true, isActive: true } });
    ilEmpty = await prisma.user.create({ data: { organizationId: organization.id, provinceId: emptyProvince.id, name: 'Boş İl Sorumlusu', email: `dash-il-empty-${stamp}@test.local`, password: 'test', role: Role.IL_SORUMLUSU, isVerified: true, isActive: true } });
    ilPassiveProvince = await prisma.user.create({ data: { organizationId: organization.id, provinceId: passiveProvince.id, name: 'Pasif İl Sorumlusu', email: `dash-il-passive-${stamp}@test.local`, password: 'test', role: Role.IL_SORUMLUSU, isVerified: true, isActive: true } });
    ilNoProvince = await prisma.user.create({ data: { organizationId: organization.id, provinceId: null, name: 'İlsiz Sorumlu', email: `dash-il-noprov-${stamp}@test.local`, password: 'test', role: Role.IL_SORUMLUSU, isVerified: true, isActive: true } });
    ilInactive = await prisma.user.create({ data: { organizationId: organization.id, provinceId: ankara.id, name: 'Pasif Kullanıcı', email: `dash-il-inactive-${stamp}@test.local`, password: 'test', role: Role.IL_SORUMLUSU, isVerified: true, isActive: false } });
    volunteerUser = await prisma.user.create({ data: { organizationId: organization.id, provinceId: ankara.id, name: 'Gönüllü Kullanıcı', email: `dash-volunteer-${stamp}@test.local`, password: 'test', role: Role.VOLUNTEER, isVerified: true, isActive: true } });

    ankaraActive = await prisma.volunteer.create({
      data: { organizationId: organization.id, provinceId: ankara.id, name: 'Ankara Aktif', city: 'Ankara', gender: 'Kadın', age: 25, education: 'Lisans', active: true, createdAt: new Date(Date.UTC(targetYear, 0, 15)) },
    });
    ankaraPassive = await prisma.volunteer.create({
      data: { organizationId: organization.id, provinceId: ankara.id, name: 'Ankara Pasif', city: 'Ankara', gender: 'Erkek', age: 34, education: 'Lise', active: false, createdAt: new Date(Date.UTC(targetYear, 1, 20)) },
    });
    ankaraPrior = await prisma.volunteer.create({
      data: { organizationId: organization.id, provinceId: ankara.id, name: 'Ankara Önceki Yıl', city: 'Ankara', gender: 'Kadın', age: 30, education: 'Yüksek Lisans', active: true, createdAt: new Date(Date.UTC(targetYear - 2, 5, 1)) },
    });
    ankaraEmpty = await prisma.volunteer.create({
      data: { organizationId: otherOrganization.id, provinceId: emptyProvince.id, name: 'Diğer Organizasyon Boş İl', city: 'Ankara', gender: 'Erkek', age: 28, education: 'Lisans', active: true },
    });
    istanbulVolunteer = await prisma.volunteer.create({
      data: { organizationId: organization.id, provinceId: istanbul.id, name: 'İstanbul Gönüllü', city: 'İstanbul', gender: 'Kadın', age: 22, education: 'Yüksek Lisans', active: true, createdAt: new Date(Date.UTC(targetYear, 0, 10)) },
    });
    otherOrgVolunteer = await prisma.volunteer.create({
      data: { organizationId: otherOrganization.id, provinceId: ankara.id, name: 'Diğer Organizasyon Gönüllü', city: 'Ankara', gender: 'Erkek', age: 31, education: 'Lisans', active: true, createdAt: new Date(Date.UTC(targetYear, 0, 10)) },
    });

    ankaraCompletedEvent = await prisma.event.create({
      data: { organizationId: organization.id, provinceId: ankara.id, name: 'Ankara Tamamlanan', date: new Date(Date.UTC(targetYear, 2, 10)), startsAt: new Date(Date.UTC(targetYear, 2, 10, 9)), endsAt: new Date(Date.UTC(targetYear, 2, 10, 12)), capacity: 50, completed: true, status: 'COMPLETED', time: '09:00', address: 'Ankara Kızılay' },
    });
    ankaraUpcomingEvent = await prisma.event.create({
      data: { organizationId: organization.id, provinceId: ankara.id, name: 'Ankara Yaklaşan', date: new Date(Date.UTC(targetYear, 5, 10)), startsAt: new Date(Date.UTC(targetYear, 5, 10, 13)), endsAt: new Date(Date.UTC(targetYear, 5, 10, 16)), capacity: 40, completed: false, status: 'SCHEDULED', time: '13:00', address: 'Ankara Çankaya' },
    });
    ankaraCancelledEvent = await prisma.event.create({
      data: { organizationId: organization.id, provinceId: ankara.id, name: 'Ankara İptal', date: new Date(Date.UTC(targetYear, 6, 10)), completed: false, status: 'CANCELLED' },
    });
    ankaraOtherYearEvent = await prisma.event.create({
      data: { organizationId: organization.id, provinceId: ankara.id, name: 'Ankara Bu Yıl', date: new Date(Date.UTC(currentYear, 2, 10)), completed: true, status: 'COMPLETED' },
    });
    istanbulEvent = await prisma.event.create({
      data: { organizationId: organization.id, provinceId: istanbul.id, name: 'İstanbul Tamamlanan', date: new Date(Date.UTC(targetYear, 2, 10)), completed: true, status: 'COMPLETED' },
    });
    otherOrgEvent = await prisma.event.create({
      data: { organizationId: otherOrganization.id, provinceId: ankara.id, name: 'Diğer Organizasyon Etkinliği', date: new Date(Date.UTC(targetYear, 2, 10)), completed: true, status: 'COMPLETED' },
    });

    await prisma.eventParticipant.createMany({
      data: [
        { eventId: ankaraCompletedEvent.id, volunteerId: ankaraActive.id, attended: true, attendanceHours: 2.5 },
        // Saat kaydı yoklama işaretinden bağımsız olarak toplanır.
        { eventId: ankaraCompletedEvent.id, volunteerId: ankaraPassive.id, attended: false, attendanceHours: 1.25 },
        // Farklı ildeki gönüllü Ankara etkinliğine bağlı olsa bile Ankara sayımına girmemeli.
        { eventId: ankaraCompletedEvent.id, volunteerId: istanbulVolunteer.id, attended: true, attendanceHours: 5 },
        { eventId: ankaraUpcomingEvent.id, volunteerId: ankaraPrior.id, attended: null, attendanceHours: null },
        { eventId: istanbulEvent.id, volunteerId: istanbulVolunteer.id, attended: true, attendanceHours: 4 },
        { eventId: ankaraOtherYearEvent.id, volunteerId: ankaraActive.id, attended: true, attendanceHours: 10 },
        { eventId: otherOrgEvent.id, volunteerId: otherOrgVolunteer.id, attended: true, attendanceHours: 3 },
      ],
    });

    generalNotification = await prisma.notification.create({
      data: { organizationId: organization.id, userId: ilAnkara.id, message: 'Genel duyuru', type: 'GENERAL' },
    });
    ankaraNotification = await prisma.notification.create({
      data: { organizationId: organization.id, userId: ilAnkara.id, message: 'Ankara etkinlik bildirimi', type: 'EVENT_COMPLETED', eventId: ankaraCompletedEvent.id },
    });
    wrongProvinceNotification = await prisma.notification.create({
      data: { organizationId: organization.id, userId: ilAnkara.id, message: 'İstanbul yanlış bildirim', type: 'EVENT_COMPLETED', eventId: istanbulEvent.id },
    });
    formNotification = await prisma.notification.create({
      data: { organizationId: organization.id, userId: ilAnkara.id, message: 'Form bildirimi', type: 'FORM_SUBMISSION', formId: 987654 },
    });
    istanbulNotification = await prisma.notification.create({
      data: { organizationId: organization.id, userId: ilIstanbul.id, message: 'İstanbul etkinlik bildirimi', type: 'EVENT_COMPLETED', eventId: istanbulEvent.id },
    });
    adminNotification = await prisma.notification.create({
      data: { organizationId: organization.id, userId: admin.id, message: 'Admin genel bildirimi', type: 'GENERAL' },
    });

    tokenAdmin = sign(admin);
    tokenOtherAdmin = sign(otherAdmin);
    tokenIlAnkara = sign(ilAnkara);
    tokenIlIstanbul = sign(ilIstanbul);
    tokenIlEmpty = sign(ilEmpty);
    tokenIlPassiveProvince = sign(ilPassiveProvince);
    tokenIlNoProvince = sign(ilNoProvince);
    tokenIlInactive = sign(ilInactive);
    tokenVolunteer = sign(volunteerUser);
  });

  after(async () => {
    const cleanupErrors = [];
    const runCleanupStep = async (name, fn) => {
      try { await fn(); } catch (error) { cleanupErrors.push({ name, error }); }
    };

    const organizationIds = [organization, otherOrganization].filter(Boolean).map((org) => org.id);
    const userIds = [admin, otherAdmin, ilAnkara, ilIstanbul, ilEmpty, ilPassiveProvince, ilNoProvince, ilInactive, volunteerUser].filter(Boolean).map((user) => user.id);
    if (organizationIds.length) {
      await runCleanupStep('asenkron audit yazımlarını bekleme', () => new Promise((resolve) => setTimeout(resolve, 300)));
      await runCleanupStep('auditLog temizliği', () => prisma.auditLog.deleteMany({ where: { OR: [{ organizationId: { in: organizationIds } }, ...(userIds.length ? [{ userId: { in: userIds } }] : [])] } }));
      await runCleanupStep('eventParticipant temizliği', () => prisma.eventParticipant.deleteMany({ where: { OR: [{ volunteer: { organizationId: { in: organizationIds } } }, { event: { organizationId: { in: organizationIds } } }] } }));
      await runCleanupStep('notification temizliği', () => prisma.notification.deleteMany({ where: { organizationId: { in: organizationIds } } }));
      await runCleanupStep('volunteer temizliği', () => prisma.volunteer.deleteMany({ where: { organizationId: { in: organizationIds } } }));
      await runCleanupStep('event temizliği', () => prisma.event.deleteMany({ where: { organizationId: { in: organizationIds } } }));
      await runCleanupStep('user temizliği', () => prisma.user.deleteMany({ where: { organizationId: { in: organizationIds } } }));
      await runCleanupStep('organization temizliği', () => prisma.organization.deleteMany({ where: { id: { in: organizationIds } } }));
      await runCleanupStep('kalan kayıt doğrulaması', async () => {
        const leftover = {
          organizations: await prisma.organization.count({ where: { id: { in: organizationIds } } }),
          users: await prisma.user.count({ where: { organizationId: { in: organizationIds } } }),
          volunteers: await prisma.volunteer.count({ where: { organizationId: { in: organizationIds } } }),
          events: await prisma.event.count({ where: { organizationId: { in: organizationIds } } }),
          notifications: await prisma.notification.count({ where: { organizationId: { in: organizationIds } } }),
        };
        assert.deepEqual(leftover, { organizations: 0, users: 0, volunteers: 0, events: 0, notifications: 0 }, `Geçici test kayıtları temizlenemedi: ${JSON.stringify(leftover)}`);
      });
    }
    if (emptyProvince) await runCleanupStep('boş il temizliği', () => prisma.province.deleteMany({ where: { id: emptyProvince.id } }));
    if (passiveProvince) await runCleanupStep('pasif il temizliği', () => prisma.province.deleteMany({ where: { id: passiveProvince.id } }));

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

  test('1) Dashboard uçları token ister; VOLUNTEER erişemez, ADMIN organizasyon kapsamını korur', async () => {
    for (const path of ['/dashboard/province', '/dashboard/stats', '/dashboard/range']) {
      const anonymous = await api(path, null);
      assert.equal(anonymous.status, 401, `${path} tokensız 401 dönmeli`);
      const volunteer = await api(path, tokenVolunteer);
      assert.equal(volunteer.status, 403, `${path} VOLUNTEER için 403 dönmeli`);
    }

    const adminProvince = await api('/dashboard/province', tokenAdmin);
    assert.equal(adminProvince.status, 403, 'ADMIN IL dashboard ucuna erişememeli');

    const adminStats = await api(`/dashboard/stats?year=${targetYear}`, tokenAdmin);
    assert.equal(adminStats.status, 200);
    assert.equal(adminStats.body.pagination.total, 4, 'ADMIN kendi organizasyonundaki tüm gönüllüleri görmeli');
    assert.ok(!JSON.stringify(adminStats.body).includes('Diğer Organizasyon Gönüllü'));

    const otherAdminStats = await api(`/dashboard/stats?year=${targetYear}`, tokenOtherAdmin);
    assert.equal(otherAdminStats.status, 200);
    assert.equal(otherAdminStats.body.pagination.total, 2, 'Diğer organizasyon yalnızca kendi gönüllülerini görmeli');

    const adminRange = await api(`/dashboard/range?startYear=${targetYear}&endYear=${targetYear}`, tokenAdmin);
    assert.equal(adminRange.status, 200);
    assert.equal(adminRange.body.data[0].total, 3, 'ADMIN yıl aralığı yalnızca o yıl eklenen gönüllüleri sayar');
  });

  test('2) Pasif kullanıcı, il ataması olmayan ve pasif ili olan IL kullanıcıları güvenli şekilde reddedilir', async () => {
    for (const path of ['/dashboard/province', '/dashboard/stats', '/dashboard/range']) {
      const inactive = await api(path, tokenIlInactive);
      assert.equal(inactive.status, 401, `${path} pasif kullanıcı için 401`);
      const noProvince = await api(path, tokenIlNoProvince);
      assert.equal(noProvince.status, 403, `${path} il ataması olmayan kullanıcı için 403`);
      const passiveProvince = await api(path, tokenIlPassiveProvince);
      assert.equal(passiveProvince.status, 403, `${path} pasif il için 403`);
    }
  });

  test('3) IL dashboard yalnızca kendi ilinin gerçek verilerini ve seçili yılın tutarlı istatistiklerini döndürür', async () => {
    const response = await api(`/dashboard/province?year=${targetYear}`, tokenIlAnkara);
    assert.equal(response.status, 200);
    const body = response.body;
    assert.equal(body.province.name, 'Ankara');
    assert.equal(body.year, targetYear);
    assert.deepEqual(body.volunteers, { total: 3, active: 2, passive: 1 });
    assert.deepEqual(body.statusDistribution, [
      { status: 'Aktif', count: 2 },
      { status: 'Pasif', count: 1 },
    ]);

    const january = body.volunteerGrowth.find((item) => item.month === 'Ocak');
    const february = body.volunteerGrowth.find((item) => item.month === 'Şubat');
    const march = body.volunteerGrowth.find((item) => item.month === 'Mart');
    assert.deepEqual({ newVolunteers: january.newVolunteers, cumulative: january.cumulative }, { newVolunteers: 1, cumulative: 2 });
    assert.deepEqual({ newVolunteers: february.newVolunteers, cumulative: february.cumulative }, { newVolunteers: 1, cumulative: 3 });
    assert.deepEqual({ newVolunteers: march.newVolunteers, cumulative: march.cumulative }, { newVolunteers: 0, cumulative: 3 });

    assert.deepEqual({ total: body.events.total, completed: body.events.completed, upcoming: body.events.upcoming }, { total: 3, completed: 1, upcoming: 1 });
    assert.deepEqual(body.events.upcomingList.map((event) => event.name), ['Ankara Yaklaşan']);
    assert.deepEqual(body.calendarEvents.map((event) => event.name), ['Ankara Tamamlanan', 'Ankara Yaklaşan', 'Ankara İptal']);
    assert.ok(body.calendarEvents.every((event) => String(event.date).startsWith(String(targetYear))));

    assert.deepEqual(body.participation, {
      registrations: 3,
      volunteers: 3,
      events: 2,
      attended: 1,
      attendedVolunteers: 1,
      attendedEvents: 1,
      totalAttendanceHours: 3.75,
      attendanceRate: 33,
      averagePerEvent: 1,
    });
    assert.equal(JSON.stringify(body).includes('İstanbul Gönüllü'), false);
    assert.equal(JSON.stringify(body).includes('Diğer Organizasyon'), false);

    const marchParticipation = body.monthlyParticipation[2];
    assert.equal(marchParticipation.month, 'Mart');
    assert.deepEqual(
      {
        registrations: marchParticipation.registrations,
        volunteers: marchParticipation.volunteers,
        attended: marchParticipation.attended,
        attendedVolunteers: marchParticipation.attendedVolunteers,
        totalAttendanceHours: marchParticipation.totalAttendanceHours,
      },
      { registrations: 2, volunteers: 2, attended: 1, attendedVolunteers: 1, totalAttendanceHours: 3.75 },
    );
    assert.deepEqual(
      Object.fromEntries(body.educationDistribution.map((item) => [item.education, item.count])),
      { Lisans: 1, Lise: 1, 'Yüksek Lisans': 1 },
    );
    assert.deepEqual(
      Object.fromEntries(body.genderDistribution.map((item) => [item.gender, item.count])),
      { Kadın: 2, Erkek: 1 },
    );
    assert.deepEqual(body.latestVolunteers.map((item) => item.name).sort(), ['Ankara Aktif', 'Ankara Pasif', 'Ankara Önceki Yıl']);

    const currentYearResponse = await api(`/dashboard/province?year=${currentYear}`, tokenIlAnkara);
    assert.equal(currentYearResponse.status, 200);
    assert.equal(currentYearResponse.body.year, currentYear);
    assert.deepEqual({ total: currentYearResponse.body.events.total, completed: currentYearResponse.body.events.completed, upcoming: currentYearResponse.body.events.upcoming }, { total: 1, completed: 1, upcoming: 0 });
    assert.equal(currentYearResponse.body.events.upcomingList.length, 0);
    assert.deepEqual(currentYearResponse.body.participation, {
      registrations: 1,
      volunteers: 1,
      events: 1,
      attended: 1,
      attendedVolunteers: 1,
      attendedEvents: 1,
      totalAttendanceHours: 10,
      attendanceRate: 100,
      averagePerEvent: 1,
    });
    assert.deepEqual(currentYearResponse.body.calendarEvents.map((event) => event.name), ['Ankara Bu Yıl']);

    const defaultYear = await api('/dashboard/province', tokenIlAnkara);
    assert.equal(defaultYear.status, 200);
    assert.equal(defaultYear.body.year, currentYear, 'Yıl verilmezse mevcut yıl kullanılmalı');

    const stats = await api(`/dashboard/stats?year=${targetYear}&provinceId=${istanbul.id}`, tokenIlAnkara);
    assert.equal(stats.status, 200);
    assert.deepEqual(stats.body.volunteers.map((item) => item.name).sort(), ['Ankara Aktif', 'Ankara Pasif', 'Ankara Önceki Yıl']);
    const range = await api(`/dashboard/range?startYear=${targetYear}&endYear=${targetYear}&provinceId=${istanbul.id}`, tokenIlAnkara);
    assert.equal(range.status, 200);
    assert.equal(range.body.data[0].total, 2, 'IL yıl aralığı yalnızca kendi ilinde o yıl eklenen gönüllüleri sayar');
    assert.deepEqual(range.body.data[0].region, { Ankara: 2 });
  });

  test('4) Boş ilde sahte veri üretilmez, tüm alanlar gerçek boş yapılarla döner', async () => {
    const response = await api(`/dashboard/province?year=${targetYear}`, tokenIlEmpty);
    assert.equal(response.status, 200);
    const body = response.body;
    assert.equal(body.province.name, emptyProvince.name);
    assert.deepEqual(body.volunteers, { total: 0, active: 0, passive: 0 });
    assert.deepEqual(body.statusDistribution, []);
    assert.equal(body.volunteerGrowth.every((item) => item.newVolunteers === 0 && item.cumulative === 0), true);
    assert.deepEqual(body.events, { total: 0, completed: 0, upcoming: 0, upcomingList: [] });
    assert.deepEqual(body.calendarEvents, []);
    assert.deepEqual(body.participation, {
      registrations: 0,
      volunteers: 0,
      events: 0,
      attended: 0,
      attendedVolunteers: 0,
      attendedEvents: 0,
      totalAttendanceHours: 0,
      attendanceRate: null,
      averagePerEvent: null,
    });
    assert.equal(body.monthlyParticipation.every((item) => item.registrations === 0 && item.attended === 0 && item.totalAttendanceHours === 0), true);
    assert.deepEqual(body.educationDistribution, []);
    assert.deepEqual(body.genderDistribution, []);
    assert.deepEqual(body.latestVolunteers, []);
  });

  test('5) IL bildirimleri kendi ilindeki etkinlikler ve genel bildirimlerle sınırlıdır; okunamaz ve silinemez', async () => {
    const list = await api('/notifications?page=1&limit=50', tokenIlAnkara);
    assert.equal(list.status, 200);
    const ids = list.body.notifications.map((item) => item.id);
    assert.ok(ids.includes(generalNotification.id), 'Genel bildirim görünmeli');
    assert.ok(ids.includes(ankaraNotification.id), 'Kendi ilindeki etkinlik bildirimi görünmeli');
    assert.equal(ids.includes(wrongProvinceNotification.id), false, 'Başka ilin etkinlik bildirimi görünmemeli');
    assert.equal(ids.includes(formNotification.id), false, 'Form bildirimi IL kapsamında görünmemeli');
    assert.equal(ids.includes(istanbulNotification.id), false, 'Başka kullanıcının bildirimi görünmemeli');
    assert.ok(list.body.unreadCount >= 2);

    const wrongRead = await api(`/notifications/${wrongProvinceNotification.id}/read`, tokenIlAnkara, { method: 'PUT' });
    assert.equal(wrongRead.status, 404);
    const wrongDelete = await api(`/notifications/${wrongProvinceNotification.id}`, tokenIlAnkara, { method: 'DELETE' });
    assert.equal(wrongDelete.status, 404);
    assert.equal((await prisma.notification.findUnique({ where: { id: wrongProvinceNotification.id } })).read, false);

    const ownRead = await api(`/notifications/${generalNotification.id}/read`, tokenIlAnkara, { method: 'PUT' });
    assert.equal(ownRead.status, 200);
    assert.equal((await prisma.notification.findUnique({ where: { id: generalNotification.id } })).read, true);

    const otherUserRead = await api(`/notifications/${istanbulNotification.id}/read`, tokenIlAnkara, { method: 'PUT' });
    assert.equal(otherUserRead.status, 404);

    const istanbulList = await api('/notifications?page=1&limit=50', tokenIlIstanbul);
    assert.equal(istanbulList.status, 200);
    const istanbulIds = istanbulList.body.notifications.map((item) => item.id);
    assert.ok(istanbulIds.includes(istanbulNotification.id));
    assert.equal(istanbulIds.includes(ankaraNotification.id), false);
    const istanbulRead = await api(`/notifications/${istanbulNotification.id}/read`, tokenIlIstanbul, { method: 'PUT' });
    assert.equal(istanbulRead.status, 200);
    const istanbulDelete = await api(`/notifications/${istanbulNotification.id}`, tokenIlIstanbul, { method: 'DELETE' });
    assert.equal(istanbulDelete.status, 200);
    assert.equal(await prisma.notification.findUnique({ where: { id: istanbulNotification.id } }), null);

    const adminList = await api('/notifications?page=1&limit=50', tokenAdmin);
    assert.equal(adminList.status, 200);
    assert.ok(adminList.body.notifications.some((item) => item.id === adminNotification.id));

    const ownDelete = await api(`/notifications/${ankaraNotification.id}`, tokenIlAnkara, { method: 'DELETE' });
    assert.equal(ownDelete.status, 200);
    assert.equal(await prisma.notification.findUnique({ where: { id: ankaraNotification.id } }), null);
  });
}
