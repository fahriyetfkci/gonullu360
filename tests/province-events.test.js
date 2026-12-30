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
  test('Province events integration tests', {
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
let volunteerUser;
let ilToken;
let adminToken;
let volunteerToken;
let ankaraEventId;
let crossOrganization;
const password = 'TestOnly-Events-Pass-2026!';

const basePayload = {
  name: 'Ankara İl Etkinliği',
  startsAt: '2026-07-10T09:00:00+03:00',
  endsAt: '2026-07-10T12:00:00+03:00',
  timezone: 'Europe/Istanbul',
  address: 'Ankara Kızılay',
  capacity: 50,
  contactInfo: '0312 000 00 00',
  description: 'İl etkinliği açıklaması',
};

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

  [ankara, istanbul] = await Promise.all([
    prisma.province.findUnique({ where: { plateCode: 6 } }),
    prisma.province.findUnique({ where: { plateCode: 34 } }),
  ]);
  assert.ok(ankara && istanbul);

  organization = await prisma.organization.create({
    data: { name: 'Province Events Test', slug: `province-events-${Date.now()}` },
  });
  const hashed = await argon2.hash(password);
  [ilUser, adminUser, volunteerUser] = await Promise.all([
    prisma.user.create({
      data: {
        organizationId: organization.id,
        provinceId: ankara.id,
        name: 'Etkinlik İl Sorumlusu',
        email: `events-il-${Date.now()}@test.local`,
        password: hashed,
        role: Role.IL_SORUMLUSU,
        isVerified: true,
        isActive: true,
      },
    }),
    prisma.user.create({
      data: {
        organizationId: organization.id,
        name: 'Etkinlik Yöneticisi',
        email: `events-admin-${Date.now()}@test.local`,
        password: hashed,
        role: Role.ADMIN,
        isVerified: true,
        isActive: true,
      },
    }),
    prisma.user.create({
      data: {
        organizationId: organization.id,
        provinceId: ankara.id,
        name: 'Etkinlik Gönüllüsü',
        email: `events-volunteer-${Date.now()}@test.local`,
        password: hashed,
        role: Role.VOLUNTEER,
        isVerified: true,
        isActive: true,
      },
    }),
  ]);

  ilToken = await login(ilUser.email);
  adminToken = await login(adminUser.email);
  volunteerToken = await login(volunteerUser.email);
});

after(async () => {
  if (organization) {
    await prisma.application.deleteMany({ where: { organizationId: organization.id } }).catch(() => undefined);
    await prisma.volunteer.deleteMany({ where: { organizationId: organization.id } }).catch(() => undefined);
    await prisma.event.deleteMany({ where: { organizationId: organization.id } }).catch(() => undefined);
    await prisma.eventGroup.deleteMany({ where: { organizationId: organization.id } }).catch(() => undefined);
    await prisma.user.deleteMany({ where: { organizationId: organization.id } }).catch(() => undefined);
    await prisma.organization.delete({ where: { id: organization.id } }).catch(() => undefined);
  }
  if (crossOrganization) {
    await prisma.volunteer.deleteMany({ where: { organizationId: crossOrganization.id } }).catch(() => undefined);
    await prisma.organization.delete({ where: { id: crossOrganization.id } }).catch(() => undefined);
  }
  if (server) await new Promise((resolve) => server.close(resolve));
  await prisma.$disconnect();
});

