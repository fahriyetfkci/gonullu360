const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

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
  test('Province scope integration tests', {
    skip: 'Güvenli izole TEST_DATABASE_URL tanımlı değil (localhost + adında "test" geçen ayrı veritabanı gerekli). Demo veritabanında çalıştırılmaz.',
  }, () => {});
} else {
  process.env.DATABASE_URL = TEST_DATABASE_URL;
  process.env.NODE_ENV = 'test';
  process.env.REDIS_URL = 'redis://127.0.0.1:6380/15';
  process.env.RATE_LIMIT_MAX = '100000';
  process.env.WRITE_RATE_LIMIT_MAX = '10000';

const { PrismaClient, Role } = require('@prisma/client');
const argon2 = require('argon2');
const app = require('../dist/index').default;
const { PROVINCES } = require('../dist/shared/provinces');
const {
  applyProvinceFilter,
  resolveProvinceId,
  assertProvinceAccess,
  provinceScope,
} = require('../dist/middleware/provinceScope');

const prisma = new PrismaClient();
let server;
let baseUrl;
let organization;
let province;
let otherProvince;
let ilUser;
let ilWithoutProvince;
const ilPassword = 'TestOnly-IL-Pass-2026!';

const responseMock = () => {
  const response = { statusCode: 200, body: null };
  response.status = (statusCode) => { response.statusCode = statusCode; return response; };
  response.json = (body) => { response.body = body; return response; };
  return response;
};

before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      baseUrl = `http://127.0.0.1:${server.address().port}/api`;
      resolve();
    });
  });

  province = await prisma.province.findUnique({ where: { plateCode: 6 } });
  assert.ok(province, 'Ankara ili seed edilmiş olmalıdır');
  otherProvince = await prisma.province.findUnique({ where: { plateCode: 34 } });
  assert.ok(otherProvince, 'İstanbul ili seed edilmiş olmalıdır');

  organization = await prisma.organization.create({
    data: { name: 'Province Scope Test', slug: `province-scope-${Date.now()}` },
  });
  const password = await argon2.hash(ilPassword);
  ilUser = await prisma.user.create({
    data: {
      organizationId: organization.id,
      provinceId: province.id,
      name: 'Test İl Sorumlusu',
      email: `il-${Date.now()}@test.local`,
      password,
      role: Role.IL_SORUMLUSU,
      isVerified: true,
      isActive: true,
    },
  });
  ilWithoutProvince = await prisma.user.create({
    data: {
      organizationId: organization.id,
      name: 'İlsiz Test Sorumlusu',
      email: `ilsiz-${Date.now()}@test.local`,
      password,
      role: Role.IL_SORUMLUSU,
      isVerified: true,
      isActive: true,
    },
  });
});

after(async () => {
  if (organization) {
    await prisma.volunteer.deleteMany({ where: { organizationId: organization.id } }).catch(() => undefined);
    await prisma.application.deleteMany({ where: { organizationId: organization.id } }).catch(() => undefined);
    await prisma.event.deleteMany({ where: { organizationId: organization.id } }).catch(() => undefined);
    await prisma.user.deleteMany({ where: { organizationId: organization.id } }).catch(() => undefined);
    await prisma.organization.delete({ where: { id: organization.id } }).catch(() => undefined);
  }
  if (server) await new Promise((resolve) => server.close(resolve));
  await prisma.$disconnect();
});

test('81 il ve plaka kodu kanonik listede ve veritabanında eksiksizdir', async () => {
  assert.equal(PROVINCES.length, 81);
  assert.equal(new Set(PROVINCES.map((item) => item.plateCode)).size, 81);
  assert.equal(new Set(PROVINCES.map((item) => item.name)).size, 81);
  const databaseProvinces = await prisma.province.findMany({ orderBy: { plateCode: 'asc' } });
  assert.equal(databaseProvinces.length, 81);
  assert.deepEqual(databaseProvinces.map((item) => item.plateCode), Array.from({ length: 81 }, (_, index) => index + 1));
  assert.equal(databaseProvinces.find((item) => item.plateCode === 34).name, 'İstanbul');
  assert.equal(databaseProvinces.find((item) => item.plateCode === 6).name, 'Ankara');
  assert.equal(databaseProvinces.find((item) => item.plateCode === 81).name, 'Düzce');
});

