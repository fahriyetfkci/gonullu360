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
  test('İl Sorumlusu etkinlik yetki entegrasyon testleri', {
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
  const { notifyManagers } = require('../dist/services/notificationService');
  const { NOTIFICATION_TYPES } = require('../dist/db/notificationRules');

  const prisma = new PrismaClient();
  let app;
  const password = 'TestOnly-IlPermissions-Pass-2026!';
  let server;
  let baseUrl;
  let organization;
  let ankara;
  let istanbul;
  let ilAnkara;
  let ilIstanbul;
  let admin;
  let ankVol1;
  let ankVol2;
  let ankVol3;
  let istVol1;
  let istTempVol;
  let eventAnkara;
  let eventIstanbul;
  let ankParticipant1;
  let ankParticipant2;
  let istParticipant;
  let istTempParticipant;
  let ankTask;
  let tokenIlAnkara;
  let tokenIlIstanbul;
  let tokenAdmin;

  async function login(email) {
    const response = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ organizationSlug: organization.slug, email, password }),
    });
    assert.equal(response.status, 200, `${email} giriş yapabilmeli`);
    return (await response.json()).token;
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
    // Test Redis bağlantısı yalnızca DB 15'e kurulur; DB 0'a bağlanılmaz.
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

    ankara = await ensureProvince(6, 'Ankara');
    istanbul = await ensureProvince(34, 'İstanbul');

    // Bağlanılan veritabanının TEST_DATABASE_URL hedefiyle birebir aynı olduğunu doğrula.
    const expectedDatabase = new URL(TEST_DATABASE_URL).pathname.replace(/^\//, '');
    const dbRows = await prisma.$queryRawUnsafe('SELECT current_database() AS db');
    assert.equal(dbRows[0].db, expectedDatabase, 'Bağlanılan veritabanı TEST_DATABASE_URL ile uyuşmuyor');
    assert.notEqual(dbRows[0].db, 'gonullu360_province_dev', 'Demo veritabanında test çalıştırılamaz');

    const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    organization = await prisma.organization.create({
      data: { name: 'IL Event Permissions Test', slug: `il-event-permissions-${stamp}` },
    });
    const hashed = await argon2.hash(password, { memoryCost: 4096, timeCost: 1, parallelism: 1 });

    ilAnkara = await prisma.user.create({
      data: { organizationId: organization.id, provinceId: ankara.id, name: 'Test İl Ankara', email: `il-ankara-${stamp}@test.local`, password: hashed, role: Role.IL_SORUMLUSU, isVerified: true, isActive: true },
    });
    ilIstanbul = await prisma.user.create({
      data: { organizationId: organization.id, provinceId: istanbul.id, name: 'Test İl İstanbul', email: `il-istanbul-${stamp}@test.local`, password: hashed, role: Role.IL_SORUMLUSU, isVerified: true, isActive: true },
    });
    admin = await prisma.user.create({
      data: { organizationId: organization.id, name: 'Test Yönetici', email: `admin-${stamp}@test.local`, password: hashed, role: Role.ADMIN, isVerified: true, isActive: true },
    });

    ankVol1 = await prisma.volunteer.create({ data: { organizationId: organization.id, provinceId: ankara.id, name: 'Ankara Gönüllü 1', city: 'Ankara', gender: 'Kadın', age: 20, education: 'Lisans', active: true } });
    ankVol2 = await prisma.volunteer.create({ data: { organizationId: organization.id, provinceId: ankara.id, name: 'Ankara Gönüllü 2', city: 'Ankara', gender: 'Erkek', age: 22, education: 'Lisans', active: true } });
    ankVol3 = await prisma.volunteer.create({ data: { organizationId: organization.id, provinceId: ankara.id, name: 'Ankara Gönüllü 3', city: 'Ankara', gender: 'Kadın', age: 21, education: 'Lisans', active: true } });
    istVol1 = await prisma.volunteer.create({ data: { organizationId: organization.id, provinceId: istanbul.id, name: 'İstanbul Gönüllü 1', city: 'İstanbul', gender: 'Erkek', age: 23, education: 'Lisans', active: true } });
    istTempVol = await prisma.volunteer.create({ data: { organizationId: organization.id, provinceId: istanbul.id, name: 'İstanbul Geçici Gönüllü', city: 'İstanbul', gender: 'Kadın', age: 19, education: 'Lisans', active: true } });

    eventAnkara = await prisma.event.create({
      data: {
        organizationId: organization.id, provinceId: ankara.id, name: 'Ankara Test Etkinliği', slug: `ankara-test-${stamp}`,
        date: new Date(), time: '09:00', endTime: '12:00', type: 'IN_PERSON', address: 'Ankara Çankaya',
        capacity: 40, status: 'SCHEDULED', completed: false, createdById: ilAnkara.id,
      },
    });
    eventIstanbul = await prisma.event.create({
      data: {
        organizationId: organization.id, provinceId: istanbul.id, name: 'İstanbul Test Etkinliği', slug: `istanbul-test-${stamp}`,
        date: new Date(), time: '09:00', endTime: '12:00', type: 'IN_PERSON', address: 'İstanbul Kadıköy',
        capacity: 40, status: 'SCHEDULED', completed: false, createdById: ilIstanbul.id,
      },
    });

    ankParticipant1 = await prisma.eventParticipant.create({ data: { eventId: eventAnkara.id, volunteerId: ankVol1.id } });
    ankParticipant2 = await prisma.eventParticipant.create({ data: { eventId: eventAnkara.id, volunteerId: ankVol2.id } });
    istParticipant = await prisma.eventParticipant.create({ data: { eventId: eventIstanbul.id, volunteerId: istVol1.id } });
    istTempParticipant = await prisma.eventParticipant.create({ data: { eventId: eventIstanbul.id, volunteerId: istTempVol.id } });

    ankTask = await prisma.eventTask.create({ data: { eventId: eventAnkara.id, title: 'Ankara başlangıç görevi', position: 0 } });

    tokenIlAnkara = await login(ilAnkara.email);
    tokenIlIstanbul = await login(ilIstanbul.email);
    tokenAdmin = await login(admin.email);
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

    // Audit kayıtları res.on('finish') içinde asenkron yazılır; temizlikten önce tamamlanmasını bekle.
    await runCleanupStep('asenkron audit yazımlarını bekleme', () => new Promise((resolve) => setTimeout(resolve, 300)));

    if (organization) {
      const testUserIds = [ilAnkara, ilIstanbul, admin].filter(Boolean).map(user => user.id);
      const auditWhere = {
        OR: [
          { organizationId: organization.id },
          ...(testUserIds.length ? [{ userId: { in: testUserIds } }] : []),
        ],
      };

      // AuditLog FK'leri SetNull olduğu için açıkça silinmelidir.
      await runCleanupStep('auditLog temizliği', () => prisma.auditLog.deleteMany({ where: auditWhere }));

      // Event silme cascade ile event_participants, event_tasks, event_reports,
      // event_extras ve event_group_assignments satırlarını da kaldırır.
      await runCleanupStep('event temizliği', () => prisma.event.deleteMany({ where: { organizationId: organization.id } }));

      // Volunteer silme cascade ile event_participants ve gönüllü alt tablolarını da kaldırır.
      await runCleanupStep('volunteer temizliği', () => prisma.volunteer.deleteMany({ where: { organizationId: organization.id } }));

      // User silme cascade ile notification, refresh_session ve token kayıtlarını da kaldırır.
      // Ayrı bir notification deleteMany çağrısı aynı kayıtları ikinci kez silmeye çalışırdı.
      await runCleanupStep('user temizliği', () => prisma.user.deleteMany({ where: { organizationId: organization.id } }));

      await runCleanupStep('organization temizliği', () => prisma.organization.delete({ where: { id: organization.id } }));

      await runCleanupStep('kalan kayıt doğrulaması', async () => {
        const leftover = {
          organization: await prisma.organization.count({ where: { id: organization.id } }),
          users: await prisma.user.count({ where: { organizationId: organization.id } }),
          volunteers: await prisma.volunteer.count({ where: { organizationId: organization.id } }),
          events: await prisma.event.count({ where: { organizationId: organization.id } }),
          notifications: await prisma.notification.count({ where: { organizationId: organization.id } }),
          auditLogs: await prisma.auditLog.count({ where: auditWhere }),
        };
        assert.deepEqual(
          leftover,
          { organization: 0, users: 0, volunteers: 0, events: 0, notifications: 0, auditLogs: 0 },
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
      const summary = cleanupErrors
        .map(({ name, error }) => `${name}: ${error instanceof Error ? error.message : String(error)}`)
        .join('; ');
      throw new AggregateError(
        cleanupErrors.map(({ error }) => error),
        `Test temizliği başarısız (${cleanupErrors.length} hata): ${summary}`,
      );
    }
  });

  test('1) IL kendi ilindeki etkinliğe kendi ilinin gönüllüsünü ekleyebilir', async () => {
    const response = await api(`/events/${eventAnkara.id}/participants`, tokenIlAnkara, {
      method: 'POST', body: JSON.stringify({ volunteerId: ankVol3.id }),
    });
    assert.equal(response.status, 201);
    assert.equal(response.body.data.volunteerId, ankVol3.id);
    assert.equal(response.body.data.name, ankVol3.name);
    const participant = await prisma.eventParticipant.findUnique({
      where: { volunteerId_eventId: { volunteerId: ankVol3.id, eventId: eventAnkara.id } },
    });
    assert.ok(participant);
  });

  test('2) IL başka ilin gönüllüsünü ekleyemez ve başka ilin etkinliğine müdahale edemez', async () => {
    const crossVolunteer = await api(`/events/${eventAnkara.id}/participants`, tokenIlAnkara, {
      method: 'POST', body: JSON.stringify({ volunteerId: istVol1.id }),
    });
    assert.equal(crossVolunteer.status, 404);

    const ownVolunteerToOtherEvent = await api(`/events/${eventIstanbul.id}/participants`, tokenIlAnkara, {
      method: 'POST', body: JSON.stringify({ volunteerId: ankVol3.id }),
    });
    assert.equal(ownVolunteerToOtherEvent.status, 404);

    const otherIlToForeignVolunteer = await api(`/events/${eventAnkara.id}/participants`, tokenIlIstanbul, {
      method: 'POST', body: JSON.stringify({ volunteerId: ankVol1.id }),
    });
    assert.equal(otherIlToForeignVolunteer.status, 404);

    const blocked = await prisma.eventParticipant.findFirst({ where: { eventId: eventAnkara.id, volunteerId: istVol1.id } });
    assert.equal(blocked, null);
  });

  test('3) Katılımcı çıkarma il izolasyonunu korur', async () => {
    const crossRemove = await api(`/events/${eventAnkara.id}/participants/${ankParticipant1.id}`, tokenIlIstanbul, { method: 'DELETE' });
    assert.equal(crossRemove.status, 404);

    const ownParticipantOnOtherEvent = await api(`/events/${eventIstanbul.id}/participants/${istTempParticipant.id}`, tokenIlAnkara, { method: 'DELETE' });
    assert.equal(ownParticipantOnOtherEvent.status, 404);

    const stillThere = await prisma.eventParticipant.findUnique({ where: { id: ankParticipant1.id } });
    assert.ok(stillThere);

    const ownRemove = await api(`/events/${eventIstanbul.id}/participants/${istTempParticipant.id}`, tokenIlIstanbul, { method: 'DELETE' });
    assert.equal(ownRemove.status, 200);
    const removed = await prisma.eventParticipant.findUnique({ where: { id: istTempParticipant.id } });
    assert.equal(removed, null);
  });

  test('4) Kişi bazlı ve toplu yoklama doğru ve il kapsamlı çalışır', async () => {
    const single = await api(`/events/${eventAnkara.id}/participants/${ankParticipant1.id}/attendance`, tokenIlAnkara, {
      method: 'PATCH', body: JSON.stringify({ attended: true }),
    });
    assert.equal(single.status, 200);
    assert.equal(single.body.data.attended, true);

    const crossSingle = await api(`/events/${eventAnkara.id}/participants/${ankParticipant1.id}/attendance`, tokenIlIstanbul, {
      method: 'PATCH', body: JSON.stringify({ attended: false }),
    });
    assert.equal(crossSingle.status, 404);

    const bulk = await api(`/events/${eventAnkara.id}/participants/attendance`, tokenIlAnkara, {
      method: 'PATCH', body: JSON.stringify({ participantIds: [ankParticipant1.id, ankParticipant2.id, istParticipant.id], attended: false }),
    });
    assert.equal(bulk.status, 200);
    assert.equal(bulk.body.data.updated, 2);

    const rows = await prisma.eventParticipant.findMany({
      where: { id: { in: [ankParticipant1.id, ankParticipant2.id, istParticipant.id] } },
      select: { id: true, attended: true },
    });
    assert.equal(rows.find(row => row.id === ankParticipant1.id).attended, false);
    assert.equal(rows.find(row => row.id === ankParticipant2.id).attended, false);
    assert.equal(rows.find(row => row.id === istParticipant.id).attended, null);

    const crossBulk = await api(`/events/${eventAnkara.id}/participants/attendance`, tokenIlIstanbul, {
      method: 'PATCH', body: JSON.stringify({ participantIds: [ankParticipant1.id], attended: true }),
    });
    assert.equal(crossBulk.status, 404);
  });

  test('5) IL görevleri görüntüler ancak ekleyemez, düzenleyemez, tamamlayamaz ve silemez', async () => {
    const detail = await api(`/events/${eventAnkara.id}`, tokenIlAnkara);
    assert.equal(detail.status, 200);
    assert.ok(detail.body.data.tasks.some(task => task.id === ankTask.id && task.title === ankTask.title));

    const foreignDetail = await api(`/events/${eventAnkara.id}`, tokenIlIstanbul);
    assert.equal(foreignDetail.status, 404);

    const create = await api(`/events/${eventAnkara.id}/tasks`, tokenIlAnkara, {
      method: 'POST', body: JSON.stringify({ title: 'IL tarafından eklenmemeli' }),
    });
    assert.equal(create.status, 403);

    const update = await api(`/events/${eventAnkara.id}/tasks/${ankTask.id}`, tokenIlAnkara, {
      method: 'PUT', body: JSON.stringify({ title: 'IL tarafından değiştirilmemeli' }),
    });
    assert.equal(update.status, 403);

    const toggle = await api(`/events/${eventAnkara.id}/tasks/${ankTask.id}`, tokenIlAnkara, {
      method: 'PATCH', body: JSON.stringify({ completed: true }),
    });
    assert.equal(toggle.status, 403);

    const remove = await api(`/events/${eventAnkara.id}/tasks/${ankTask.id}`, tokenIlAnkara, { method: 'DELETE' });
    assert.equal(remove.status, 403);

    const stored = await prisma.eventTask.findUnique({ where: { id: ankTask.id } });
    assert.equal(stored.title, ankTask.title);
    assert.equal(stored.completed, false);
  });

  test('6) ADMIN görev ekleme, düzenleme, tamamlama ve silme yetkilerini korur', async () => {
    const create = await api(`/events/${eventAnkara.id}/tasks`, tokenAdmin, {
      method: 'POST', body: JSON.stringify({ title: 'Admin yeni görev' }),
    });
    assert.equal(create.status, 201);
    const createdId = create.body.data.id;

    const update = await api(`/events/${eventAnkara.id}/tasks/${createdId}`, tokenAdmin, {
      method: 'PUT', body: JSON.stringify({ title: 'Admin güncel görev' }),
    });
    assert.equal(update.status, 200);
    assert.equal(update.body.data.title, 'Admin güncel görev');

    const toggle = await api(`/events/${eventAnkara.id}/tasks/${createdId}`, tokenAdmin, {
      method: 'PATCH', body: JSON.stringify({ completed: true }),
    });
    assert.equal(toggle.status, 200);
    assert.equal(toggle.body.data.completed, true);

    const remove = await api(`/events/${eventAnkara.id}/tasks/${createdId}`, tokenAdmin, { method: 'DELETE' });
    assert.equal(remove.status, 200);
    const gone = await prisma.eventTask.findUnique({ where: { id: createdId } });
    assert.equal(gone, null);
  });

  test('7) Bildirimler yalnızca ilgili IL ve kendi ilindeki etkinlik için gelir; form bildirimleri ADMIN kapsamındadır', async () => {
    const ilAnkaraList = await api('/notifications?page=1&limit=50', tokenIlAnkara);
    assert.equal(ilAnkaraList.status, 200);
    const ankaraMessages = ilAnkaraList.body.notifications.map(item => item.message);
    assert.ok(ankaraMessages.some(message => message.includes(eventAnkara.name)));
    assert.equal(ankaraMessages.some(message => message.includes(eventIstanbul.name)), false);

    const ilIstanbulList = await api('/notifications?page=1&limit=50', tokenIlIstanbul);
    assert.equal(ilIstanbulList.status, 200);
    const istanbulMessages = ilIstanbulList.body.notifications.map(item => item.message);
    assert.ok(istanbulMessages.some(message => message.includes(eventIstanbul.name)));
    assert.equal(istanbulMessages.some(message => message.includes(eventAnkara.name)), false);

    // Aynı IL kullanıcısına ait olsa bile başka ilin etkinliğine bağlı bildirim listelenmez/okunamaz/silinemez.
    const wrongProvinceNotification = await prisma.notification.create({
      data: {
        organizationId: organization.id,
        userId: ilAnkara.id,
        message: 'Yanlış il bildirimi',
        type: NOTIFICATION_TYPES.EVENT_COMPLETED,
        eventId: eventIstanbul.id,
      },
    });
    const afterWrong = await api('/notifications?page=1&limit=50', tokenIlAnkara);
    assert.equal(afterWrong.body.notifications.some(item => item.id === wrongProvinceNotification.id), false);

    const readWrong = await api(`/notifications/${wrongProvinceNotification.id}/read`, tokenIlAnkara, { method: 'PUT' });
    assert.equal(readWrong.status, 404);
    const deleteWrong = await api(`/notifications/${wrongProvinceNotification.id}`, tokenIlAnkara, { method: 'DELETE' });
    assert.equal(deleteWrong.status, 404);

    // Form bildirimleri ADMIN'e özel kalır.
    await notifyManagers(organization.id, {
      type: NOTIFICATION_TYPES.FORM_SUBMISSION,
      message: 'Test form bildirimi',
      formId: 987654,
      preferredUserId: admin.id,
    });
    const formNotifications = await prisma.notification.findMany({
      where: { organizationId: organization.id, type: NOTIFICATION_TYPES.FORM_SUBMISSION },
      select: { userId: true },
    });
    assert.ok(formNotifications.length > 0);
    assert.ok(formNotifications.every(item => item.userId === admin.id));
  });

  test('8) Başka kullanıcıya ait bildirimler okunamaz ve silinemez', async () => {
    const otherNotification = await prisma.notification.create({
      data: {
        organizationId: organization.id,
        userId: ilIstanbul.id,
        message: 'İstanbul kullanıcısına özel bildirim',
        type: 'GENERAL',
      },
    });

    const readForeign = await api(`/notifications/${otherNotification.id}/read`, tokenIlAnkara, { method: 'PUT' });
    assert.equal(readForeign.status, 404);
    const deleteForeign = await api(`/notifications/${otherNotification.id}`, tokenIlAnkara, { method: 'DELETE' });
    assert.equal(deleteForeign.status, 404);

    const stillExists = await prisma.notification.findUnique({ where: { id: otherNotification.id } });
    assert.ok(stillExists);

    const readOwn = await api(`/notifications/${otherNotification.id}/read`, tokenIlIstanbul, { method: 'PUT' });
    assert.equal(readOwn.status, 200);
    const deleteOwn = await api(`/notifications/${otherNotification.id}`, tokenIlIstanbul, { method: 'DELETE' });
    assert.equal(deleteOwn.status, 200);
  });
}
