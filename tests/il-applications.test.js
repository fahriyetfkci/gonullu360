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
  test('İl Sorumlusu başvurular entegrasyon testleri', {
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
  const password = 'TestOnly-IlApplications-Pass-2026!';
  let app;
  let server;
  let baseUrl;
  let organization;
  let otherOrganization;
  let adminUser;
  let otherAdminUser;
  let ilAnkara;
  let ilIstanbul;
  let volunteerUser;
  let ankara;
  let istanbul;
  let ownApplication;
  let ownSecondApplication;
  let otherApplication;
  let nullApplication;
  let org2Application;
  let tokenIlAnkara;
  let tokenIlIstanbul;
  let tokenAdmin;
  let tokenVolunteer;
  let tokenOtherAdmin;

  async function login(organizationSlug, email) {
    const response = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ organizationSlug, email, password }),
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
    organization = await prisma.organization.create({ data: { name: 'IL Applications Test', slug: `il-applications-${stamp}` } });
    otherOrganization = await prisma.organization.create({ data: { name: 'IL Applications Other Org', slug: `il-applications-other-${stamp}` } });
    const hashed = await argon2.hash(password, { memoryCost: 4096, timeCost: 1, parallelism: 1 });

    adminUser = await prisma.user.create({
      data: { organizationId: organization.id, name: 'Test Başvuru Admin', email: `admin-applications-${stamp}@test.local`, password: hashed, role: Role.ADMIN, isVerified: true, isActive: true },
    });
    otherAdminUser = await prisma.user.create({
      data: { organizationId: otherOrganization.id, name: 'Test Diğer Organizasyon Admin', email: `other-admin-applications-${stamp}@test.local`, password: hashed, role: Role.ADMIN, isVerified: true, isActive: true },
    });
    ilAnkara = await prisma.user.create({
      data: { organizationId: organization.id, provinceId: ankara.id, name: 'Test Başvuru IL Ankara', email: `il-ankara-applications-${stamp}@test.local`, password: hashed, role: Role.IL_SORUMLUSU, isVerified: true, isActive: true },
    });
    ilIstanbul = await prisma.user.create({
      data: { organizationId: organization.id, provinceId: istanbul.id, name: 'Test Başvuru IL İstanbul', email: `il-istanbul-applications-${stamp}@test.local`, password: hashed, role: Role.IL_SORUMLUSU, isVerified: true, isActive: true },
    });
    volunteerUser = await prisma.user.create({
      data: { organizationId: organization.id, provinceId: ankara.id, name: 'Test Başvuru Gönüllü', email: `volunteer-applications-${stamp}@test.local`, password: hashed, role: Role.VOLUNTEER, isVerified: true, isActive: true },
    });

    ownApplication = await prisma.application.create({
      data: { organizationId: organization.id, provinceId: ankara.id, name: 'Ayşe Ankara Başvuru', city: 'Ankara', gender: 'Kadın', age: 24, education: 'Lisans', status: 'İşlem Bekliyor', phone: '05380000001' },
    });
    ownSecondApplication = await prisma.application.create({
      data: { organizationId: organization.id, provinceId: ankara.id, name: 'Zeynep Ankara Başvuru', city: 'Ankara', gender: 'Kadın', age: 27, education: 'Yüksek Lisans', status: 'Reddedildi', phone: '05380000002' },
    });
    otherApplication = await prisma.application.create({
      data: { organizationId: organization.id, provinceId: istanbul.id, name: 'İstanbul Başvuru', city: 'İstanbul', gender: 'Erkek', age: 30, education: 'Lisans', status: 'İşlem Bekliyor', phone: '05380000003' },
    });
    nullApplication = await prisma.application.create({
      data: { organizationId: organization.id, provinceId: null, name: 'İlsiz Başvuru', city: 'Bilinmeyen', gender: 'Erkek', age: 22, education: 'Ön Lisans', status: 'İşlem Bekliyor', phone: '05380000004' },
    });
    org2Application = await prisma.application.create({
      data: { organizationId: otherOrganization.id, provinceId: ankara.id, name: 'Diğer Organizasyon Ankara Başvuru', city: 'Ankara', gender: 'Kadın', age: 25, education: 'Lisans', status: 'İşlem Bekliyor', phone: '05380000005' },
    });

    tokenIlAnkara = await login(organization.slug, ilAnkara.email);
    tokenIlIstanbul = await login(organization.slug, ilIstanbul.email);
    tokenAdmin = await login(organization.slug, adminUser.email);
    tokenVolunteer = await login(organization.slug, volunteerUser.email);
    tokenOtherAdmin = await login(otherOrganization.slug, otherAdminUser.email);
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

    const organizationIds = [organization, otherOrganization].filter(Boolean).map(org => org.id);
    if (organizationIds.length) {
      const testUserIds = [adminUser, otherAdminUser, ilAnkara, ilIstanbul, volunteerUser].filter(Boolean).map(user => user.id);
      const auditWhere = {
        OR: [
          { organizationId: { in: organizationIds } },
          ...(testUserIds.length ? [{ userId: { in: testUserIds } }] : []),
        ],
      };
      await runCleanupStep('auditLog temizliği', () => prisma.auditLog.deleteMany({ where: auditWhere }));
      await runCleanupStep('application temizliği', () => prisma.application.deleteMany({ where: { organizationId: { in: organizationIds } } }));
      await runCleanupStep('volunteer temizliği', () => prisma.volunteer.deleteMany({ where: { organizationId: { in: organizationIds } } }));
      await runCleanupStep('user temizliği', () => prisma.user.deleteMany({ where: { organizationId: { in: organizationIds } } }));
      await runCleanupStep('organization temizliği', () => prisma.organization.deleteMany({ where: { id: { in: organizationIds } } }));
      await runCleanupStep('kalan kayıt doğrulaması', async () => {
        const leftover = {
          organizations: await prisma.organization.count({ where: { id: { in: organizationIds } } }),
          users: await prisma.user.count({ where: { organizationId: { in: organizationIds } } }),
          applications: await prisma.application.count({ where: { organizationId: { in: organizationIds } } }),
          volunteers: await prisma.volunteer.count({ where: { organizationId: { in: organizationIds } } }),
          auditLogs: await prisma.auditLog.count({ where: auditWhere }),
        };
        assert.deepEqual(
          leftover,
          { organizations: 0, users: 0, applications: 0, volunteers: 0, auditLogs: 0 },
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

  test('1) IL yalnızca kendi organizasyonu ve kendi iline ait başvuruları görür', async () => {
    const list = await api('/applications?page=1&limit=100', tokenIlAnkara);
    assert.equal(list.status, 200);
    assert.deepEqual(new Set(list.body.applications.map(item => item.id)), new Set([ownApplication.id, ownSecondApplication.id]));
    assert.equal(list.body.pagination.total, 2);
    assert.ok(list.body.applications.every(item => item.provinceId === ankara.id && item.provinceName === 'Ankara'));

    const ownDetail = await api(`/applications/${ownApplication.id}`, tokenIlAnkara);
    assert.equal(ownDetail.status, 200);
    assert.equal(ownDetail.body.provinceName, 'Ankara');
    assert.equal(ownDetail.body.phone, '05380000001');

    for (const forbiddenId of [otherApplication.id, nullApplication.id, org2Application.id]) {
      const response = await api(`/applications/${forbiddenId}`, tokenIlAnkara);
      assert.equal(response.status, 404, `Başvuru ${forbiddenId} IL Ankara tarafından görülmemeli`);
    }

    const all = await api('/applications/all?page=1&limit=100', tokenIlAnkara);
    assert.equal(all.status, 200);
    assert.deepEqual(new Set(all.body.applications.map(item => item.id)), new Set([ownApplication.id, ownSecondApplication.id]));
  });

  test('2) VOLUNTEER üç GET endpointinden de 403 alır', async () => {
    const list = await api('/applications', tokenVolunteer);
    assert.equal(list.status, 403);
    const all = await api('/applications/all', tokenVolunteer);
    assert.equal(all.status, 403);
    const detail = await api(`/applications/${ownApplication.id}`, tokenVolunteer);
    assert.equal(detail.status, 403);
  });

  test('3) IL onaylama, reddetme ve silme işlemlerinde yetkisizdir', async () => {
    for (const status of ['Reddedildi', 'Aktif Gönüllü', 'İşlem Bekliyor']) {
      const response = await api(`/applications/${ownApplication.id}/status`, tokenIlAnkara, {
        method: 'PUT', body: JSON.stringify({ status }),
      });
      assert.equal(response.status, 403, `IL ${status} geçişi yapamamalı`);
    }
    const remove = await api(`/applications/${ownApplication.id}`, tokenIlAnkara, { method: 'DELETE' });
    assert.equal(remove.status, 403);

    const stored = await prisma.application.findUnique({ where: { id: ownApplication.id } });
    assert.equal(stored.status, 'İşlem Bekliyor');
  });

  test('4) ADMIN mevcut onay, ret ve yeniden değerlendirme akışını korur; organizasyon kapsamı dışına çıkamaz', async () => {
    const list = await api('/applications?page=1&limit=100', tokenAdmin);
    assert.equal(list.status, 200);
    const ids = new Set(list.body.applications.map(item => item.id));
    assert.ok(ids.has(ownApplication.id));
    assert.ok(ids.has(otherApplication.id));
    assert.ok(ids.has(nullApplication.id));
    assert.equal(ids.has(org2Application.id), false);

    const nullDetail = await api(`/applications/${nullApplication.id}`, tokenAdmin);
    assert.equal(nullDetail.status, 200);
    const org2Detail = await api(`/applications/${org2Application.id}`, tokenAdmin);
    assert.equal(org2Detail.status, 404);
    const otherOrgList = await api('/applications', tokenOtherAdmin);
    assert.equal(otherOrgList.status, 200);
    assert.deepEqual(otherOrgList.body.applications.map(item => item.id), [org2Application.id]);

    const reject = await api(`/applications/${ownApplication.id}/status`, tokenAdmin, {
      method: 'PUT', body: JSON.stringify({ status: 'Reddedildi' }),
    });
    assert.equal(reject.status, 200);
    assert.equal(reject.body.status, 'Reddedildi');

    const reconsider = await api(`/applications/${ownApplication.id}/status`, tokenAdmin, {
      method: 'PUT', body: JSON.stringify({ status: 'İşlem Bekliyor' }),
    });
    assert.equal(reconsider.status, 200);
    assert.equal(reconsider.body.status, 'İşlem Bekliyor');

    const approveTarget = await prisma.application.create({
      data: { organizationId: organization.id, provinceId: ankara.id, name: 'Onaylanacak Başvuru', city: 'Ankara', gender: 'Kadın', age: 26, education: 'Lisans', status: 'İşlem Bekliyor' },
    });
    const approve = await api(`/applications/${approveTarget.id}/status`, tokenAdmin, {
      method: 'PUT', body: JSON.stringify({ status: 'Aktif Gönüllü' }),
    });
    assert.equal(approve.status, 200);
    assert.equal(approve.body.status, 'Aktif Gönüllü');
    assert.ok(approve.body.volunteerId);
    const gone = await prisma.application.findUnique({ where: { id: approveTarget.id } });
    assert.equal(gone, null);
    const createdVolunteer = await prisma.volunteer.findUnique({ where: { id: approve.body.volunteerId }, include: { profile: true } });
    assert.equal(createdVolunteer.name, 'Onaylanacak Başvuru');
    assert.equal(createdVolunteer.organizationId, organization.id);
    assert.equal(createdVolunteer.provinceId, ankara.id);
    assert.ok(createdVolunteer.profile);
    assert.equal(createdVolunteer.profile.volunteerId, createdVolunteer.id);

    const nullProvinceTarget = await prisma.application.create({
      data: { organizationId: organization.id, provinceId: null, name: 'İlsiz Onaylanacak Başvuru', city: 'Bilinmeyen', gender: 'Erkek', age: 28, education: 'Lisans', status: 'İşlem Bekliyor' },
    });
    const nullApprove = await api(`/applications/${nullProvinceTarget.id}/status`, tokenAdmin, {
      method: 'PUT', body: JSON.stringify({ status: 'Aktif Gönüllü' }),
    });
    assert.equal(nullApprove.status, 200);
    const nullProvinceVolunteer = await prisma.volunteer.findUnique({ where: { id: nullApprove.body.volunteerId } });
    assert.equal(nullProvinceVolunteer.organizationId, organization.id);
    assert.equal(nullProvinceVolunteer.provinceId, null);

    const crossOrgApprove = await api(`/applications/${org2Application.id}/status`, tokenAdmin, {
      method: 'PUT', body: JSON.stringify({ status: 'Aktif Gönüllü' }),
    });
    assert.equal(crossOrgApprove.status, 404);
    assert.equal(await prisma.volunteer.count({ where: { organizationId: organization.id, name: 'Diğer Organizasyon Ankara Başvuru' } }), 0);
    assert.ok(await prisma.application.findUnique({ where: { id: org2Application.id } }));
  });

  test('5) Yeni başvuruda yalnızca kesin eşleşen il kaydedilir, belirsiz şehirde provinceId null kalır', async () => {
    const exact = await api('/applications', tokenAdmin, {
      method: 'POST', body: JSON.stringify({ name: 'Yeni Ankara Başvuru', city: 'Ankara', gender: 'Kadın', age: 23 }),
    });
    assert.equal(exact.status, 201);
    assert.equal(exact.body.provinceId, ankara.id);
    assert.equal(exact.body.provinceName, 'Ankara');

    const caseInsensitive = await api('/applications', tokenAdmin, {
      method: 'POST', body: JSON.stringify({ name: 'Yeni İstanbul Başvuru', city: 'istanbul', gender: 'Erkek', age: 28 }),
    });
    assert.equal(caseInsensitive.status, 201);
    assert.equal(caseInsensitive.body.provinceId, istanbul.id);

    const unknown = await api('/applications', tokenAdmin, {
      method: 'POST', body: JSON.stringify({ name: 'Tahmin Edilemeyen Başvuru', city: 'Bilinmeyen Şehir', gender: 'Erkek', age: 29 }),
    });
    assert.equal(unknown.status, 201);
    assert.equal(unknown.body.provinceId, null);
    assert.equal(unknown.body.provinceName, null);

    const ilList = await api('/applications?page=1&limit=100', tokenIlAnkara);
    assert.equal(ilList.status, 200);
    assert.ok(ilList.body.applications.some(item => item.name === 'Yeni Ankara Başvuru'));
    assert.equal(ilList.body.applications.some(item => item.name === 'Tahmin Edilemeyen Başvuru'), false);
  });

  test('6) Arama, durum filtresi ve sayfalama doğru çalışır', async () => {
    const search = await api('/applications?page=1&limit=100&search=Zeynep', tokenIlAnkara);
    assert.equal(search.status, 200);
    assert.deepEqual(search.body.applications.map(item => item.id), [ownSecondApplication.id]);

    const rejected = await api(`/applications?page=1&limit=100&status=${encodeURIComponent('Reddedildi')}`, tokenIlAnkara);
    assert.equal(rejected.status, 200);
    assert.deepEqual(new Set(rejected.body.applications.map(item => item.id)), new Set([ownSecondApplication.id]));

    const page1 = await api('/applications?page=1&limit=1', tokenIlAnkara);
    assert.equal(page1.status, 200);
    assert.equal(page1.body.applications.length, 1);
    assert.equal(page1.body.pagination.total, 3);
    assert.equal(page1.body.pagination.totalPages, 3);
    const page2 = await api('/applications?page=2&limit=1', tokenIlAnkara);
    assert.equal(page2.status, 200);
    assert.equal(page2.body.applications.length, 1);
    assert.notEqual(page2.body.applications[0].id, page1.body.applications[0].id);
  });
  test('7) IL yalnızca kendi ili adına başvuru oluşturur; oturumsuz, VOLUNTEER ve başka il istekleri reddedilir', async () => {
    const beforeCount = await prisma.application.count({ where: { organizationId: organization.id } });

    const unauthenticated = await api('/applications', null, {
      method: 'POST',
      body: JSON.stringify({ name: 'Oturumsuz Başvuru', city: 'Ankara', gender: 'Kadın', age: 25 }),
    });
    assert.equal(unauthenticated.status, 401);

    const volunteer = await api('/applications', tokenVolunteer, {
      method: 'POST',
      body: JSON.stringify({ name: 'Gönüllü Başvurusu', city: 'Ankara', gender: 'Kadın', age: 25 }),
    });
    assert.equal(volunteer.status, 403);

    const own = await api('/applications', tokenIlAnkara, {
      method: 'POST',
      body: JSON.stringify({ name: 'IL Ankara Yeni Başvuru', gender: 'Kadın', age: 29, education: 'Lisans', phone: '05380000010' }),
    });
    assert.equal(own.status, 201);
    assert.equal(own.body.provinceId, ankara.id);
    assert.equal(own.body.provinceName, 'Ankara');
    assert.equal(own.body.city, 'Ankara');
    assert.equal(own.body.name, 'IL Ankara Yeni Başvuru');

    const ownWithCity = await api('/applications', tokenIlAnkara, {
      method: 'POST',
      body: JSON.stringify({ name: 'IL Ankara Şehirli Başvuru', city: 'ankara', gender: 'Erkek', age: 32 }),
    });
    assert.equal(ownWithCity.status, 201);
    assert.equal(ownWithCity.body.provinceId, ankara.id);
    assert.equal(ownWithCity.body.city, 'Ankara');

    const otherCity = await api('/applications', tokenIlAnkara, {
      method: 'POST',
      body: JSON.stringify({ name: 'IL İstanbul Denemesi', city: 'İstanbul', gender: 'Kadın', age: 25 }),
    });
    assert.equal(otherCity.status, 403);

    const otherProvince = await api('/applications', tokenIlAnkara, {
      method: 'POST',
      body: JSON.stringify({ name: 'IL İl Dışı Denemesi', provinceId: istanbul.id, gender: 'Kadın', age: 25 }),
    });
    assert.equal(otherProvince.status, 403);

    const unknownCity = await api('/applications', tokenIlAnkara, {
      method: 'POST',
      body: JSON.stringify({ name: 'IL Bilinmeyen Şehir Denemesi', city: 'Bilinmeyen Şehir', gender: 'Kadın', age: 25 }),
    });
    assert.equal(unknownCity.status, 403);

    const createdCount = await prisma.application.count({
      where: {
        organizationId: organization.id,
        name: { in: ['Oturumsuz Başvuru', 'Gönüllü Başvurusu', 'IL İstanbul Denemesi', 'IL İl Dışı Denemesi', 'IL Bilinmeyen Şehir Denemesi'] },
      },
    });
    assert.equal(createdCount, 0);
    const afterCount = await prisma.application.count({ where: { organizationId: organization.id } });
    assert.equal(afterCount, beforeCount + 2);

    const list = await api('/applications?page=1&limit=100&search=IL%20Ankara', tokenIlAnkara);
    assert.equal(list.status, 200);
    assert.ok(list.body.applications.some(item => item.id === own.body.id));
    assert.ok(list.body.applications.every(item => item.provinceId === ankara.id && item.provinceName === 'Ankara'));
  });

}