test('province filtreleri ADMIN için değişmez, IL için zorunludur', () => {
  const adminRequest = { user: { role: Role.ADMIN, provinceId: null }, provinceId: null };
  const ilRequest = { user: { role: Role.IL_SORUMLUSU, provinceId: province.id }, provinceId: province.id };
  const where = { organizationId: organization.id };

  assert.deepEqual(applyProvinceFilter(where, adminRequest), where);
  assert.deepEqual(applyProvinceFilter(where, ilRequest), { ...where, provinceId: province.id });
  assert.equal(resolveProvinceId(adminRequest, 34), 34);
  assert.equal(resolveProvinceId(adminRequest), null);
  assert.equal(resolveProvinceId(ilRequest, 34), province.id);
  assert.throws(() => resolveProvinceId({ user: { role: Role.IL_SORUMLUSU, provinceId: 34 } }), /doğrulanmadan/);
});

test('kayıt erişimi yalnızca ADMIN veya aynı il için doğrudur', () => {
  const adminRequest = { user: { role: Role.ADMIN, provinceId: null }, provinceId: null };
  const ilRequest = { user: { role: Role.IL_SORUMLUSU, provinceId: province.id }, provinceId: province.id };
  assert.equal(assertProvinceAccess({ provinceId: 34 }, adminRequest), true);
  assert.equal(assertProvinceAccess({ provinceId: province.id }, ilRequest), true);
  assert.equal(assertProvinceAccess({ provinceId: 34 }, ilRequest), false);
  assert.equal(assertProvinceAccess(null, ilRequest), false);
});

test('provinceScope IL kullanıcısının il atamasını DB üzerinden doğrular', async () => {
  const request = {
    user: {
      id: ilUser.id,
      email: ilUser.email,
      role: Role.IL_SORUMLUSU,
      organizationId: organization.id,
      provinceId: 34,
    },
  };
  const response = responseMock();
  let nextCalled = false;
  await provinceScope(request, response, () => { nextCalled = true; });
  assert.equal(nextCalled, true);
  assert.equal(response.statusCode, 200);
  assert.equal(request.provinceId, province.id);
  assert.equal(request.user.provinceId, province.id);
});

test('IL_SORUMLUSU login ve /me yanıtı provinceId döndürür', async () => {
  const login = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ organizationSlug: organization.slug, email: ilUser.email, password: ilPassword }),
  });
  const loginBody = await login.json();
  assert.equal(login.status, 200);
  assert.equal(loginBody.user.role, Role.IL_SORUMLUSU);
  assert.equal(loginBody.user.provinceId, province.id);
  assert.ok(loginBody.token);

  const me = await fetch(`${baseUrl}/auth/me`, { headers: { authorization: `Bearer ${loginBody.token}` } });
  const meBody = await me.json();
  assert.equal(me.status, 200);
  assert.equal(meBody.user.role, Role.IL_SORUMLUSU);
  assert.equal(meBody.user.provinceId, province.id);
});

test('il ataması olmayan IL kullanıcısı reddedilir', async () => {
  const request = {
    user: {
      id: ilWithoutProvince.id,
      email: ilWithoutProvince.email,
      role: Role.IL_SORUMLUSU,
      organizationId: organization.id,
      provinceId: null,
    },
  };
  const response = responseMock();
  let nextCalled = false;
  await provinceScope(request, response, () => { nextCalled = true; });
  assert.equal(nextCalled, false);
  assert.equal(response.statusCode, 403);
});

test('rolü değişmiş veya pasif IL kullanıcısı reddedilir', async () => {
  await prisma.user.update({ where: { id: ilWithoutProvince.id }, data: { role: Role.VOLUNTEER } });
  const request = {
    user: {
      id: ilWithoutProvince.id,
      email: ilWithoutProvince.email,
      role: Role.IL_SORUMLUSU,
      organizationId: organization.id,
      provinceId: province.id,
    },
  };
  const response = responseMock();
  let nextCalled = false;
  await provinceScope(request, response, () => { nextCalled = true; });
  assert.equal(nextCalled, false);
  assert.equal(response.statusCode, 401);
});

