// Süper admin (platform yöneticisi) paneli, destek modu, STK abonelik ve destek talepleri.
// Gerçek veritabanıyla çalışır; kendi oluşturduğu STK'yı test sonunda siler.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { PrismaClient } = require('@prisma/client');
const app = require('../dist/index').default;
const { config } = require('../dist/config');

const prisma = new PrismaClient();
let server;
let baseUrl;
let superAdmin;
let superToken;
let createdOrg;
let presidentPassword;
let president;

const sign = (claims, expiresIn = '5m') => jwt.sign(claims, config.jwtSecret, { expiresIn });
const api = async (path, { token, method = 'GET', body } = {}) => {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null };
};

before(async () => {
  await new Promise(resolve => {
    server = app.listen(0, '127.0.0.1', () => { baseUrl = `http://127.0.0.1:${server.address().port}/api`; resolve(); });
  });
  superAdmin = await prisma.user.findFirst({ where: { isSuperAdmin: true, isActive: true } });
  assert.ok(superAdmin, 'Testler için en az bir süper admin gerekir: node dist/db/seedPlatform.js <eposta>');
  superToken = sign({ id: superAdmin.id, email: superAdmin.email, role: 'ADMIN', organizationId: superAdmin.organizationId });
});

after(async () => {
  if (createdOrg) {
    await prisma.supportTicket.deleteMany({ where: { organizationId: createdOrg.id } });
    await prisma.user.deleteMany({ where: { organizationId: createdOrg.id } });
    await prisma.organization.deleteMany({ where: { id: createdOrg.id } });
  }
  await prisma.$disconnect();
  await new Promise(resolve => server.close(resolve));
});

test('oturumsuz istek ve sıradan yönetici platform uç noktalarına erişemez', async () => {
  assert.equal((await api('/platform/overview')).status, 401);
  const adminToken = sign({ id: 'not-a-super-admin', email: 'x@test.local', role: 'ADMIN', organizationId: superAdmin.organizationId });
  const access = await api('/platform/access', { token: adminToken });
  assert.equal(access.status, 200);
  assert.equal(access.body.isSuperAdmin, false);
  for (const path of ['/platform/overview', '/platform/organizations', '/platform/users', '/platform/plans', '/platform/tickets', '/platform/notifications']) {
    assert.equal((await api(path, { token: adminToken })).status, 403, path);
  }
});

test('süper admin platform özetini ve bildirimleri görür', async () => {
  const access = await api('/platform/access', { token: superToken });
  assert.equal(access.body.isSuperAdmin, true);
  assert.equal(access.body.supportMode, null);
  const overview = await api('/platform/overview', { token: superToken });
  assert.equal(overview.status, 200);
  for (const key of ['organizations', 'activeSubscriptions', 'trials', 'totalVolunteers', 'totalUsers', 'yearlyRevenue']) {
    assert.equal(typeof overview.body.kpis[key], 'number', key);
  }
  assert.ok(Array.isArray(overview.body.planDistribution));
  const notifications = await api('/platform/notifications', { token: superToken });
  assert.equal(notifications.status, 200);
  assert.ok(Array.isArray(notifications.body.notifications));
});

test('yeni STK oluşturulur; Genel Başkan güçlü geçici parola alır; aynı ad tekrar kullanılamaz', async () => {
  const plans = await api('/platform/plans', { token: superToken });
  assert.ok(plans.body.plans.length > 0, 'Paket gerekli: seedPlatform çalıştırın');
  const name = `Test Derneği ${Date.now()}`;
  const created = await api('/platform/organizations', {
    token: superToken, method: 'POST',
    body: { name, type: 'Dernek', city: 'Ankara', planId: plans.body.plans[0].id, trial: true, presidentName: 'Test Başkan', presidentEmail: 'baskan@test.local' },
  });
  assert.equal(created.status, 201);
  createdOrg = created.body.organization;
  assert.equal(createdOrg.status, 'TRIAL');
  assert.match(created.body.temporaryPassword, /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^a-zA-Z\d]).{10,}$/);
  president = await prisma.user.findFirst({ where: { organizationId: createdOrg.id } });
  presidentPassword = created.body.temporaryPassword;
  assert.equal(president.role, 'ADMIN');
  assert.equal(president.isSuperAdmin, false);

  const duplicate = await api('/platform/organizations', {
    token: superToken, method: 'POST',
    body: { name, planId: plans.body.plans[0].id, trial: true, presidentName: 'Başka', presidentEmail: 'baska@test.local' },
  });
  assert.equal(duplicate.status, 409);

  const invalid = await api('/platform/organizations', { token: superToken, method: 'POST', body: { name: 'X' } });
  assert.equal(invalid.status, 422);
});

