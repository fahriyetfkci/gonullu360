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
  test('İl Sorumlusu gönüllü yönetimi entegrasyon testleri', {
    skip: 'Güvenli izole TEST_DATABASE_URL tanımlı değil (localhost + adında "test" geçen ayrı veritabanı gerekli). Demo veritabanında çalıştırılmaz.',
  }, () => {});
} else {
  process.env.DATABASE_URL = TEST_DATABASE_URL;
  process.env.NODE_ENV = 'test';
  // Testler yalnızca Redis DB 15'i kullanır; DB 0'daki diğer uygulama anahtarlarına dokunulmaz.
  process.env.REDIS_URL = 'redis://127.0.0.1:6380/15';
  // Test tekrarlarında paylaşılan Redis DB 15 sayaçları nedeniyle 429 üretmemesi için test prosesine özel yüksek limit.
  process.env.RATE_LIMIT_MAX = '100000';
  process.env.WRITE_RATE_LIMIT_MAX = '10000';

  const { PrismaClient, Role } = require('@prisma/client');
  const jwt = require('jsonwebtoken');
  const { redis, connectRedis, disconnectRedis } = require('../dist/db/redis');

  const prisma = new PrismaClient();
  const password = 'TestOnly-IlVolunteers-Pass-2026!';
  let app;
  let server;
  let baseUrl;
  let config;
  let organization;
  let otherOrganization;
  let adminUser;
  let ilAnkara;
  let volunteerUser;
  let ankara;
  let istanbul;
  let ownVolunteer;
  let ownPassiveVolunteer;
  let otherVolunteer;
  let otherOrgVolunteer;
  let ownEvent;
  let ownSecondEvent;
  let otherEvent;
  let tokenAdmin;
  let tokenIl;
  let tokenVolunteer;
  let stamp;

  function sign(user) {
    return jwt.sign({
      id: user.id,
      email: user.email,
      role: user.role,
      organizationId: user.organizationId,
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

    ankara = await ensureProvince(6, 'Ankara');
    istanbul = await ensureProvince(34, 'İstanbul');
    stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    organization = await prisma.organization.create({ data: { name: 'IL Volunteers Test', slug: `il-volunteers-${stamp}` } });
    otherOrganization = await prisma.organization.create({ data: { name: 'IL Volunteers Other Org', slug: `il-volunteers-other-${stamp}` } });

    adminUser = await prisma.user.create({
      data: { organizationId: organization.id, name: 'Test Gönüllü Admin', email: `admin-volunteers-${stamp}@test.local`, password, role: Role.ADMIN, isVerified: true, isActive: true },
    });
    ilAnkara = await prisma.user.create({
      data: { organizationId: organization.id, provinceId: ankara.id, name: 'Test Gönüllü IL Ankara', email: `il-ankara-volunteers-${stamp}@test.local`, password, role: Role.IL_SORUMLUSU, isVerified: true, isActive: true },
    });
    volunteerUser = await prisma.user.create({
      data: { organizationId: organization.id, provinceId: ankara.id, name: 'Test Gönüllü Kullanıcı', email: `volunteer-volunteers-${stamp}@test.local`, password, role: Role.VOLUNTEER, isVerified: true, isActive: true },
    });

    ownVolunteer = await prisma.volunteer.create({
      data: {
        organizationId: organization.id,
        provinceId: ankara.id,
        name: 'Ayşe Ankara Gönüllü',
        city: 'Ankara',
        gender: 'Kadın',
        age: 25,
        education: 'Lisans',
        active: true,
        createdAt: new Date('2026-01-10T00:00:00.000Z'),
        profile: {
          create: {
            volunteerCode: `#A-${stamp}`,
            birthDate: new Date('2000-05-04T00:00:00.000Z'),
            phone: '05551110001',
            email: `ayse.ankara.${stamp}@test.local`,
          },
        },
        interests: { create: [{ interest: 'Eğitim' }] },
        educations: { create: [{ level: 'Lisans', school: 'Ankara Üniversitesi', department: 'Psikoloji', startYear: 2019, current: true }] },
      },
    });
    ownPassiveVolunteer = await prisma.volunteer.create({
      data: {
        organizationId: organization.id,
        provinceId: ankara.id,
        name: 'Bora Ankara Pasif',
        city: 'Ankara',
        gender: 'Erkek',
        age: 31,
        education: 'Yüksek Lisans',
        active: false,
        createdAt: new Date('2026-02-15T00:00:00.000Z'),
        profile: { create: { volunteerCode: `#B-${stamp}`, phone: '05551110002', email: `bora.ankara.${stamp}@test.local` } },
      },
    });
    otherVolunteer = await prisma.volunteer.create({
      data: {
        organizationId: organization.id,
        provinceId: istanbul.id,
        name: 'Cem İstanbul Gönüllü',
        city: 'İstanbul',
        gender: 'Erkek',
        age: 29,
        education: 'Lisans',
        active: true,
        createdAt: new Date('2026-03-05T00:00:00.000Z'),
        profile: { create: { volunteerCode: `#C-${stamp}`, phone: `05559990003`, email: `cem.istanbul.${stamp}@test.local` } },
      },
    });
    otherOrgVolunteer = await prisma.volunteer.create({
      data: {
        organizationId: otherOrganization.id,
        provinceId: ankara.id,
        name: 'Diğer Organizasyon Gönüllüsü',
        city: 'Ankara',
        gender: 'Kadın',
        age: 27,
        education: 'Lisans',
        active: true,
        profile: { create: { volunteerCode: `#D-${stamp}`, phone: `05559990004`, email: `other.org.${stamp}@test.local` } },
      },
    });

    ownEvent = await prisma.event.create({
      data: { organizationId: organization.id, provinceId: ankara.id, name: 'Ankara Etkinliği 1', date: new Date('2026-04-01T00:00:00.000Z'), target: 20, completed: true },
    });
    ownSecondEvent = await prisma.event.create({
      data: { organizationId: organization.id, provinceId: ankara.id, name: 'Ankara Etkinliği 2', date: new Date('2026-05-01T00:00:00.000Z'), target: 20, completed: false },
    });
    otherEvent = await prisma.event.create({
      data: { organizationId: organization.id, provinceId: istanbul.id, name: 'İstanbul Etkinliği', date: new Date('2026-04-10T00:00:00.000Z'), target: 20, completed: true },
    });
    await prisma.eventParticipant.createMany({
      data: [
        { volunteerId: ownVolunteer.id, eventId: ownEvent.id, attended: true, attendanceHours: 2.5 },
        // Saat, katılım işaretinden bağımsız olarak gerçek kayıttan toplanır.
        { volunteerId: ownVolunteer.id, eventId: ownSecondEvent.id, attended: null, attendanceHours: 1.25 },
        { volunteerId: otherVolunteer.id, eventId: otherEvent.id, attended: true, attendanceHours: 5 },
      ],
    });

    tokenAdmin = sign(adminUser);
    tokenIl = sign(ilAnkara);
    tokenVolunteer = sign(volunteerUser);
  });

  after(async () => {
    const cleanupErrors = [];
    const runCleanupStep = async (name, fn) => {
      try { await fn(); } catch (error) { cleanupErrors.push({ name, error }); }
    };

    const organizationIds = [organization, otherOrganization].filter(Boolean).map((org) => org.id);
    if (organizationIds.length) {
      await runCleanupStep('asenkron audit yazımlarını bekleme', () => new Promise((resolve) => setTimeout(resolve, 300)));
      await runCleanupStep('auditLog temizliği', () => prisma.auditLog.deleteMany({
        where: {
          OR: [
            { organizationId: { in: organizationIds } },
            ...(adminUser || ilAnkara || volunteerUser ? [{ userId: { in: [adminUser, ilAnkara, volunteerUser].filter(Boolean).map((user) => user.id) } }] : []),
          ],
        },
      }));
      await runCleanupStep('eventParticipant temizliği', () => prisma.eventParticipant.deleteMany({
        where: {
          OR: [
            { volunteer: { organizationId: { in: organizationIds } } },
            { event: { organizationId: { in: organizationIds } } },
          ],
        },
      }));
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
        };
        assert.deepEqual(leftover, { organizations: 0, users: 0, volunteers: 0, events: 0 }, `Geçici test kayıtları temizlenemedi: ${JSON.stringify(leftover)}`);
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

  test('1) Gönüllü yönetimi GET endpointleri token ister; VOLUNTEER 403, harita yalnızca ADMIN erişimlidir', async () => {
    const paths = [
      '/volunteers',
      '/volunteers/grouped',
      `/volunteers/${ownVolunteer.id}`,
      `/volunteers/${ownVolunteer.id}/profile`,
      `/volunteers/${ownVolunteer.id}/educations`,
      `/volunteers/duplicate-check?phone=05551110001`,
      '/volunteers/map',
    ];
    for (const path of paths) {
      const anonymous = await api(path, null);
      assert.equal(anonymous.status, 401, `${path} tokensız 401 dönmeli`);
      const volunteer = await api(path, tokenVolunteer);
      assert.equal(volunteer.status, 403, `${path} VOLUNTEER için 403 dönmeli`);
    }

    const ilMap = await api('/volunteers/map', tokenIl);
    assert.equal(ilMap.status, 403, 'IL_SORUMLUSU haritaya erişememeli');
    const adminMap = await api('/volunteers/map', tokenAdmin);
    assert.equal(adminMap.status, 200, 'ADMIN haritaya erişebilmeli');
    assert.equal(adminMap.body.cities.length, 81);
  });

  test('2) IL kendi ilini listeler; telefon/e-posta araması, filtreler ve gerçek toplam katılım saati doğru döner', async () => {
    const list = await api('/volunteers?page=1&limit=100', tokenIl);
    assert.equal(list.status, 200);
    assert.deepEqual(new Set(list.body.volunteers.map((v) => v.id)), new Set([ownVolunteer.id, ownPassiveVolunteer.id]));
    assert.equal(list.body.pagination.total, 2);
    assert.equal(list.body.scope.provinceId, ankara.id);
    assert.equal(list.body.scope.provinceName, 'Ankara');

    const own = list.body.volunteers.find((v) => v.id === ownVolunteer.id);
    assert.equal(own.phone, '05551110001');
    assert.equal(own.email, `ayse.ankara.${stamp}@test.local`);
    assert.equal(own.birthDate.slice(0, 10), '2000-05-04');
    assert.equal(own.provinceName, 'Ankara');
    assert.equal(own.city, 'Ankara');
    assert.equal(own.education, 'Lisans');
    assert.equal(own.volunteerCode, `#A-${stamp}`);
    assert.equal(own.eventCount, 2);
    assert.equal(own.totalAttendanceHours, 3.75, 'Toplam saat yalnızca EventParticipant.attendanceHours kayıtlarından gelmeli');

    const passive = list.body.volunteers.find((v) => v.id === ownPassiveVolunteer.id);
    assert.equal(passive.eventCount, 0);
    assert.equal(passive.totalAttendanceHours, 0);

    const byPhone = await api('/volunteers?search=5551110001', tokenIl);
    assert.deepEqual(byPhone.body.volunteers.map((v) => v.id), [ownVolunteer.id]);

    const byEmail = await api(`/volunteers?search=${encodeURIComponent(`ayse.ankara.${stamp}`)}`, tokenIl);
    assert.deepEqual(byEmail.body.volunteers.map((v) => v.id), [ownVolunteer.id]);

    const byName = await api(`/volunteers?search=${encodeURIComponent('Bora')}`, tokenIl);
    assert.deepEqual(byName.body.volunteers.map((v) => v.id), [ownPassiveVolunteer.id]);

    const otherProvincePhone = await api('/volunteers?search=05559990003', tokenIl);
    assert.deepEqual(otherProvincePhone.body.volunteers, [], 'Başka ilin gönüllüsü IL aramasında görünmemeli');

    const passiveOnly = await api(`/volunteers?status=${encodeURIComponent('Pasif Gönüllü')}`, tokenIl);
    assert.deepEqual(passiveOnly.body.volunteers.map((v) => v.id), [ownPassiveVolunteer.id]);

    const selectedEducation = await api(`/volunteers?education=${encodeURIComponent('Yüksek Lisans')}`, tokenIl);
    assert.deepEqual(selectedEducation.body.volunteers.map((v) => v.id), [ownPassiveVolunteer.id]);

    const dateFiltered = await api('/volunteers?startDate=2026-02-01&endDate=2026-12-31', tokenIl);
    assert.deepEqual(dateFiltered.body.volunteers.map((v) => v.id), [ownPassiveVolunteer.id]);

    const paged = await api('/volunteers?page=2&limit=1&sortField=applicationDate&sortDirection=asc', tokenIl);
    assert.equal(paged.body.volunteers.length, 1);
    assert.equal(paged.body.volunteers[0].id, ownPassiveVolunteer.id);
    assert.equal(paged.body.pagination.total, 2);

    const attemptedProvinceOverride = await api(`/volunteers?provinceId=${istanbul.id}`, tokenIl);
    assert.deepEqual(new Set(attemptedProvinceOverride.body.volunteers.map((v) => v.id)), new Set([ownVolunteer.id, ownPassiveVolunteer.id]));

    const adminList = await api('/volunteers?page=1&limit=100', tokenAdmin);
    assert.equal(adminList.status, 200);
    assert.deepEqual(new Set(adminList.body.volunteers.map((v) => v.id)), new Set([ownVolunteer.id, ownPassiveVolunteer.id, otherVolunteer.id]));
    assert.ok(!adminList.body.volunteers.some((v) => v.id === otherOrgVolunteer.id), 'Başka organizasyon gönüllüsü görünmemeli');

    const profile = await api(`/volunteers/${ownVolunteer.id}/profile`, tokenIl);
    assert.equal(profile.status, 200);
    assert.equal(profile.body.totalAttendanceHours, 3.75);
    assert.equal(profile.body.provinceName, 'Ankara');
    assert.equal(profile.body.contact.phone, '05551110001');
    assert.equal(profile.body.contact.email, `ayse.ankara.${stamp}@test.local`);
    assert.equal(profile.body.birthDate.slice(0, 10), '2000-05-04');
    assert.equal(profile.body.department, null);
    assert.equal(profile.body.events.length, 2);
    assert.deepEqual(new Set(profile.body.events.map((event) => event.attendanceHours)), new Set([2.5, 1.25]));
    assert.equal(profile.body.educations[0].school, 'Ankara Üniversitesi');
    assert.deepEqual(profile.body.interests, ['Eğitim']);
  });

  test('3) IL farklı il kaydına ve merkezi işlemlere erişemez, STK alanlarını değiştiremez, il/şehir sunucudan atanır', async () => {
    for (const path of [
      `/volunteers/${otherVolunteer.id}`,
      `/volunteers/${otherVolunteer.id}/profile`,
      `/volunteers/${otherVolunteer.id}/educations`,
    ]) {
      const response = await api(path, tokenIl);
      assert.equal(response.status, 404, `${path} farklı il kaydını döndürmemeli`);
    }

    const crossUpdate = await api(`/volunteers/${otherVolunteer.id}`, tokenIl, {
      method: 'PUT', body: JSON.stringify({ name: 'Ele Geçirildi' }),
    });
    assert.equal(crossUpdate.status, 404);

    const stkUpdate = await api(`/volunteers/${ownVolunteer.id}/profile`, tokenIl, {
      method: 'PUT', body: JSON.stringify({ isStkMember: true, stkTitle: 'Teşkilat Başkanı' }),
    });
    assert.equal(stkUpdate.status, 403, 'IL STK alanlarını güncelleyememeli');
    const unchangedProfile = await prisma.volunteerProfile.findUnique({ where: { volunteerId: ownVolunteer.id } });
    assert.equal(unchangedProfile.isStkMember, null);
    assert.equal(unchangedProfile.stkTitle, null);

    const allowedProfileUpdate = await api(`/volunteers/${ownVolunteer.id}/profile`, tokenIl, {
      method: 'PUT',
      body: JSON.stringify({
        birthDate: '1999-01-02',
        department: 'Saha Koordinasyon',
        phone: '05551112233',
        email: `guncel.ankara.${stamp}@test.local`,
        address: 'Ankara',
        interests: ['Eğitim', 'Sağlık'],
        languages: [{ language: 'İngilizce', level: 'B1' }],
        provinceId: istanbul.id,
        city: 'İstanbul',
      }),
    });
    assert.equal(allowedProfileUpdate.status, 200);
    assert.equal(allowedProfileUpdate.body.department, 'Saha Koordinasyon');
    assert.equal(allowedProfileUpdate.body.birthDate.slice(0, 10), '1999-01-02');
    assert.equal(allowedProfileUpdate.body.contact.phone, '05551112233');
    assert.equal(allowedProfileUpdate.body.provinceId, ankara.id);
    assert.equal((await prisma.volunteer.findUnique({ where: { id: ownVolunteer.id } })).provinceId, ankara.id, 'Profil güncellemesi il değiştirmemeli');

    const duplicateCrossProvince = await api('/volunteers/duplicate-check?phone=05559990003', tokenIl);
    assert.equal(duplicateCrossProvince.status, 200);
    assert.deepEqual(duplicateCrossProvince.body.duplicates, [], 'Başka ildeki telefon IL mükerrer kontrolünde görünmemeli');

    const create = await api('/volunteers', tokenIl, {
      method: 'POST',
      body: JSON.stringify({
        name: 'Yeni Ankara Gönüllü',
        city: 'İstanbul',
        provinceId: istanbul.id,
        gender: 'Kadın',
        age: 24,
        education: 'Lisans',
        phone: '05554445566',
        email: `yeni.ankara.${stamp}@test.local`,
      }),
    });
    assert.equal(create.status, 201);
    assert.equal(create.body.provinceId, ankara.id);
    assert.equal(create.body.city, 'Ankara');

    const update = await api(`/volunteers/${create.body.id}`, tokenIl, {
      method: 'PUT',
      body: JSON.stringify({ name: 'Yeni Ankara Güncel', city: 'İstanbul', provinceId: istanbul.id }),
    });
    assert.equal(update.status, 200);
    assert.equal(update.body.provinceId, ankara.id);
    assert.equal(update.body.city, 'Ankara');

    const educationCreate = await api(`/volunteers/${ownVolunteer.id}/educations`, tokenIl, {
      method: 'POST', body: JSON.stringify({ level: 'Lisans', school: 'X' }),
    });
    assert.equal(educationCreate.status, 403);

    const educationId = (await prisma.volunteerEducation.findFirst({ where: { volunteerId: ownVolunteer.id } })).id;
    const educationDelete = await api(`/volunteers/${ownVolunteer.id}/educations/${educationId}`, tokenIl, { method: 'DELETE' });
    assert.equal(educationDelete.status, 403);

    const deleteVolunteer = await api(`/volunteers/${create.body.id}`, tokenIl, { method: 'DELETE' });
    assert.equal(deleteVolunteer.status, 403);

    const importVolunteers = await api('/volunteers/import', tokenIl, {
      method: 'POST', body: JSON.stringify({ volunteers: [{ name: 'Toplu', city: 'Ankara', gender: 'Kadın', age: 20 }] }),
    });
    assert.equal(importVolunteers.status, 403);

    const undoImport = await api('/volunteers/import/undo', tokenIl, {
      method: 'POST', body: JSON.stringify({ volunteerIds: [create.body.id] }),
    });
    assert.equal(undoImport.status, 403);

    await prisma.volunteer.delete({ where: { id: create.body.id } });
  });

  test('4) ADMIN STK bilgilerini, eğitimleri ve silme işlemlerini yönetir', async () => {
    const profile = await api(`/volunteers/${ownVolunteer.id}/profile`, tokenAdmin);
    assert.equal(profile.status, 200);
    assert.equal(profile.body.totalAttendanceHours, 3.75);

    const stkUpdate = await api(`/volunteers/${ownVolunteer.id}/profile`, tokenAdmin, {
      method: 'PUT', body: JSON.stringify({ isStkMember: true, stkTitle: 'Teşkilat Başkanı' }),
    });
    assert.equal(stkUpdate.status, 200);
    assert.equal(stkUpdate.body.isStkMember, true);
    assert.equal(stkUpdate.body.stkTitle, 'Teşkilat Başkanı');

    const educationCreate = await api(`/volunteers/${ownVolunteer.id}/educations`, tokenAdmin, {
      method: 'POST', body: JSON.stringify({ level: 'Yüksek Lisans', school: 'ODTÜ', department: 'Sosyoloji', startYear: 2024, current: true }),
    });
    assert.equal(educationCreate.status, 201);
    assert.equal(educationCreate.body.school, 'ODTÜ');
    const educationDelete = await api(`/volunteers/${ownVolunteer.id}/educations/${educationCreate.body.id}`, tokenAdmin, { method: 'DELETE' });
    assert.equal(educationDelete.status, 200);

    const created = await api('/volunteers', tokenAdmin, {
      method: 'POST',
      body: JSON.stringify({ name: 'Admin Gönüllü', city: 'Ankara', gender: 'Erkek', age: 30, education: 'Lisans', phone: '05550009988' }),
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.phone, '05550009988');
    const removed = await api(`/volunteers/${created.body.id}`, tokenAdmin, { method: 'DELETE' });
    assert.equal(removed.status, 200);
    assert.equal(await prisma.volunteer.findUnique({ where: { id: created.body.id } }), null);
  });
}