test('IL etkinlik oluştururken il, organizasyon ve oluşturan bilgisi sunucudan atanır', async () => {
  const response = await fetch(`${baseUrl}/events`, {
    method: 'POST',
    headers: { authorization: `Bearer ${ilToken}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      ...basePayload,
      provinceId: istanbul.id,
      organizationId: 'fake-org',
      createdById: 'fake-user',
      slug: 'istemciden-gelen-slug',
      type: 'ONLINE',
      posterUrl: 'https://example.com/poster.png',
      groupIds: ['fake-group'],
      registrationFormId: 999,
    }),
  });
  const body = await response.json();
  assert.equal(response.status, 201);
  assert.equal(body.data.provinceId, ankara.id);
  assert.equal(body.data.organizationId, organization.id);
  assert.equal(body.data.createdById, ilUser.id);
  assert.equal(body.data.type, 'IN_PERSON');
  assert.notEqual(body.data.slug, 'istemciden-gelen-slug');
  assert.equal(body.data.registrationFormId, null);
  assert.equal(body.data.imageUrl, null);
  assert.deepEqual(body.data.groups, []);
  assert.equal(body.data.name, basePayload.name);
  ankaraEventId = body.data.id;
});

test('IL yalnızca kendi ilinin etkinliklerini listeler ve başka ilin detayına erişemez', async () => {
  const istanbulEvent = await prisma.event.create({
    data: {
      organizationId: organization.id,
      provinceId: istanbul.id,
      name: 'İstanbul Etkinliği',
      date: new Date('2026-08-01T00:00:00.000Z'),
      startsAt: new Date('2026-08-01T09:00:00+03:00'),
      endsAt: new Date('2026-08-01T12:00:00+03:00'),
      slug: 'istanbul-etkinligi',
    },
  });

  const headers = { authorization: `Bearer ${ilToken}` };
  const list = await fetch(`${baseUrl}/events?limit=100`, { headers });
  const listBody = await list.json();
  assert.equal(list.status, 200);
  assert.deepEqual(listBody.data.items.map((item) => item.id), [ankaraEventId]);
  assert.equal(JSON.stringify(listBody).includes('İstanbul Etkinliği'), false);

  const ownDetail = await fetch(`${baseUrl}/events/${ankaraEventId}`, { headers });
  assert.equal(ownDetail.status, 200);

  const otherDetail = await fetch(`${baseUrl}/events/${istanbulEvent.id}`, { headers });
  assert.equal(otherDetail.status, 404);

  const otherNotes = await fetch(`${baseUrl}/events/${istanbulEvent.id}/notes`, {
    method: 'PUT',
    headers: { ...headers, 'content-type': 'application/json' },
    body: JSON.stringify({ notes: 'Ele geçirildi' }),
  });
  assert.equal(otherNotes.status, 404);

  const latest = await fetch(`${baseUrl}/events/latest`, { headers });
  const latestBody = await latest.json();
  assert.equal(latest.status, 200);
  assert.equal(latestBody.data.id, ankaraEventId);
});

test('IL yalnızca izin verilen etkinlik alanlarını günceller, grup ve kimlik alanları korunur', async () => {
  const group = await prisma.eventGroup.create({
    data: { organizationId: organization.id, name: 'Korunan Grup', color: '#00ad87' },
  });
  await prisma.eventGroupAssignment.create({ data: { eventId: ankaraEventId, groupId: group.id } });

  const response = await fetch(`${baseUrl}/events/${ankaraEventId}`, {
    method: 'PUT',
    headers: { authorization: `Bearer ${ilToken}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      name: 'Güncel İl Etkinliği',
      startsAt: '2026-07-11T10:00:00+03:00',
      endsAt: '2026-07-11T13:00:00+03:00',
      timezone: 'Europe/Istanbul',
      address: 'Ankara Çankaya',
      capacity: 75,
      contactInfo: '0312 111 11 11',
      description: 'Güncel açıklama',
      slug: 'degistirilmemeli',
      type: 'ONLINE',
      provinceId: istanbul.id,
      organizationId: 'fake-org',
      createdById: 'fake-user',
      groupIds: [],
      registrationFormId: 1,
      status: 'CANCELLED',
    }),
  });
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.data.name, 'Güncel İl Etkinliği');
  assert.equal(body.data.address, 'Ankara Çankaya');
  assert.equal(body.data.capacity, 75);
  assert.equal(body.data.contactInfo, '0312 111 11 11');
  assert.equal(body.data.description, 'Güncel açıklama');
  assert.equal(body.data.provinceId, ankara.id);
  assert.equal(body.data.organizationId, organization.id);
  assert.equal(body.data.createdById, ilUser.id);
  assert.equal(body.data.type, 'IN_PERSON');
  assert.equal(body.data.status, 'SCHEDULED');
  assert.notEqual(body.data.slug, 'degistirilmemeli');
  assert.equal(body.data.registrationFormId, null);
  assert.deepEqual(body.data.groups.map((item) => item.id), [group.id]);

  const notes = await fetch(`${baseUrl}/events/${ankaraEventId}/notes`, {
    method: 'PUT',
    headers: { authorization: `Bearer ${ilToken}`, 'content-type': 'application/json' },
    body: JSON.stringify({ notes: 'İl notu' }),
  });
  assert.equal(notes.status, 200);
  assert.equal((await notes.json()).notes, 'İl notu');
});

test('IL için silme, grup, form seçenekleri, rapor, görev, poster ve ekler kapalıdır', async () => {
  const headers = { authorization: `Bearer ${ilToken}` };
  const jsonHeaders = { ...headers, 'content-type': 'application/json' };
  const checks = [
    ['DELETE', `/events/${ankaraEventId}`, headers],
    ['POST', '/events/groups', jsonHeaders],
    ['GET', '/events/options', headers],
    ['GET', `/events/${ankaraEventId}/report`, headers],
    ['PUT', `/events/${ankaraEventId}/report`, jsonHeaders],
    ['POST', '/events/poster', headers],
    ['PATCH', `/events/${ankaraEventId}/tasks/1`, jsonHeaders],
    ['GET', `/event-extras/${ankaraEventId}/photos`, headers],
  ];
  for (const [method, path, requestHeaders] of checks) {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: requestHeaders,
      ...(method === 'GET' || method === 'DELETE' ? {} : { body: JSON.stringify({}) }),
    });
    assert.equal(response.status, 403, `${method} ${path} IL için 403 dönmeli`);
  }

  const volunteerList = await fetch(`${baseUrl}/events`, { headers: { authorization: `Bearer ${volunteerToken}` } });
  assert.equal(volunteerList.status, 403);
});

