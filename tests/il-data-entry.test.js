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
  test('İl Sorumlusu veri girişi yetki entegrasyon testleri', {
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
  const password = 'TestOnly-IlDataEntry-Pass-2026!';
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
  let taskAnkaraTodo;
  let taskAnkaraPending;
  let taskIstanbulTodo;
  let taskGlobalTodo;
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
    const headers = { ...(options.body && !(options.body instanceof FormData) ? { 'content-type': 'application/json' } : {}), ...(options.headers || {}) };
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
      data: { name: 'IL Data Entry Test', slug: `il-data-entry-${stamp}` },
    });
    const hashed = await argon2.hash(password, { memoryCost: 4096, timeCost: 1, parallelism: 1 });

    adminUser = await prisma.user.create({
      data: { organizationId: organization.id, name: 'Test Veri Admin', email: `admin-data-entry-${stamp}@test.local`, password: hashed, role: Role.ADMIN, isVerified: true, isActive: true },
    });
    ilAnkara = await prisma.user.create({
      data: { organizationId: organization.id, provinceId: ankara.id, name: 'Test Veri IL Ankara', email: `il-ankara-data-entry-${stamp}@test.local`, password: hashed, role: Role.IL_SORUMLUSU, isVerified: true, isActive: true },
    });
    ilIstanbul = await prisma.user.create({
      data: { organizationId: organization.id, provinceId: istanbul.id, name: 'Test Veri IL İstanbul', email: `il-istanbul-data-entry-${stamp}@test.local`, password: hashed, role: Role.IL_SORUMLUSU, isVerified: true, isActive: true },
    });
    volunteerUser = await prisma.user.create({
      data: { organizationId: organization.id, provinceId: ankara.id, name: 'Test Veri Gönüllü', email: `volunteer-data-entry-${stamp}@test.local`, password: hashed, role: Role.VOLUNTEER, isVerified: true, isActive: true },
    });

    taskAnkaraTodo = await prisma.reportTask.create({
      data: { organizationId: organization.id, provinceId: ankara.id, title: 'Ankara Girilecek Rapor', region: 'Ankara', period: 'Aralık 2026', responsible: 'İl Sorumlusu', dueDate: new Date('2026-12-20T00:00:00.000Z'), status: 'todo' },
    });
    taskAnkaraPending = await prisma.reportTask.create({
      data: { organizationId: organization.id, provinceId: ankara.id, title: 'Ankara Onay Bekleyen Rapor', region: 'Ankara', period: 'Aralık 2026', responsible: 'İl Sorumlusu', dueDate: new Date('2026-12-21T00:00:00.000Z'), status: 'pending', summary: 'Gönderilmiş özet', submittedAt: new Date() },
    });
    taskIstanbulTodo = await prisma.reportTask.create({
      data: { organizationId: organization.id, provinceId: istanbul.id, title: 'İstanbul Girilecek Rapor', region: 'İstanbul', period: 'Aralık 2026', responsible: 'İl Sorumlusu', dueDate: new Date('2026-12-22T00:00:00.000Z'), status: 'todo' },
    });
    taskGlobalTodo = await prisma.reportTask.create({
      data: { organizationId: organization.id, provinceId: null, title: 'Merkezi Girilecek Rapor', region: 'Merkez', period: 'Aralık 2026', responsible: 'Merkez', dueDate: new Date('2026-12-23T00:00:00.000Z'), status: 'todo' },
    });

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
      await runCleanupStep('dataUpload temizliği', () => prisma.dataUpload.deleteMany({ where: { organizationId: organization.id } }));
      await runCleanupStep('reportTask temizliği', () => prisma.reportTask.deleteMany({ where: { organizationId: organization.id } }));
      await runCleanupStep('user temizliği', () => prisma.user.deleteMany({ where: { organizationId: organization.id } }));
      await runCleanupStep('organization temizliği', () => prisma.organization.delete({ where: { id: organization.id } }));
      await runCleanupStep('kalan kayıt doğrulaması', async () => {
        const leftover = {
          organization: await prisma.organization.count({ where: { id: organization.id } }),
          users: await prisma.user.count({ where: { organizationId: organization.id } }),
          dataUploads: await prisma.dataUpload.count({ where: { organizationId: organization.id } }),
          reportTasks: await prisma.reportTask.count({ where: { organizationId: organization.id } }),
          auditLogs: await prisma.auditLog.count({ where: auditWhere }),
        };
        assert.deepEqual(
          leftover,
          { organization: 0, users: 0, dataUploads: 0, reportTasks: 0, auditLogs: 0 },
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

  test('1) IL yalnızca kendi iline ait rapor görevlerini listeler; ADMIN tüm görevleri görür', async () => {
    const ankaraList = await api('/data-entry/report-tasks', tokenIlAnkara);
    assert.equal(ankaraList.status, 200);
    const ankaraIds = ankaraList.body.tasks.map(task => task.id);
    assert.deepEqual(new Set(ankaraIds), new Set([taskAnkaraTodo.id, taskAnkaraPending.id]));

    const istanbulList = await api('/data-entry/report-tasks', tokenIlIstanbul);
    assert.equal(istanbulList.status, 200);
    const istanbulIds = istanbulList.body.tasks.map(task => task.id);
    assert.deepEqual(new Set(istanbulIds), new Set([taskIstanbulTodo.id]));

    const adminList = await api('/data-entry/report-tasks', tokenAdmin);
    assert.equal(adminList.status, 200);
    const adminIds = adminList.body.tasks.map(task => task.id);
    assert.deepEqual(new Set(adminIds), new Set([taskAnkaraTodo.id, taskAnkaraPending.id, taskIstanbulTodo.id, taskGlobalTodo.id]));

    const volunteerList = await api('/data-entry/report-tasks', tokenVolunteer);
    assert.equal(volunteerList.status, 403);
  });

  test('2) IL başka ilin veya merkezi görevi güncelleyemez; yasak geçişleri ve ek alanları reddedilir', async () => {
    const otherProvince = await api(`/data-entry/report-tasks/${taskIstanbulTodo.id}`, tokenIlAnkara, {
      method: 'PATCH', body: JSON.stringify({ status: 'pending', summary: 'Yetkisiz' }),
    });
    assert.equal(otherProvince.status, 404);

    const globalTask = await api(`/data-entry/report-tasks/${taskGlobalTodo.id}`, tokenIlAnkara, {
      method: 'PATCH', body: JSON.stringify({ status: 'pending', summary: 'Yetkisiz' }),
    });
    assert.equal(globalTask.status, 404);

    const approve = await api(`/data-entry/report-tasks/${taskAnkaraTodo.id}`, tokenIlAnkara, {
      method: 'PATCH', body: JSON.stringify({ status: 'approved', summary: 'Kendim onaylıyorum' }),
    });
    assert.ok([403, 422].includes(approve.status));

    const extraField = await api(`/data-entry/report-tasks/${taskAnkaraTodo.id}`, tokenIlAnkara, {
      method: 'PATCH', body: JSON.stringify({ status: 'pending', summary: 'Özet', title: 'Değiştirdim' }),
    });
    assert.equal(extraField.status, 422);

    const alreadyPending = await api(`/data-entry/report-tasks/${taskAnkaraPending.id}`, tokenIlAnkara, {
      method: 'PATCH', body: JSON.stringify({ status: 'pending', summary: 'Tekrar gönderim' }),
    });
    assert.equal(alreadyPending.status, 409);

    const create = await api('/data-entry/report-tasks', tokenIlAnkara, {
      method: 'POST', body: JSON.stringify({ title: 'Yeni Rapor', dueDate: '2026-12-30', provinceId: ankara.id }),
    });
    assert.equal(create.status, 403);

    const remove = await api(`/data-entry/report-tasks/${taskAnkaraTodo.id}`, tokenIlAnkara, { method: 'DELETE' });
    assert.equal(remove.status, 403);

    const ownTask = await prisma.reportTask.findUnique({ where: { id: taskAnkaraTodo.id } });
    assert.equal(ownTask.status, 'todo');
    assert.equal(ownTask.summary, null);
  });

  test('3) IL yalnızca kendi ilindeki todo görevin özetini girip pending durumuna gönderebilir', async () => {
    const emptySummary = await api(`/data-entry/report-tasks/${taskAnkaraTodo.id}`, tokenIlAnkara, {
      method: 'PATCH', body: JSON.stringify({ status: 'pending', summary: '   ' }),
    });
    assert.equal(emptySummary.status, 422);

    const submit = await api(`/data-entry/report-tasks/${taskAnkaraTodo.id}`, tokenIlAnkara, {
      method: 'PATCH', body: JSON.stringify({ status: 'pending', summary: 'Aralık ayı Ankara faaliyet özeti' }),
    });
    assert.equal(submit.status, 200);
    assert.equal(submit.body.status, 'pending');
    assert.equal(submit.body.summary, 'Aralık ayı Ankara faaliyet özeti');
    assert.ok(submit.body.submittedAt);

    const stored = await prisma.reportTask.findUnique({ where: { id: taskAnkaraTodo.id } });
    assert.equal(stored.status, 'pending');
    assert.equal(stored.summary, 'Aralık ayı Ankara faaliyet özeti');
    assert.ok(stored.submittedAt);
  });

  test('4) IL toplu gönüllü yükleme, il listesi ve veri yükleme uç noktalarına erişemez', async () => {
    const uploadsList = await api('/data-entry/uploads', tokenIlAnkara);
    assert.equal(uploadsList.status, 403);
    const uploadDetail = await api('/data-entry/uploads/1', tokenIlAnkara);
    assert.equal(uploadDetail.status, 403);
    const uploadCreate = await api('/data-entry/uploads', tokenIlAnkara, { method: 'POST' });
    assert.equal(uploadCreate.status, 403);
    const uploadPatch = await api('/data-entry/uploads/1', tokenIlAnkara, { method: 'PATCH', body: JSON.stringify({ status: 'approved' }) });
    assert.equal(uploadPatch.status, 403);
    const uploadDelete = await api('/data-entry/uploads/1', tokenIlAnkara, { method: 'DELETE' });
    assert.equal(uploadDelete.status, 403);
    const provinces = await api('/data-entry/provinces', tokenIlAnkara);
    assert.equal(provinces.status, 403);

    const importVolunteers = await api('/volunteers/import', tokenIlAnkara, {
      method: 'POST', body: JSON.stringify({ volunteers: [] }),
    });
    assert.equal(importVolunteers.status, 403);
    const undoImport = await api('/volunteers/import/undo', tokenIlAnkara, {
      method: 'POST', body: JSON.stringify({ volunteerIds: [] }),
    });
    assert.equal(undoImport.status, 403);
  });

  test('5) ADMIN görev oluşturma, onaylama, geri gönderme ve silme yetkilerini korur', async () => {
    const provinces = await api('/data-entry/provinces', tokenAdmin);
    assert.equal(provinces.status, 200);
    assert.ok(provinces.body.provinces.some(province => province.id === ankara.id));

    const invalidProvince = await api('/data-entry/report-tasks', tokenAdmin, {
      method: 'POST', body: JSON.stringify({ title: 'Geçersiz İl Raporu', dueDate: '2026-12-30', provinceId: 99999 }),
    });
    assert.equal(invalidProvince.status, 422);

    const created = await api('/data-entry/report-tasks', tokenAdmin, {
      method: 'POST', body: JSON.stringify({ title: 'Admin Atamalı Rapor', period: 'Aralık 2026', dueDate: '2026-12-30', provinceId: ankara.id }),
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.provinceId, ankara.id);
    const createdId = created.body.id;

    const approved = await api(`/data-entry/report-tasks/${createdId}`, tokenAdmin, {
      method: 'PATCH', body: JSON.stringify({ status: 'approved' }),
    });
    assert.equal(approved.status, 200);
    assert.equal(approved.body.status, 'approved');
    assert.ok(approved.body.approvedAt);

    const returned = await api(`/data-entry/report-tasks/${createdId}`, tokenAdmin, {
      method: 'PATCH', body: JSON.stringify({ status: 'todo' }),
    });
    assert.equal(returned.status, 200);
    assert.equal(returned.body.status, 'todo');
    assert.equal(returned.body.approvedAt, null);

    const removed = await api(`/data-entry/report-tasks/${createdId}`, tokenAdmin, { method: 'DELETE' });
    assert.equal(removed.status, 200);
    const gone = await prisma.reportTask.findUnique({ where: { id: createdId } });
    assert.equal(gone, null);
  });

  test('6) ADMIN toplu gönüllü yükleme ve onaylama akışını korur', async () => {
    const form = new FormData();
    form.append('file', new Blob(['İsim,Şehir,Cinsiyet,Yaş,Eğitim\nTest Gönüllü,Ankara,Kadın,24,Lisans\n'], { type: 'text/csv' }), 'test-gonulluler.csv');
    const created = await api('/data-entry/uploads', tokenAdmin, { method: 'POST', body: form });
    assert.equal(created.status, 201);
    assert.equal(created.body.provinceId ?? null, null);
    const uploadId = created.body.id;

    const uploads = await api('/data-entry/uploads', tokenAdmin);
    assert.equal(uploads.status, 200);
    assert.ok(uploads.body.uploads.some(upload => upload.id === uploadId));

    const approved = await api(`/data-entry/uploads/${uploadId}`, tokenAdmin, {
      method: 'PATCH', body: JSON.stringify({ status: 'approved' }),
    });
    assert.equal(approved.status, 200);
    const stored = await prisma.dataUpload.findUnique({ where: { id: uploadId } });
    assert.equal(stored.status, 'approved');
    assert.ok(stored.reviewedAt);

    const removed = await api(`/data-entry/uploads/${uploadId}`, tokenAdmin, { method: 'DELETE' });
    assert.equal(removed.status, 200);
    const gone = await prisma.dataUpload.findUnique({ where: { id: uploadId } });
    assert.equal(gone, null);
  });

  test('7) IL PATCH atomik koşulları sağlar: eşzamanlı gönderim, il değişikliği ve durum değişikliği', async () => {
    const raceTask = await prisma.reportTask.create({
      data: { organizationId: organization.id, provinceId: ankara.id, title: 'Ankara Eşzamanlı Rapor', dueDate: new Date('2026-12-28T00:00:00.000Z'), status: 'todo' },
    });
    const reassignedTask = await prisma.reportTask.create({
      data: { organizationId: organization.id, provinceId: ankara.id, title: 'Ankara Yeniden Atama Raporu', dueDate: new Date('2026-12-29T00:00:00.000Z'), status: 'todo' },
    });
    const statusChangedTask = await prisma.reportTask.create({
      data: { organizationId: organization.id, provinceId: ankara.id, title: 'Ankara Durum Değişen Rapor', dueDate: new Date('2026-12-30T00:00:00.000Z'), status: 'todo' },
    });

    // Görev başka ile atanmışsa IL güncellemesi gerçekleşmemeli.
    const reassigned = await api(`/data-entry/report-tasks/${reassignedTask.id}`, tokenAdmin, {
      method: 'PATCH', body: JSON.stringify({ provinceId: istanbul.id }),
    });
    assert.equal(reassigned.status, 200);
    const ilReassigned = await api(`/data-entry/report-tasks/${reassignedTask.id}`, tokenIlAnkara, {
      method: 'PATCH', body: JSON.stringify({ status: 'pending', summary: 'Yanlış il gönderimi' }),
    });
    assert.equal(ilReassigned.status, 404);
    const reassignedRow = await prisma.reportTask.findUnique({ where: { id: reassignedTask.id } });
    assert.equal(reassignedRow.provinceId, istanbul.id);
    assert.equal(reassignedRow.status, 'todo');
    assert.equal(reassignedRow.summary, null);

    // Görev durumu bu sırada değişmişse IL güncellemesi gerçekleşmemeli.
    const statusChanged = await api(`/data-entry/report-tasks/${statusChangedTask.id}`, tokenAdmin, {
      method: 'PATCH', body: JSON.stringify({ status: 'pending' }),
    });
    assert.equal(statusChanged.status, 200);
    const ilStatusChanged = await api(`/data-entry/report-tasks/${statusChangedTask.id}`, tokenIlAnkara, {
      method: 'PATCH', body: JSON.stringify({ status: 'pending', summary: 'Geç kalan gönderim' }),
    });
    assert.equal(ilStatusChanged.status, 409);
    const statusRow = await prisma.reportTask.findUnique({ where: { id: statusChangedTask.id } });
    assert.equal(statusRow.status, 'pending');
    assert.equal(statusRow.summary, null);

    // Aynı todo göreve eşzamanlı iki gönderimden yalnızca biri başarılı olmalı.
    const [first, second] = await Promise.all([
      api(`/data-entry/report-tasks/${raceTask.id}`, tokenIlAnkara, {
        method: 'PATCH', body: JSON.stringify({ status: 'pending', summary: 'Eşzamanlı gönderim 1' }),
      }),
      api(`/data-entry/report-tasks/${raceTask.id}`, tokenIlAnkara, {
        method: 'PATCH', body: JSON.stringify({ status: 'pending', summary: 'Eşzamanlı gönderim 2' }),
      }),
    ]);
    assert.deepEqual([first.status, second.status].sort((a, b) => a - b), [200, 409]);
    const raceRow = await prisma.reportTask.findUnique({ where: { id: raceTask.id } });
    assert.equal(raceRow.status, 'pending');
    assert.ok(['Eşzamanlı gönderim 1', 'Eşzamanlı gönderim 2'].includes(raceRow.summary));
    assert.ok(raceRow.submittedAt);

    // VOLUNTEER davranışı değişmedi: rapor görevi güncelleyemez.
    const volunteerPatch = await api(`/data-entry/report-tasks/${raceTask.id}`, tokenVolunteer, {
      method: 'PATCH', body: JSON.stringify({ status: 'pending', summary: 'Gönüllü gönderimi' }),
    });
    assert.equal(volunteerPatch.status, 403);
  });
}
