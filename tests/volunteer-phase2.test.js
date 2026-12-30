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
  test('Volunteer phase 2 integration tests', {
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

const prisma = new PrismaClient();
let server;
let baseUrl;
let organization;
let ankara;
let istanbul;
let ilUser;
let adminUser;
const password = 'TestOnly-Phase2-Pass-2026!';

async function login(email) {
  const response = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ organizationSlug: organization.slug, email, password }),
  });
  assert.equal(response.status, 200, `${email} giriş yapabilmeli`);
  return (await response.json()).token;
}

before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      baseUrl = `http://127.0.0.1:${server.address().port}/api`;
      resolve();
    });
  });

  ankara = await prisma.province.findUnique({ where: { plateCode: 6 } });
  istanbul = await prisma.province.findUnique({ where: { plateCode: 34 } });
  assert.ok(ankara && istanbul);

  organization = await prisma.organization.create({
    data: { name: 'Volunteer Phase 2 Test', slug: `volunteer-phase2-${Date.now()}` },
  });
  const hashed = await argon2.hash(password);
  ilUser = await prisma.user.create({
    data: {
      organizationId: organization.id,
      provinceId: ankara.id,
      name: 'Test İl Sorumlusu',
      email: `faz2-il-${Date.now()}@test.local`,
      password: hashed,
      role: Role.IL_SORUMLUSU,
      isVerified: true,
      isActive: true,
    },
  });
  adminUser = await prisma.user.create({
    data: {
      organizationId: organization.id,
      name: 'Test Yönetici',
      email: `faz2-admin-${Date.now()}@test.local`,
      password: hashed,
      role: Role.ADMIN,
      isVerified: true,
      isActive: true,
    },
  });
});

after(async () => {
  if (organization) {
    await prisma.volunteer.deleteMany({ where: { organizationId: organization.id } }).catch(() => undefined);
    await prisma.user.deleteMany({ where: { organizationId: organization.id } }).catch(() => undefined);
    await prisma.organization.delete({ where: { id: organization.id } }).catch(() => undefined);
  }
  if (server) await new Promise((resolve) => server.close(resolve));
  await prisma.$disconnect();
});

test('IL yalnızca kendi ilinde gönüllü oluşturur, il ve şehir sunucudan atanır', async () => {
  const token = await login(ilUser.email);
  const response = await fetch(`${baseUrl}/volunteers`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      name: 'Yeni Gönüllü',
      gender: 'Kadın',
      age: 27,
      education: 'Lisans',
      phone: '0532 111 22 33',
      email: 'Yeni.Test@Example.com',
      provinceId: istanbul.id,
      city: 'İstanbul',
    }),
  });
  const body = await response.json();
  assert.equal(response.status, 201);
  assert.equal(body.provinceId, ankara.id);
  assert.equal(body.city, 'Ankara');
  assert.equal(body.education, 'Lisans');

  const profile = await prisma.volunteerProfile.findUnique({ where: { volunteerId: body.id } });
  assert.equal(profile.phone, '0532 111 22 33');
  assert.equal(profile.email, 'yeni.test@example.com');

  const volunteer = await prisma.volunteer.findUnique({ where: { id: body.id } });
  assert.equal(volunteer.provinceId, ankara.id);
});

test('aynı ilde telefon veya e-posta mükerrerliği engellenir, farklı il engellenmez', async () => {
  const token = await login(ilUser.email);
  const headers = { authorization: `Bearer ${token}` };
  const existing = await prisma.volunteer.findFirst({ where: { organizationId: organization.id, provinceId: ankara.id } });

  const byPhone = await fetch(`${baseUrl}/volunteers/duplicate-check?phone=%2B90%20532%20111%2022%2033`, { headers });
  const phoneBody = await byPhone.json();
  assert.equal(byPhone.status, 200);
  assert.deepEqual(phoneBody.duplicates.map((item) => item.id), [existing.id]);
  assert.deepEqual(phoneBody.duplicates[0].matchedFields, ['phone']);

  const byEmail = await fetch(`${baseUrl}/volunteers/duplicate-check?email=YENI.TEST%40EXAMPLE.COM`, { headers });
  assert.deepEqual((await byEmail.json()).duplicates.map((item) => item.id), [existing.id]);

  const duplicateCreate = await fetch(`${baseUrl}/volunteers`, {
    method: 'POST',
    headers: { ...headers, 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Mükerrer', gender: 'Erkek', age: 35, phone: '+90 532 111 22 33' }),
  });
  assert.equal(duplicateCreate.status, 409);
  assert.equal((await duplicateCreate.json()).duplicates[0].id, existing.id);

  const istanbulVolunteer = await prisma.volunteer.create({
    data: {
      organizationId: organization.id,
      provinceId: istanbul.id,
      name: 'İstanbul Gönüllüsü',
      city: 'İstanbul',
      gender: 'Erkek',
      age: 40,
      profile: { create: { phone: '05321112233', email: 'yeni.test@example.com' } },
    },
  });

  const crossProvinceCheck = await fetch(`${baseUrl}/volunteers/duplicate-check?phone=05321112233`, { headers });
  assert.deepEqual((await crossProvinceCheck.json()).duplicates.map((item) => item.id), [existing.id]);

  const samePhoneOtherProvince = await fetch(`${baseUrl}/volunteers`, {
    method: 'POST',
    headers: { ...headers, 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'İkinci Ankara', gender: 'Erkek', age: 33, phone: '0532 111 22 33 '.trim() }),
  });
  assert.equal(samePhoneOtherProvince.status, 409);

  await prisma.volunteer.delete({ where: { id: istanbulVolunteer.id } });
});