test('IL yalnızca kendi ilindeki ön kayıtlı katılımcının yoklamasını günceller', async () => {
  const ownVolunteer = await prisma.volunteer.create({
    data: { organizationId: organization.id, provinceId: ankara.id, name: 'Ankara Katılımcı', city: 'Ankara', gender: 'Kadın', age: 24 },
  });
  const otherVolunteer = await prisma.volunteer.create({
    data: { organizationId: organization.id, provinceId: istanbul.id, name: 'İstanbul Katılımcı', city: 'İstanbul', gender: 'Erkek', age: 28 },
  });
  const passiveVolunteer = await prisma.volunteer.create({
    data: { organizationId: organization.id, provinceId: ankara.id, name: 'Ankara Pasif Katılımcı', city: 'Ankara', gender: 'Erkek', age: 36, active: false },
  });
  crossOrganization = await prisma.organization.create({
    data: { name: 'Başka Organizasyon', slug: `other-org-${Date.now()}` },
  });
  const crossOrgVolunteer = await prisma.volunteer.create({
    data: { organizationId: crossOrganization.id, provinceId: ankara.id, name: 'Başka Organizasyon Gönüllüsü', city: 'Ankara', gender: 'Kadın', age: 25 },
  });
  const ownParticipant = await prisma.eventParticipant.create({ data: { eventId: ankaraEventId, volunteerId: ownVolunteer.id } });
  const otherProvinceParticipant = await prisma.eventParticipant.create({ data: { eventId: ankaraEventId, volunteerId: otherVolunteer.id } });
  const passiveParticipant = await prisma.eventParticipant.create({ data: { eventId: ankaraEventId, volunteerId: passiveVolunteer.id } });
  const crossOrgParticipant = await prisma.eventParticipant.create({ data: { eventId: ankaraEventId, volunteerId: crossOrgVolunteer.id } });
  const istanbulEvent = await prisma.event.create({
    data: {
      organizationId: organization.id,
      provinceId: istanbul.id,
      name: 'Yoklama İstanbul Etkinliği',
      date: new Date('2026-08-02T00:00:00.000Z'),
      slug: 'yoklama-istanbul',
    },
  });
  const crossEventParticipant = await prisma.eventParticipant.create({ data: { eventId: istanbulEvent.id, volunteerId: otherVolunteer.id } });

  const headers = { authorization: `Bearer ${ilToken}`, 'content-type': 'application/json' };
  const mark = await fetch(`${baseUrl}/events/${ankaraEventId}/participants/${ownParticipant.id}/attendance`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ attended: true }),
  });
  const markBody = await mark.json();
  assert.equal(mark.status, 200);
  assert.equal(markBody.data.attended, true);
  assert.equal((await prisma.eventParticipant.findUnique({ where: { id: ownParticipant.id } })).attended, true);

  const reset = await fetch(`${baseUrl}/events/${ankaraEventId}/participants/${ownParticipant.id}/attendance`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ attended: null }),
  });
  assert.equal(reset.status, 200);
  assert.equal((await reset.json()).data.attended, null);

  const passiveMark = await fetch(`${baseUrl}/events/${ankaraEventId}/participants/${passiveParticipant.id}/attendance`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ attended: true }),
  });
  assert.equal(passiveMark.status, 200);
  assert.equal((await passiveMark.json()).data.attended, true);

  const crossOrganizationParticipant = await fetch(`${baseUrl}/events/${ankaraEventId}/participants/${crossOrgParticipant.id}/attendance`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ attended: true }),
  });
  assert.equal(crossOrganizationParticipant.status, 404);

  const crossEvent = await fetch(`${baseUrl}/events/${istanbulEvent.id}/participants/${crossEventParticipant.id}/attendance`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ attended: true }),
  });
  assert.equal(crossEvent.status, 404);

  const crossVolunteer = await fetch(`${baseUrl}/events/${ankaraEventId}/participants/${otherProvinceParticipant.id}/attendance`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ attended: true }),
  });
  assert.equal(crossVolunteer.status, 404);

  const invalidValue = await fetch(`${baseUrl}/events/${ankaraEventId}/participants/${ownParticipant.id}/attendance`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ attended: 'yes' }),
  });
  assert.equal(invalidValue.status, 400);

  const addParticipant = await fetch(`${baseUrl}/events/${ankaraEventId}/participants`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ volunteerId: ownVolunteer.id }),
  });
  assert.equal(addParticipant.status, 404);

  const deleteParticipant = await fetch(`${baseUrl}/events/${ankaraEventId}/participants/${ownParticipant.id}`, {
    method: 'DELETE',
    headers: { authorization: `Bearer ${ilToken}` },
  });
  assert.equal(deleteParticipant.status, 404);

  await prisma.application.createMany({
    data: Array.from({ length: 5 }, (_, index) => ({
      organizationId: organization.id,
      provinceId: ankara.id,
      name: `Başvuru Kaydı ${index + 1}`,
      city: 'Ankara',
      gender: 'Kadın',
      age: 25,
    })),
  });

  const detail = await fetch(`${baseUrl}/events/${ankaraEventId}`, { headers: { authorization: `Bearer ${ilToken}` } });
  const detailBody = await detail.json();
  assert.equal(detail.status, 200);
  assert.equal(detailBody.data.activeApplications, 2);
  assert.equal(detailBody.data.participantCount, 2);
  assert.equal(detailBody.data.participantCount, detailBody.data.applications.length);
  assert.notEqual(detailBody.data.participantCount, await prisma.application.count({ where: { organizationId: organization.id } }));
  assert.notEqual(detailBody.data.participantCount, await prisma.eventParticipant.count({ where: { eventId: ankaraEventId } }));
  assert.deepEqual(
    detailBody.data.applications.map((item) => item.name),
    ['Ankara Pasif Katılımcı', 'Ankara Katılımcı'],
  );
  assert.equal(detailBody.data.applications.find((item) => item.name === 'Ankara Katılımcı').attended, null);
  assert.equal(detailBody.data.applications.find((item) => item.name === 'Ankara Pasif Katılımcı').attended, true);
  assert.equal(JSON.stringify(detailBody).includes('İstanbul Katılımcı'), false);
  assert.equal(JSON.stringify(detailBody).includes('Başka Organizasyon Gönüllüsü'), false);
  assert.deepEqual(detailBody.data.tasks, []);
});

