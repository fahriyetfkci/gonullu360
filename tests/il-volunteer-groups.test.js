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
  test('IL gönüllü grupları ve hesap güvenliği entegrasyon testleri', {
    skip: 'Güvenli izole TEST_DATABASE_URL tanımlı değil (localhost + adında "test" geçen ayrı veritabanı gerekli). Demo veritabanında çalıştırılmaz.',
  }, () => {});
} else {
  process.env.DATABASE_URL = TEST_DATABASE_URL;
  process.env.NODE_ENV = 'test';
  process.env.REDIS_URL = 'redis://127.0.0.1:6380/15';

  const { PrismaClient, Role } = require('@prisma/client');
  const argon2 = require('argon2');
  const jwt = require('jsonwebtoken');
  const { config } = require('../dist/config');
  const { disconnectRedis } = require('../dist/db/redis');
  const app = require('../dist/index').default;

  const prisma = new PrismaClient();
  const password = 'TestOnly-IlGroups-Pass-2026!';
  let server;
  let baseUrl;
  let organization;
  let ankara;
  let istanbul;
  let ilAnkara;
  let ilIstanbul;
  let admin;
  let ankVolunteer;
  let istVolunteer;
  let groupAnkaraId;
  let groupIstanbulId;

  const tokenFor = user => jwt.sign(
    { id: user.id, email: user.email, role: user.role, organizationId: user.organizationId, provinceId: user.provinceId ?? null },
    config.jwtSecret,
    { expiresIn: '10m' },
  );
  const headersFor = user => ({ authorization: `Bearer ${tokenFor(user)}`, 'content-type': 'application/json' });
  const request = (path, user, options = {}) => fetch(`${baseUrl}${path}`, {
    ...options,
    headers: { ...(user ? headersFor(user) : { 'content-type': 'application/json' }), ...(options.headers || {}) },
  });

  before(async () => {
    const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    organization = await prisma.organization.create({ data: { name: `Test IL Groups ${stamp}`, slug: `test-il-groups-${stamp}` } });
    ankara = await prisma.province.create({ data: { name: `Test Ankara ${stamp}`, plateCode: Math.floor(100000 + Math.random() * 899999) } });
    istanbul = await prisma.province.create({ data: { name: `Test İstanbul ${stamp}`, plateCode: Math.floor(100000 + Math.random() * 899999) } });
    const hashed = await argon2.hash(password);
    ilAnkara = await prisma.user.create({
      data: { organizationId: organization.id, provinceId: ankara.id, name: 'Test IL Ankara', email: `il-ankara-groups-${stamp}@test.local`, password: hashed, role: Role.IL_SORUMLUSU, isVerified: true, isActive: true },
    });
    ilIstanbul = await prisma.user.create({
      data: { organizationId: organization.id, provinceId: istanbul.id, name: 'Test IL İstanbul', email: `il-istanbul-groups-${stamp}@test.local`, password: hashed, role: Role.IL_SORUMLUSU, isVerified: true, isActive: true },
    });
    admin = await prisma.user.create({
      data: { organizationId: organization.id, name: 'Test Admin Groups', email: `admin-groups-${stamp}@test.local`, password: hashed, role: Role.ADMIN, isVerified: true, isActive: true },
    });
    ankVolunteer = await prisma.volunteer.create({ data: { organizationId: organization.id, provinceId: ankara.id, name: 'Ankara Gönüllü', city: ankara.name, gender: 'Kadın', age: 24, education: 'Lisans' } });
    istVolunteer = await prisma.volunteer.create({ data: { organizationId: organization.id, provinceId: istanbul.id, name: 'İstanbul Gönüllü', city: istanbul.name, gender: 'Erkek', age: 28, education: 'Lisans' } });

    await new Promise(resolve => {
      server = app.listen(0, '127.0.0.1', () => {
        baseUrl = `http://127.0.0.1:${server.address().port}/api`;
        resolve();
      });
    });
  });

  after(async () => {
    if (organization) {
      await prisma.auditLog.deleteMany({ where: { organizationId: organization.id } });
      await prisma.volunteerGroup.deleteMany({ where: { organizationId: organization.id } });
      await prisma.volunteer.deleteMany({ where: { organizationId: organization.id } });
      await prisma.user.deleteMany({ where: { organizationId: organization.id } });
      await prisma.organization.delete({ where: { id: organization.id } });
    }
    if (ankara) await prisma.province.delete({ where: { id: ankara.id } }).catch(() => {});
    if (istanbul) await prisma.province.delete({ where: { id: istanbul.id } }).catch(() => {});
    await prisma.$disconnect();
    await disconnectRedis().catch(() => {});
    if (server) await new Promise(resolve => server.close(resolve));
  });

  test('IL_SORUMLUSU grupları yalnızca kendi ilinde görür ve tüm yazma uçlarında 403 alır', async () => {
    // Gruplar ADMIN tarafından oluşturulur (il bilgisi ADMIN tarafından belirlenir).
    const createAnkara = await request('/volunteer-groups', admin, {
      method: 'POST',
      body: JSON.stringify({ name: 'Ankara Eğitim Grubu', color: '#1689ef', provinceId: ankara.id }),
    });
    assert.equal(createAnkara.status, 201);
    const createdAnkara = await createAnkara.json();
    assert.equal(createdAnkara.provinceId, ankara.id);
    groupAnkaraId = createdAnkara.id;

    const createIstanbul = await request('/volunteer-groups', admin, {
      method: 'POST',
      body: JSON.stringify({ name: 'İstanbul Grubu', color: '#00a99d', provinceId: istanbul.id }),
    });
    assert.equal(createIstanbul.status, 201);
    const createdIstanbul = await createIstanbul.json();
    assert.equal(createdIstanbul.provinceId, istanbul.id);
    groupIstanbulId = createdIstanbul.id;

    // IL yalnızca kendi ilinin grubunu listeler.
    const listAnkaraResponse = await request('/volunteer-groups', ilAnkara);
    assert.equal(listAnkaraResponse.status, 200);
    const listAnkara = await listAnkaraResponse.json();
    assert.equal(listAnkara.groups.length, 1);
    assert.equal(listAnkara.groups[0].id, groupAnkaraId);
    assert.equal(listAnkara.groups.some(group => group.id === groupIstanbulId), false);

    const listIstanbulResponse = await request('/volunteer-groups', ilIstanbul);
    assert.equal(listIstanbulResponse.status, 200);
    const listIstanbul = await listIstanbulResponse.json();
    assert.equal(listIstanbul.groups.length, 1);
    assert.equal(listIstanbul.groups[0].id, groupIstanbulId);

    // IL kendi grubunun üyelerini görebilir; başka ilin grubu ID üzerinden 404.
    const ownMembers = await request(`/volunteer-groups/${groupAnkaraId}/members`, ilAnkara);
    assert.equal(ownMembers.status, 200);
    const crossGroupMembers = await request(`/volunteer-groups/${groupIstanbulId}/members`, ilAnkara);
    assert.equal(crossGroupMembers.status, 404);

    // IL için tüm yazma uçları 403 döner (gövde doğrulamasından önce yetki kontrolü).
    const createAsIl = await request('/volunteer-groups', ilAnkara, {
      method: 'POST',
      body: JSON.stringify({ name: 'IL Grup Denemesi', color: '#1689ef' }),
    });
    assert.equal(createAsIl.status, 403);

    const deleteAsIl = await request(`/volunteer-groups/${groupAnkaraId}`, ilAnkara, { method: 'DELETE' });
    assert.equal(deleteAsIl.status, 403);

    const addMemberAsIl = await request(`/volunteer-groups/${groupAnkaraId}/members`, ilAnkara, {
      method: 'POST',
      body: JSON.stringify({ volunteerIds: [ankVolunteer.id] }),
    });
    assert.equal(addMemberAsIl.status, 403);

    const removeMemberAsIl = await request(`/volunteer-groups/${groupAnkaraId}/members/${ankVolunteer.id}`, ilAnkara, { method: 'DELETE' });
    assert.equal(removeMemberAsIl.status, 403);

    // IL yazma denemeleri sonrasında gruplar ve üyelikler değişmemiş olmalı.
    const stillEmpty = await (await request(`/volunteer-groups/${groupAnkaraId}/members`, ilAnkara)).json();
    assert.equal(stillEmpty.members.length, 0);
    const stillExists = await prisma.volunteerGroup.findUnique({ where: { id: groupAnkaraId } });
    assert.ok(stillExists);
  });

  test('ADMIN grup CRUD, üye ekleme/çıkarma, mükerrer isim ve audit kayıtlarını korur', async () => {
    const duplicate = await request('/volunteer-groups', admin, {
      method: 'POST',
      body: JSON.stringify({ name: 'Ankara Eğitim Grubu', provinceId: ankara.id }),
    });
    assert.equal(duplicate.status, 409);

    const addResponse = await request(`/volunteer-groups/${groupAnkaraId}/members`, admin, {
      method: 'POST',
      body: JSON.stringify({ volunteerIds: [ankVolunteer.id] }),
    });
    assert.equal(addResponse.status, 201);
    assert.deepEqual(await addResponse.json(), { added: 1 });

    // IL üyeyi görüntülemeye devam eder.
    const membersResponse = await request(`/volunteer-groups/${groupAnkaraId}/members`, ilAnkara);
    assert.equal(membersResponse.status, 200);
    const members = await membersResponse.json();
    assert.equal(members.members.length, 1);
    assert.equal(members.members[0].id, ankVolunteer.id);

    const foreignVolunteerAdd = await request(`/volunteer-groups/${groupIstanbulId}/members`, admin, {
      method: 'POST',
      body: JSON.stringify({ volunteerIds: [ankVolunteer.id] }),
    });
    // ADMIN il kapsamıyla sınırlı değildir; gönüllü organizasyona ait olduğu için eklenebilir.
    assert.equal(foreignVolunteerAdd.status, 201);

    const removeResponse = await request(`/volunteer-groups/${groupAnkaraId}/members/${ankVolunteer.id}`, admin, { method: 'DELETE' });
    assert.equal(removeResponse.status, 200);
    const emptyMembers = await (await request(`/volunteer-groups/${groupAnkaraId}/members`, ilAnkara)).json();
    assert.equal(emptyMembers.members.length, 0);

    const deleteResponse = await request(`/volunteer-groups/${groupAnkaraId}`, admin, { method: 'DELETE' });
    assert.equal(deleteResponse.status, 200);
    const list = await (await request('/volunteer-groups', ilAnkara)).json();
    assert.equal(list.groups.length, 0);

    const audits = await prisma.auditLog.findMany({
      where: { organizationId: organization.id, action: { in: ['GROUP_CREATE', 'GROUP_MEMBERS_ADD', 'GROUP_MEMBER_REMOVE', 'GROUP_DELETE'] } },
      select: { action: true },
    });
    const actions = audits.map(item => item.action);
    for (const action of ['GROUP_CREATE', 'GROUP_MEMBERS_ADD', 'GROUP_MEMBER_REMOVE', 'GROUP_DELETE']) {
      assert.ok(actions.includes(action), `${action} audit kaydı korunmalı`);
    }
  });

  test('YÖNETİCİ rolü grup uçlarında yetkisizdir; yazma işlemleri reddedilir', async () => {
    const managerLegacy = { id: admin.id, email: admin.email, role: 'YÖNETİCİ', organizationId: organization.id, provinceId: ankara.id };

    const listResponse = await request('/volunteer-groups', managerLegacy);
    assert.equal(listResponse.status, 403);

    const createResponse = await request('/volunteer-groups', managerLegacy, {
      method: 'POST',
      body: JSON.stringify({ name: 'Yönetici Grup Denemesi', provinceId: ankara.id }),
    });
    assert.equal(createResponse.status, 403);

    const addMemberResponse = await request(`/volunteer-groups/${groupIstanbulId}/members`, managerLegacy, {
      method: 'POST',
      body: JSON.stringify({ volunteerIds: [istVolunteer.id] }),
    });
    assert.equal(addMemberResponse.status, 403);

    const removeMemberResponse = await request(`/volunteer-groups/${groupIstanbulId}/members/${istVolunteer.id}`, managerLegacy, { method: 'DELETE' });
    assert.equal(removeMemberResponse.status, 403);

    const deleteResponse = await request(`/volunteer-groups/${groupIstanbulId}`, managerLegacy, { method: 'DELETE' });
    assert.equal(deleteResponse.status, 403);

    // Hiçbir yazma işlemi gerçekleşmemiş olmalı.
    const groupStillExists = await prisma.volunteerGroup.findUnique({ where: { id: groupIstanbulId } });
    assert.ok(groupStillExists);
    const createdAttempt = await prisma.volunteerGroup.findFirst({ where: { organizationId: organization.id, name: 'Yönetici Grup Denemesi' } });
    assert.equal(createdAttempt, null);
  });

  test('group endpoint yetkisiz kullanıcıları reddeder; hesap güvenliği ucu kendi hareketlerini döndürür', async () => {
    const unauthorized = await request('/volunteer-groups', null);
    assert.equal(unauthorized.status, 401);

    await prisma.auditLog.create({
      data: { organizationId: organization.id, userId: ilAnkara.id, action: 'TEST_ANKARA_EVENT', ipAddress: '127.0.0.1', metadata: { name: 'Ankara kaydı' } },
    });
    await prisma.auditLog.create({
      data: { organizationId: organization.id, userId: ilIstanbul.id, action: 'TEST_ISTANBUL_EVENT', ipAddress: '127.0.0.1', metadata: { name: 'İstanbul kaydı' } },
    });

    const ankarActivity = await request('/account/activity', ilAnkara);
    assert.equal(ankarActivity.status, 200);
    const ankaraBody = await ankarActivity.json();
    assert.ok(Array.isArray(ankaraBody.logs));
    assert.ok(ankaraBody.logs.some(log => log.action === 'TEST_ANKARA_EVENT'));
    assert.equal(ankaraBody.logs.some(log => log.action === 'TEST_ISTANBUL_EVENT'), false);
    assert.ok(Array.isArray(ankaraBody.sessions));

    const adminUsers = await request('/account/users', ilAnkara);
    assert.equal(adminUsers.status, 403);

    const unauthorizedActivity = await request('/account/activity', null);
    assert.equal(unauthorizedActivity.status, 401);
  });
}