test('ADMIN token kullanıcısı DB kaydı olmasa bile mevcut davranışını korur', async () => {
  const request = {
    user: {
      id: 'admin-token-without-db-row',
      email: 'admin@test.local',
      role: Role.ADMIN,
      organizationId: 'another-organization',
      provinceId: null,
    },
  };
  const response = responseMock();
  let nextCalled = false;
  await provinceScope(request, response, () => { nextCalled = true; });
  assert.equal(nextCalled, true);
  assert.equal(response.statusCode, 200);
});

test('gönüllü, başvuru ve etkinlik province ilişkileri çalışır', async () => {
  const volunteer = await prisma.volunteer.create({
    data: {
      organizationId: organization.id,
      provinceId: province.id,
      name: 'Test Gönüllü',
      city: province.name,
      gender: 'Kadın',
      age: 25,
    },
    include: { province: true },
  });
  const application = await prisma.application.create({
    data: {
      organizationId: organization.id,
      provinceId: province.id,
      name: 'Test Başvuru',
      city: province.name,
      gender: 'Erkek',
      age: 30,
    },
    include: { province: true },
  });
  const event = await prisma.event.create({
    data: {
      organizationId: organization.id,
      provinceId: province.id,
      name: 'Test Etkinlik',
      date: new Date('2026-12-10T00:00:00.000Z'),
    },
    include: { province: true },
  });

  assert.equal(volunteer.province.name, province.name);
  assert.equal(application.province.name, province.name);
  assert.equal(event.province.name, province.name);

  await prisma.volunteer.delete({ where: { id: volunteer.id } });
  await prisma.application.delete({ where: { id: application.id } });
  await prisma.event.delete({ where: { id: event.id } });
});

async function ilToken() {
  const login = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ organizationSlug: organization.slug, email: ilUser.email, password: ilPassword }),
  });
  assert.equal(login.status, 200);
  return (await login.json()).token;
}