const enterAs = (organizationId, userId) => api(`/platform/organizations/${organizationId}/support-session`, { token: superToken, method: 'POST', body: { userId } });
const sandboxCount = () => prisma.organization.count({ where: { sandboxOfId: { not: null } } });

test('destek modu: hesaplar seviyelere göre listelenir; gönüllü, pasif, başka STK ve süper admin hesabına girilemez', async () => {
  const extra = await Promise.all([
    { name: 'Bölge Kişisi', email: 'bolge@test.local', jobTitle: 'Marmara Bölge Başkanı', role: 'ADMIN' },
    { name: 'İl Kişisi', email: 'il@test.local', jobTitle: 'İstanbul İl Başkanı', role: 'ADMIN' },
    { name: 'Sorumlu Kişi', email: 'sorumlu@test.local', jobTitle: 'İstanbul İl Gönüllü Sorumlusu', role: 'ADMIN' },
    { name: 'Koordinatör Kişi', email: 'koordinator@test.local', jobTitle: 'Gönüllü Koordinatörü', role: 'ADMIN' },
    { name: 'Gönüllü Kişi', email: 'gonullu@test.local', jobTitle: '', role: 'VOLUNTEER' },
    { name: 'Pasif Kişi', email: 'pasif@test.local', jobTitle: 'Muhasebe', role: 'ADMIN', isActive: false },
  ].map(data => prisma.user.create({ data: { password: '$2-giris-yok', organizationId: createdOrg.id, ...data } })));
  const result = await api(`/platform/organizations/${createdOrg.id}/support-accounts`, { token: superToken });
  assert.equal(result.status, 200);
  const names = Object.fromEntries(result.body.levels.map(level => [level.key, level.accounts.map(item => item.name)]));
  assert.deepEqual(names, {
    president: ['Test Başkan'], coordinator: ['Koordinatör Kişi'], regional: ['Bölge Kişisi'], provincial: ['İl Kişisi'],
    officer: ['Sorumlu Kişi'], other: ['Pasif Kişi'], volunteer: ['Gönüllü Kişi'],
  });
  assert.ok(!JSON.stringify(result.body).includes('password'));
  // Şimdilik yalnızca Genel Başkan hesabı açılabilir; diğerleri listede görünür.
  assert.deepEqual(result.body.levels.flatMap(level => level.accounts).filter(item => item.canEnter).map(item => item.name), ['Test Başkan']);
  for (const user of extra.slice(0, 4)) assert.equal((await enterAs(createdOrg.id, user.id)).body.code, 'LEVEL_NOT_READY');
  assert.equal((await enterAs(createdOrg.id, extra[4].id)).status, 422);
  assert.equal((await enterAs(createdOrg.id, extra[5].id)).status, 422);
  assert.equal((await enterAs(superAdmin.organizationId, superAdmin.id)).status, 404);
  assert.equal((await enterAs(superAdmin.organizationId, president.id)).status, 404);
  assert.equal(await sandboxCount(), 0);
});