test('IL kendi gönüllüsünü günceller, farklı il kaydına ve yasak işlemlere erişemez', async () => {
  const token = await login(ilUser.email);
  const headers = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };
  const own = await prisma.volunteer.findFirst({ where: { organizationId: organization.id, provinceId: ankara.id } });
  const other = await prisma.volunteer.create({
    data: { organizationId: organization.id, provinceId: istanbul.id, name: 'Diğer İl', city: 'İstanbul', gender: 'Kadın', age: 26 },
  });

  const update = await fetch(`${baseUrl}/volunteers/${own.id}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      name: 'Güncel Gönüllü',
      age: 30,
      education: 'Lisans',
      phone: '0532 999 88 77',
      email: 'guncel.gonullu@example.com',
      active: false,
    }),
  });
  const updated = await update.json();
  assert.equal(update.status, 200);
  assert.equal(updated.name, 'Güncel Gönüllü');
  assert.equal(updated.age, 30);
  assert.equal(updated.education, 'Lisans');
  assert.equal(updated.active, 0);
  const updatedProfile = await prisma.volunteerProfile.findUnique({ where: { volunteerId: own.id } });
  assert.equal(updatedProfile.phone, '0532 999 88 77');
  assert.equal(updatedProfile.email, 'guncel.gonullu@example.com');

  const crossUpdate = await fetch(`${baseUrl}/volunteers/${other.id}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({ name: 'Ele Geçirildi' }),
  });
  assert.equal(crossUpdate.status, 404);

  const crossProfile = await fetch(`${baseUrl}/volunteers/${other.id}/profile`, { headers });
  assert.equal(crossProfile.status, 404);

  const ownProfileUpdate = await fetch(`${baseUrl}/volunteers/${own.id}/profile`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({ department: 'Saha', email: 'guncel@example.com' }),
  });
  assert.equal(ownProfileUpdate.status, 200);
  assert.equal((await ownProfileUpdate.json()).department, 'Saha');

  const remove = await fetch(`${baseUrl}/volunteers/${own.id}`, { method: 'DELETE', headers: { authorization: `Bearer ${token}` } });
  assert.equal(remove.status, 403);

  const bulkImport = await fetch(`${baseUrl}/volunteers/import`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ volunteers: [{ name: 'A', city: 'Ankara', gender: 'Kadın', age: 20 }] }),
  });
  assert.equal(bulkImport.status, 403);

  const dataEntry = await fetch(`${baseUrl}/data-entry/uploads`, { headers: { authorization: `Bearer ${token}` } });
  assert.equal(dataEntry.status, 403);

  const dataEntryUpload = await fetch(`${baseUrl}/data-entry/uploads`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(dataEntryUpload.status, 403);

  const undoImport = await fetch(`${baseUrl}/volunteers/import/undo`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ volunteerIds: [own.id] }),
  });
  assert.equal(undoImport.status, 403);

  const groupCreate = await fetch(`${baseUrl}/events/groups`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ name: 'İl Grubu', color: '#00a99d' }),
  });
  assert.equal(groupCreate.status, 403);

  await prisma.volunteer.delete({ where: { id: other.id } });
});