test('IL kullanıcısı farklı ilin gönüllü, başvuru ve etkinlik kaydına ID üzerinden erişemez', async () => {
  const ownVolunteer = await prisma.volunteer.create({
    data: { organizationId: organization.id, provinceId: province.id, name: 'Ankara Gönüllüsü', city: province.name, gender: 'Kadın', age: 24 },
  });
  const otherVolunteer = await prisma.volunteer.create({
    data: { organizationId: organization.id, provinceId: otherProvince.id, name: 'İstanbul Gönüllüsü', city: otherProvince.name, gender: 'Erkek', age: 30 },
  });
  const ownApplication = await prisma.application.create({
    data: { organizationId: organization.id, provinceId: province.id, name: 'Ankara Başvurusu', city: province.name, gender: 'Kadın', age: 22 },
  });
  const otherApplication = await prisma.application.create({
    data: { organizationId: organization.id, provinceId: otherProvince.id, name: 'İstanbul Başvurusu', city: otherProvince.name, gender: 'Erkek', age: 28 },
  });
  const otherEvent = await prisma.event.create({
    data: { organizationId: organization.id, provinceId: otherProvince.id, name: 'İstanbul Etkinliği', date: new Date('2026-12-10T00:00:00.000Z') },
  });
  const token = await ilToken();
  const headers = { authorization: `Bearer ${token}` };

  const volunteers = await fetch(`${baseUrl}/volunteers`, { headers });
  const volunteersBody = await volunteers.json();
  assert.equal(volunteers.status, 200);
  assert.deepEqual(volunteersBody.volunteers.map(item => item.id), [ownVolunteer.id]);

  const grouped = await fetch(`${baseUrl}/volunteers/grouped`, { headers });
  const groupedBody = await grouped.json();
  assert.equal(grouped.status, 200);
  assert.deepEqual(groupedBody.volunteers.map(item => item.key).sort(), [`application_${ownApplication.id}`, `volunteer_${ownVolunteer.id}`].sort());
  assert.equal(groupedBody.pagination.total, 2);

  for (const path of [`/volunteers/${otherVolunteer.id}`, `/volunteers/${otherVolunteer.id}/profile`, `/volunteers/${otherVolunteer.id}/educations`, `/applications/${otherApplication.id}`]) {
    const response = await fetch(`${baseUrl}${path}`, { headers });
    assert.equal(response.status, 404, `${path} farklı il kaydını döndürmemeli`);
  }

  const ownVolunteerResponse = await fetch(`${baseUrl}/volunteers/${ownVolunteer.id}/profile`, { headers });
  assert.equal(ownVolunteerResponse.status, 200);
  assert.equal((await ownVolunteerResponse.json()).id, ownVolunteer.id);

  const applications = await fetch(`${baseUrl}/applications`, { headers });
  const applicationsBody = await applications.json();
  assert.equal(applications.status, 200);
  assert.deepEqual(applicationsBody.applications.map(item => item.id), [ownApplication.id]);

  const allApplications = await fetch(`${baseUrl}/applications/all`, { headers });
  const allBody = await allApplications.json();
  assert.equal(allApplications.status, 200);
  assert.deepEqual(allBody.applications.map(item => item.fullName).sort(), ['Ankara Başvurusu', 'Ankara Gönüllüsü'].sort());

  const eventResponse = await fetch(`${baseUrl}/events/${otherEvent.id}`, { headers });
  assert.equal(eventResponse.status, 404, 'IL başka ilin etkinliğine ID ile erişememeli');

  const stats = await fetch(`${baseUrl}/dashboard/stats?year=2026`, { headers });
  const statsBody = await stats.json();
  assert.equal(stats.status, 200);
  assert.equal(statsBody.pagination.total, 1);
  assert.equal(statsBody.activeVolunteers.total, 1);
  assert.equal(statsBody.completedEvents.total, 0);
  assert.deepEqual(statsBody.volunteers.map(item => item.name), ['Ankara Gönüllüsü']);

  const range = await fetch(`${baseUrl}/dashboard/range?startYear=2026&endYear=2026`, { headers });
  const rangeBody = await range.json();
  assert.equal(range.status, 200);
  assert.equal(rangeBody.data[0].total, 1);
  assert.deepEqual(rangeBody.data[0].region, { [province.name]: 1 });

  await prisma.application.deleteMany({ where: { id: { in: [ownApplication.id, otherApplication.id] } } });
  await prisma.volunteer.deleteMany({ where: { id: { in: [ownVolunteer.id, otherVolunteer.id] } } });
  await prisma.event.delete({ where: { id: otherEvent.id } });
});

test('pasif IL kullanıcısı reddedilir ve il ataması JWT yerine veritabanından okunur', async () => {
  const token = await ilToken();
  const movedVolunteer = await prisma.volunteer.create({
    data: { organizationId: organization.id, provinceId: otherProvince.id, name: 'Taşınan İl Gönüllüsü', city: otherProvince.name, gender: 'Kadın', age: 33 },
  });

  const beforeMove = await fetch(`${baseUrl}/dashboard/stats?year=2026`, { headers: { authorization: `Bearer ${token}` } });
  assert.equal((await beforeMove.json()).pagination.total, 0);

  await prisma.user.update({ where: { id: ilUser.id }, data: { isActive: false } });
  const inactive = await fetch(`${baseUrl}/volunteers`, { headers: { authorization: `Bearer ${token}` } });
  assert.equal(inactive.status, 401);

  await prisma.user.update({ where: { id: ilUser.id }, data: { isActive: true, provinceId: otherProvince.id } });
  const moved = await fetch(`${baseUrl}/dashboard/stats?year=2026`, { headers: { authorization: `Bearer ${token}` } });
  assert.equal(moved.status, 200);
  assert.equal((await moved.json()).pagination.total, 1);

  await prisma.user.update({ where: { id: ilUser.id }, data: { provinceId: province.id } });
  await prisma.volunteer.delete({ where: { id: movedVolunteer.id } });
});

after(async () => {
  const { redis, disconnectRedis } = require('../dist/db/redis');
  if (!redis) return;
  if (redis.status === 'ready') await disconnectRedis().catch(() => undefined);
  else redis.disconnect();
});
}