test('destek modu: seçilen kişi olarak geçici kopyada çalışır, gerçek STK değişmez, kapanınca kopya silinir', async () => {
  const organizationId = createdOrg.id;
  const volunteer = await prisma.volunteer.create({ data: { organizationId, name: 'Gerçek Gönüllü', city: 'Ankara', gender: 'Kadın', age: 30, profile: { create: { phone: '0500', volunteerCode: `T-${Date.now()}`, managerNoteAuthorId: president.id } }, interests: { create: { interest: 'Eğitim' } } } });
  const form = await prisma.form.create({ data: { organizationId, clientFormId: 'f1', title: 'Gerçek Form', draftSchema: {}, createdById: president.id, versions: { create: { version: 1, schema: {}, publishedById: president.id } }, submissions: { create: { formVersion: 1, answers: {}, files: { create: { fieldId: 'a', originalName: 'a.txt', storedName: `test-${Date.now()}`, mimeType: 'text/plain', size: 1 } } } } } });
  const event = await prisma.event.create({ data: { organizationId, name: 'Gerçek Etkinlik', date: new Date(), registrationFormId: form.id, createdById: president.id, tasks: { create: { title: 'Görev' } }, participants: { create: { volunteerId: volunteer.id } }, extras: { create: { kind: 'forms', data: { formId: form.id } } }, groups: { create: { group: { create: { organizationId, name: 'Grup', color: '#fff' } } } } } });
  const snapshot = async () => JSON.stringify([
    await prisma.volunteer.findMany({ where: { organizationId }, include: { profile: true, interests: true } }),
    await prisma.form.findMany({ where: { organizationId }, include: { versions: true, submissions: { include: { files: true } } } }),
    await prisma.event.findMany({ where: { organizationId }, include: { tasks: true, participants: true, extras: true, groups: true } }),
    await prisma.user.findMany({ where: { organizationId }, orderBy: { id: 'asc' } }),
    await prisma.sentMessage.findMany({ where: { organizationId } }), await prisma.supportTicket.findMany({ where: { organizationId } }), await prisma.notification.findMany({ where: { organizationId } }),
  ]);
  const before = await snapshot();
  const overviewBefore = (await api('/platform/overview', { token: superToken })).body.kpis;

  const target = await prisma.user.findFirst({ where: { id: president.id } });
  const started = await enterAs(organizationId, target.id);
  assert.equal(started.status, 201);
  assert.equal(started.body.accountName, 'Test Başkan');
  const token = started.body.accessToken;
  const claims = jwt.decode(token);
  assert.notEqual(claims.organizationId, organizationId);
  assert.notEqual(claims.id, target.id);

  // Panel, seçilen kişinin hesabı ve STK'nın verisiyle açılır.
  assert.equal((await api('/auth/me', { token })).body.user.name, 'Test Başkan');
  const access = await api('/platform/access', { token });
  assert.equal(access.body.isSuperAdmin, true);
  assert.equal(access.body.supportMode.organizationId, organizationId);
  const list = await api('/volunteers?page=1&limit=10', { token });
  assert.equal(list.body.pagination.total, 1);
  const copy = await prisma.volunteer.findFirst({ where: { organizationId: claims.organizationId }, include: { profile: true, interests: true, participants: { include: { event: { include: { extras: true, registrationForm: true } } } } } });
  assert.equal(copy.profile.phone, '0500');
  assert.equal(copy.interests[0].interest, 'Eğitim');
  assert.equal(copy.participants[0].event.name, 'Gerçek Etkinlik');
  assert.equal(copy.participants[0].event.registrationForm.organizationId, claims.organizationId);
  assert.equal(copy.participants[0].event.extras[0].data.formId, copy.participants[0].event.registrationFormId);

  // Gerçek kayda kopyadan ulaşılamaz.
  assert.equal((await api(`/volunteers/${volunteer.id}`, { token, method: 'DELETE' })).status, 404);
  // Kopyada değişiklik yapılır ve orada kalır.
  assert.equal((await api('/account/profile', { token, method: 'PUT', body: { name: 'Demo Değişiklik', phone: '111' } })).status, 200);
  assert.equal((await api('/account/profile', { token })).body.name, 'Demo Değişiklik');
  const message = await api('/messages', { token, method: 'POST', body: { channel: 'sms', message: 'Deneme', recipients: { type: 'all' } } });
  assert.equal(message.status, 201);
  assert.equal((await api('/support/tickets', { token, method: 'POST', body: { subject: 'Demo talep', body: 'Demo' } })).status, 201);
  assert.ok((await api(`/volunteers/${copy.id}`, { token, method: 'DELETE' })).status < 300);
  assert.equal((await api('/volunteers?page=1&limit=10', { token })).body.pagination.total, 0);
  assert.ok((await api(`/forms/${copy.participants[0].event.registrationFormId}`, { token, method: 'DELETE' })).status < 300);
  let sent;
  for (let i = 0; i < 20 && sent?.status !== 'LOGGED'; i++) { await new Promise(resolve => setTimeout(resolve, 50)); sent = await prisma.sentMessage.findFirst({ where: { organizationId: claims.organizationId } }); }
  assert.equal(sent.status, 'LOGGED');
  assert.match(sent.error, /demo/);

  // Gerçek STK aynı kalır; kopya platform ekranlarında ve sayılarda görünmez.
  assert.equal(await snapshot(), before);
  assert.deepEqual((await api('/platform/overview', { token: superToken })).body.kpis, overviewBefore);
  const orgs = await api('/platform/organizations', { token: superToken });
  assert.ok(!orgs.body.organizations.some(item => item.id === claims.organizationId));
  assert.ok(!JSON.stringify((await api('/platform/tickets', { token: superToken })).body).includes('Demo talep'));
  assert.ok(!JSON.stringify((await api('/platform/users', { token: superToken })).body).includes('Demo Değişiklik'));

  // Platform ve parola işlemleri kapalıdır.
  assert.equal((await api('/platform/overview', { token })).body.code, 'SUPPORT_MODE');
  assert.equal((await api('/account/password', { token, method: 'POST', body: { currentPassword: 'a', newPassword: 'b' } })).status, 403);

  const renewed = await api('/platform/support-session/renew', { token, method: 'POST' });
  assert.equal(renewed.status, 200);
  assert.equal(jwt.decode(renewed.body.accessToken).organizationId, claims.organizationId);
  assert.equal((await api('/platform/support-session/end', { token: renewed.body.accessToken, method: 'POST' })).status, 200);
  assert.equal((await api('/platform/support-session/renew', { token, method: 'POST' })).status, 401);
  assert.equal(await sandboxCount(), 0);
  assert.equal(await prisma.user.count({ where: { organizationId: claims.organizationId } }), 0);
  assert.equal(await snapshot(), before);

  // Kayıt gerçek süper admin ve gerçek STK adına tutulur.
  const session = await prisma.supportSession.findUnique({ where: { id: claims.supportSessionId } });
  assert.ok(session.endedAt);
  assert.equal(session.targetUserName, 'Test Başkan');
  const audit = await prisma.auditLog.findFirst({ where: { organizationId, userId: superAdmin.id, metadata: { path: ['demo'], equals: true } } });
  assert.ok(audit, 'destek modu işlemleri denetim kaydına süper admin adıyla düşmeli');

  // Sonraki testler boş STK bekler.
  await prisma.event.delete({ where: { id: event.id } });
  await prisma.form.delete({ where: { id: form.id } });
  await prisma.volunteer.delete({ where: { id: volunteer.id } });
  await prisma.user.deleteMany({ where: { organizationId, id: { not: president.id } } });

  // Sıradan bir yönetici destek modu başlatamaz ya da hesap listesini göremez.
  const presidentToken = sign({ id: president.id, email: president.email, role: 'ADMIN', organizationId });
  assert.equal((await api(`/platform/organizations/${superAdmin.organizationId}/support-session`, { token: presidentToken, method: 'POST', body: { userId: president.id } })).status, 403);
  assert.equal((await api(`/platform/organizations/${organizationId}/support-accounts`, { token: presidentToken })).status, 403);
});