test('IL oturum ilini döndürür, güncellemede mükerrerliği ve il değişimini engeller', async () => {
  const token = await login(ilUser.email);
  const headers = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };

  const me = await fetch(`${baseUrl}/auth/me`, { headers });
  const meBody = await me.json();
  assert.equal(me.status, 200);
  assert.equal(meBody.user.provinceId, ankara.id);
  assert.equal(meBody.user.provinceName, 'Ankara');

  const own = await prisma.volunteer.findFirst({ where: { organizationId: organization.id, provinceId: ankara.id } });
  const other = await prisma.volunteer.create({
    data: {
      organizationId: organization.id,
      provinceId: ankara.id,
      name: 'Mükerrer Telefon',
      city: 'Ankara',
      gender: 'Erkek',
      age: 31,
      profile: { create: { phone: '0555 444 33 22' } },
    },
  });

  const conflict = await fetch(`${baseUrl}/volunteers/${own.id}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({ phone: '+90 555 444 33 22' }),
  });
  assert.equal(conflict.status, 409);
  assert.equal((await conflict.json()).duplicates[0].id, other.id);

  const provinceChange = await fetch(`${baseUrl}/volunteers/${own.id}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({ provinceId: istanbul.id, city: 'İstanbul', name: 'İl Değişmedi' }),
  });
  const provinceChangeBody = await provinceChange.json();
  assert.equal(provinceChange.status, 200);
  assert.equal(provinceChangeBody.provinceId, ankara.id);
  assert.equal(provinceChangeBody.city, 'Ankara');

  const scopedCheck = await fetch(`${baseUrl}/volunteers/duplicate-check?phone=05554443322&provinceId=${istanbul.id}`, { headers });
  assert.deepEqual((await scopedCheck.json()).duplicates.map((item) => item.id), [other.id]);

  const profileConflict = await fetch(`${baseUrl}/volunteers/${own.id}/profile`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({ phone: '0555 444 33 22' }),
  });
  assert.equal(profileConflict.status, 409);
  assert.equal((await profileConflict.json()).duplicates[0].id, other.id);

  const profileUpdate = await fetch(`${baseUrl}/volunteers/${own.id}/profile`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({ department: 'Saha Koordinasyon', provinceId: istanbul.id }),
  });
  assert.equal(profileUpdate.status, 200);
  assert.equal((await profileUpdate.json()).department, 'Saha Koordinasyon');
  assert.equal((await prisma.volunteer.findUnique({ where: { id: own.id } })).provinceId, ankara.id);

  await prisma.volunteer.delete({ where: { id: other.id } });
});

test('ADMIN gönüllü oluşturma, düzenleme, profil ve silme davranışını korur', async () => {
  const token = await login(adminUser.email);
  const headers = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };

  const create = await fetch(`${baseUrl}/volunteers`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      name: 'Yönetici Gönüllüsü',
      city: 'Ankara',
      gender: 'Erkek',
      age: 29,
      education: 'Lisans',
      phone: '0312 000 00 01',
      email: 'yonetici.gonullu@example.com',
    }),
  });
  const created = await create.json();
  assert.equal(create.status, 201);
  assert.equal(created.provinceId, null);
  assert.equal(created.city, 'Ankara');
  assert.equal(created.education, 'Lisans');

  const update = await fetch(`${baseUrl}/volunteers/${created.id}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      name: 'Yönetici Gönüllüsü Güncel',
      city: 'İzmir',
      gender: 'Kadın',
      age: 32,
      education: 'Yüksek Lisans',
      phone: '0312 000 00 02',
      email: 'yonetici.guncel@example.com',
      active: false,
    }),
  });
  const updated = await update.json();
  assert.equal(update.status, 200);
  assert.equal(updated.name, 'Yönetici Gönüllüsü Güncel');
  assert.equal(updated.city, 'İzmir');
  assert.equal(updated.gender, 'Kadın');
  assert.equal(updated.age, 32);
  assert.equal(updated.education, 'Yüksek Lisans');
  assert.equal(updated.active, 0);
  assert.equal(updated.provinceId, null);

  const profile = await fetch(`${baseUrl}/volunteers/${created.id}/profile`, { headers });
  const profileBody = await profile.json();
  assert.equal(profile.status, 200);
  assert.equal(profileBody.contact.phone, '0312 000 00 02');
  assert.equal(profileBody.contact.email, 'yonetici.guncel@example.com');
  assert.equal(profileBody.education, 'Yüksek Lisans');

  const profileUpdate = await fetch(`${baseUrl}/volunteers/${created.id}/profile`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({ department: 'Yönetim', phone: '0312 000 00 03' }),
  });
  const profileUpdated = await profileUpdate.json();
  assert.equal(profileUpdate.status, 200);
  assert.equal(profileUpdated.department, 'Yönetim');
  assert.equal(profileUpdated.contact.phone, '0312 000 00 03');

  const remove = await fetch(`${baseUrl}/volunteers/${created.id}`, { method: 'DELETE', headers: { authorization: `Bearer ${token}` } });
  assert.equal(remove.status, 200);
  assert.equal(await prisma.volunteer.findUnique({ where: { id: created.id } }), null);
});

after(async () => {
  const { redis, disconnectRedis } = require('../dist/db/redis');
  if (!redis) return;
  if (redis.status === 'ready') await disconnectRedis().catch(() => undefined);
  else redis.disconnect();
});
}