test('ADMIN etkinlik oluşturma, güncelleme, silme ve rapor akışını korur', async () => {
  const group = await prisma.eventGroup.create({
    data: { organizationId: organization.id, name: 'Yönetici Grubu', color: '#1689ef' },
  });
  const payload = {
    name: 'Yönetici Etkinliği',
    slug: 'yonetici-etkinligi',
    type: 'IN_PERSON',
    startsAt: '2026-09-01T09:00:00+03:00',
    endsAt: '2026-09-01T12:00:00+03:00',
    timezone: 'Europe/Istanbul',
    address: 'İstanbul Kadıköy',
    capacity: 40,
    contactInfo: null,
    description: 'Yönetici akışı',
    posterUrl: null,
    posterStorageKey: null,
    registrationFormId: null,
    groupIds: [group.id],
  };
  const headers = { authorization: `Bearer ${adminToken}`, 'content-type': 'application/json' };

  const create = await fetch(`${baseUrl}/events`, { method: 'POST', headers, body: JSON.stringify(payload) });
  const created = await create.json();
  assert.equal(create.status, 201);
  assert.deepEqual(created.data.groups.map((item) => item.id), [group.id]);

  const update = await fetch(`${baseUrl}/events/${created.data.id}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({ ...payload, name: 'Yönetici Etkinliği Güncel', slug: 'yonetici-etkinligi-guncel' }),
  });
  const updated = await update.json();
  assert.equal(update.status, 200);
  assert.equal(updated.data.name, 'Yönetici Etkinliği Güncel');
  assert.deepEqual(updated.data.groups.map((item) => item.id), [group.id]);

  const reportGet = await fetch(`${baseUrl}/events/${created.data.id}/report`, { headers });
  assert.equal(reportGet.status, 200);
  const reportPut = await fetch(`${baseUrl}/events/${created.data.id}/report`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({ summary: 'Özet', achievements: 'Kazanım', issues: '', managerEvaluation: '' }),
  });
  assert.equal(reportPut.status, 200);

  const list = await fetch(`${baseUrl}/events?limit=100`, { headers });
  const listBody = await list.json();
  assert.equal(list.status, 200);
  assert.equal(listBody.data.items.some((item) => item.provinceId === istanbul.id), true);

  const remove = await fetch(`${baseUrl}/events/${created.data.id}`, { method: 'DELETE', headers: { authorization: `Bearer ${adminToken}` } });
  assert.equal(remove.status, 200);
  assert.equal((await remove.json()).data.status, 'ARCHIVED');
});

after(async () => {
  const { redis, disconnectRedis } = require('../dist/db/redis');
  if (!redis) return;
  if (redis.status === 'ready') await disconnectRedis().catch(() => undefined);
  else redis.disconnect();
});
}