test('destek modu: süper adminin bağlı olduğu STK için de açılır; yeni oturum eskisinin kopyasını siler', async () => {
  const target = await prisma.user.findFirst({ where: { organizationId: superAdmin.organizationId, role: 'ADMIN', isActive: true, isSuperAdmin: false, jobTitle: 'Genel Başkan' } });
  const real = await prisma.volunteer.count({ where: { organizationId: superAdmin.organizationId } });
  const first = await enterAs(superAdmin.organizationId, target.id);
  assert.equal(first.status, 201);
  const second = await enterAs(superAdmin.organizationId, target.id);
  assert.equal(second.status, 201);
  assert.equal(await sandboxCount(), 1);
  assert.equal((await api('/platform/support-session/renew', { token: first.body.accessToken, method: 'POST' })).status, 401);
  const token = second.body.accessToken;
  assert.equal((await api('/volunteers?page=1&limit=10', { token })).body.pagination.total, real);
  assert.equal((await api('/platform/support-session/end', { token, method: 'POST' })).status, 200);
  assert.equal(await sandboxCount(), 0);
  assert.equal(await prisma.volunteer.count({ where: { organizationId: superAdmin.organizationId } }), real);
});

test('STK yöneticisi aboneliğini görür, paket değişikliği ve destek talebi açar; süper admin yanıtlar', async () => {
  const presidentToken = sign({ id: president.id, email: president.email, role: 'ADMIN', organizationId: createdOrg.id });
  const billing = await api('/billing', { token: presidentToken });
  assert.equal(billing.status, 200);
  assert.equal(billing.body.organization.id, createdOrg.id);
  assert.equal(billing.body.subscription.status, 'TRIAL');
  assert.equal(billing.body.usage.users.used, 1);

  const target = billing.body.plans.find(plan => plan.id !== billing.body.subscription.planId);
  const request = await api('/billing/change-requests', { token: presidentToken, method: 'POST', body: { planId: target.id } });
  assert.equal(request.status, 201);
  assert.equal((await api('/billing/change-requests', { token: presidentToken, method: 'POST', body: { planId: target.id } })).status, 409);
  assert.equal((await api('/billing/change-requests', { token: presidentToken, method: 'POST', body: { planId: billing.body.subscription.planId } })).status, 422);

  const ticket = await api('/support/tickets', { token: presidentToken, method: 'POST', body: { subject: 'Test talebi', body: 'Yardım lazım' } });
  assert.equal(ticket.status, 201);
  const reply = await api(`/platform/tickets/${ticket.body.ticket.id}/replies`, { token: superToken, method: 'POST', body: { body: 'Yardımcı oluyoruz' } });
  assert.equal(reply.status, 200);
  assert.equal(reply.body.ticket.status, 'ANSWERED');

  const mine = await api('/support/tickets', { token: presidentToken });
  assert.equal(mine.status, 200);
  assert.ok(mine.body.tickets.every(item => item.organizationId === createdOrg.id), 'başka kurumun talebi görünmemeli');
  assert.equal(mine.body.tickets.find(item => item.id === ticket.body.ticket.id).replies.length, 1);
});

test('askıya alınan STK kullanıcısının oturumları kapanır; süper admin düzenlenemez', async () => {
  await prisma.refreshSession.create({ data: { userId: president.id, tokenHash: `test-${Date.now()}`, ipAddress: '127.0.0.1', expiresAt: new Date(Date.now() + 3600000) } });
  const suspended = await api(`/platform/organizations/${createdOrg.id}`, { token: superToken, method: 'PATCH', body: { status: 'SUSPENDED' } });
  assert.equal(suspended.status, 200);
  assert.equal(suspended.body.organization.status, 'SUSPENDED');
  assert.equal(await prisma.refreshSession.count({ where: { userId: president.id, revokedAt: null } }), 0);

  assert.equal((await api(`/platform/organizations/${superAdmin.organizationId}`, { token: superToken, method: 'PATCH', body: { status: 'SUSPENDED' } })).status, 422);
  assert.equal((await api(`/platform/users/${superAdmin.id}`, { token: superToken, method: 'PATCH', body: { isActive: false } })).status, 403);
});

test('parola değiştirme: yanlış mevcut parola ve zayıf parola reddedilir', async () => {
  const presidentToken = sign({ id: president.id, email: president.email, role: 'ADMIN', organizationId: createdOrg.id });
  assert.equal((await api('/account/password', { token: presidentToken, method: 'POST', body: { currentPassword: 'yanlis', newPassword: 'Yeni-Parola-2026' } })).status, 400);
  const weak = await api('/account/password', { token: presidentToken, method: 'POST', body: { currentPassword: presidentPassword, newPassword: 'kisaparola' } });
  assert.equal(weak.status, 422);
  assert.equal(weak.body.code, 'WEAK_PASSWORD');
  const prefs = await api('/account/notification-preferences', { token: presidentToken, method: 'PUT', body: { eventReminder: true } });
  assert.equal(prefs.status, 200);
  assert.equal(prefs.body.preferences.eventReminder, true);
  assert.equal((await api('/account/notification-preferences', { token: presidentToken, method: 'PUT', body: { bilinmeyen: true } })).status, 422);
});

test('veri içermeyen STK silinebilir; kendi kurumu silinemez', async () => {
  assert.equal((await api(`/platform/organizations/${superAdmin.organizationId}`, { token: superToken, method: 'DELETE' })).status, 422);
  const removed = await api(`/platform/organizations/${createdOrg.id}`, { token: superToken, method: 'DELETE' });
  assert.equal(removed.status, 200);
  assert.equal(await prisma.organization.count({ where: { id: createdOrg.id } }), 0);
  createdOrg = null;
});
