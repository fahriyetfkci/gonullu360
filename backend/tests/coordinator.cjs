require('dotenv').config();
process.env.NODE_ENV = 'test';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const nodemailer = require('nodemailer');
// Testte gerçek e-posta çıkmaz; gönderilenler burada toplanır.
const mails = [];
nodemailer.createTransport = () => ({ sendMail: async mail => { if (mail.to === 'fail@example.com') throw new Error('rejected'); mails.push(mail); } });
const request = require('supertest');
const { createApp } = require('../dist-app/app');
const { prisma } = require('../dist-app/database/prisma');
const { redis } = require('../dist-app/database/redis');
const { hashPassword } = require('../dist-app/utils/password');
const { signAccessToken } = require('../dist-app/utils/token');

test('gönüllü koordinatörü: yetkiler, gruplar, yükleme, mesaj, rapor ve organizasyon ayrımı', { timeout: 90000 }, async () => {
  const orgs = [], app = createApp();
  try {
    const passwordHash = await hashPassword(`Test!${randomUUID()}`);
    const users = {};
    const add = async (key, org, role) => {
      const user = await prisma.user.create({ data: { orgId: org.id, email: `${key}@example.com`, name: key, role, passwordHash, isVerified: true } });
      users[key] = { id: user.id, headers: { Authorization: `Bearer ${signAccessToken({ sub: user.id, orgId: org.id, email: user.email, role, sessionId: 'test' })}` } };
    };
    for (const suffix of ['a', 'b']) orgs.push(await prisma.organization.create({ data: { name: 'Koordinatör testi', slug: `coord-${suffix}-${randomUUID()}` } }));
    await add('admin', orgs[0], 'ADMIN'); await add('coordinator', orgs[0], 'COORDINATOR'); await add('member', orgs[0], 'VOLUNTEER'); await add('foreign', orgs[1], 'COORDINATOR');
    const call = (method, path, user = 'coordinator') => request(app)[method](`/api${path}`).set(users[user].headers);

    for (const path of ['/volunteers', '/applications', '/events', '/forms', '/dashboard/stats', '/notifications', '/coordination/summary', '/coordination/report', '/coordination/groups', '/coordination/messages', '/coordination/users', '/coordination/activity']) {
      await call('get', path).expect(200);
      await call('get', path, 'member').expect(403);
    }

    // Rol atama yalnızca yöneticide
    await call('patch', `/coordination/users/${users.member.id}/role`).send({ role: 'ADMIN' }).expect(403);
    await call('patch', `/coordination/users/${users.coordinator.id}/role`).send({ role: 'ADMIN' }).expect(403);
    await call('patch', `/coordination/users/${users.admin.id}/role`, 'admin').send({ role: 'VOLUNTEER' }).expect(422);
    await call('patch', `/coordination/users/${users.foreign.id}/role`, 'admin').send({ role: 'VOLUNTEER' }).expect(404);
    await prisma.refreshSession.create({ data: { userId: users.member.id, tokenHash: randomUUID(), ipAddress: 'test', expiresAt: new Date(Date.now() + 60000) } });
    await call('patch', `/coordination/users/${users.member.id}/role`, 'admin').send({ role: 'COORDINATOR' }).expect(200);
    assert.equal(await prisma.refreshSession.count({ where: { userId: users.member.id, revokedAt: null } }), 0);
    const listed = await call('get', '/coordination/users').expect(200);
    assert.equal(listed.body.data.length, 3);
    assert.equal(listed.body.data[0].passwordHash, undefined);

    // Toplu yükleme: geçersiz ve mükerrer satırlar ayrılır
    const person = { city: 'İzmir', gender: 'Kadın', age: 25, education: 'Lise' };
    const imported = await call('post', '/coordination/volunteers/import').send({ rows: [
      { ...person, name: 'Ayşe Nur Yılmaz', email: 'ayse@example.com', phone: '0532 111 22 33' }, { ...person, name: 'Tekrar', phone: '+90 532 111 22 33' },
      { ...person, name: 'Hatalı', age: 500 }, { ...person, name: 'Ali Can', email: 'fail@example.com' }, { ...person, name: 'Adressiz' },
    ] }).expect(201);
    assert.deepEqual(imported.body.data, { created: 3, duplicates: 1, errors: [{ row: 3, fields: ['age'] }] });
    const volunteers = (await call('get', '/volunteers?sort=name&education=Lise&active=true').expect(200)).body.data.volunteers;
    const byName = Object.fromEntries(volunteers.map(item => [item.name, item.id]));
    assert.equal(volunteers.length, 3);
    const foreignVolunteer = await prisma.volunteer.create({ data: { ...person, name: 'Yabancı', organizationId: orgs[1].id } });

    const group = (await call('post', '/coordination/groups').send({ name: 'Saha Ekibi', color: '#123456' }).expect(201)).body.data;
    await call('post', '/coordination/groups').send({ name: 'Saha Ekibi', color: '#123456' }).expect(409);
    const members = `/coordination/groups/${group.id}/members`;
    await call('post', members).send({ volunteerIds: [byName['Ayşe Nur Yılmaz'], foreignVolunteer.id] }).expect(404);
    await call('get', members, 'foreign').expect(404);
    await call('post', members).send({ volunteerIds: [byName['Ayşe Nur Yılmaz'], byName['Ali Can'], byName.Adressiz] }).expect(201);
    const memberCount = async () => (await prisma.eventGroup.findUniqueOrThrow({ where: { id: group.id } })).memberCount;
    assert.equal(await memberCount(), 3);

    // E-posta: adressizler sayılır, içerik kaçışlanır, başarısız teslim gizlenmez
    const audience = { type: 'GROUP', value: group.id };
    const preview = await call('post', '/coordination/messages/preview').send({ audience }).expect(200);
    assert.equal(preview.body.data.recipientCount, 2);
    assert.equal(preview.body.data.withoutEmail, 1);
    await call('post', '/coordination/messages/preview', 'foreign').send({ audience }).expect(404);
    await call('post', '/coordination/messages').send({ audience: { type: 'CITY', value: 'Van' }, subject: 'Konu', body: 'Mesaj' }).expect(422);
    const message = await call('post', '/coordination/messages').send({ audience, subject: 'Merhaba {ad}', body: '<b>{ad}</b> {soyad} {il}' }).expect(202);
    let saved;
    for (let index = 0; index < 50; index += 1) {
      saved = await prisma.message.findUniqueOrThrow({ where: { id: message.body.data.id } });
      if (saved.status !== 'SENDING') break;
      await new Promise(resolve => { setTimeout(resolve, 100); });
    }
    assert.deepEqual([saved.status, saved.sentCount, saved.failedCount], ['PARTIAL', 1, 1]);
    assert.equal(mails[0].subject, 'Merhaba Ayşe Nur');
    assert.equal(mails[0].html, '<p>&lt;b&gt;Ayşe Nur&lt;/b&gt; Yılmaz İzmir</p>');

    // Üyelik sayısı çıkarma ve gönüllü silmede de güncel kalır
    await call('delete', `${members}/${byName['Ali Can']}`).expect(200);
    await call('delete', `${members}/${byName['Ali Can']}`).expect(404);
    await call('delete', `/volunteers/${byName.Adressiz}`).expect(200);
    assert.equal(await memberCount(), 1);

    const startsAt = new Date(Date.now() - 4 * 3600000);
    const event = await prisma.event.create({ data: { orgId: orgs[0].id, name: 'Etkinlik', slug: 'etkinlik', type: 'ONLINE', status: 'COMPLETED', startsAt, endsAt: new Date(startsAt.getTime() + 2 * 3600000), groups: { create: { groupId: group.id } }, participants: { create: { volunteerId: byName['Ali Can'] } } } });
    await call('delete', `/coordination/groups/${group.id}`).expect(409);
    const report = (await call('get', '/coordination/report').expect(200)).body.data;
    assert.deepEqual(report.totals, { volunteers: 2, active: 2, newVolunteers: 2, completedEvents: 1, participations: 1, hours: 2 });
    assert.equal(report.events[0].id, event.id);
    assert.equal(report.monthly.reduce((sum, month) => sum + month.volunteers, 0), 2);
    assert.equal(report.events[0].hours, 2);
    assert.deepEqual(report.topVolunteers.map(row => [row.id, row.events, row.hours]), [[byName['Ali Can'], 1, 2]]);
    // Yeni kaydolanlar henüz kopma riski sayılmaz; uzun süredir katılmayan aktif gönüllü sayılır
    assert.equal(report.atRisk.total, 0);
    const dormant = await prisma.volunteer.create({ data: { organizationId: orgs[0].id, name: 'Uzun Süredir Yok', city: 'Van', gender: 'Kadın', age: 30, createdAt: new Date(Date.now() - 200 * 86400000) } });
    const { atRisk } = (await call('get', '/coordination/report').expect(200)).body.data;
    assert.deepEqual([atRisk.total, atRisk.volunteers.map(row => [row.id, row.lastParticipation])], [1, [[dormant.id, null]]]);
    assert.equal((await call('get', '/coordination/report', 'foreign').expect(200)).body.data.totals.volunteers, 1);
    await call('get', '/coordination/report?startDate=2026-02-01&endDate=2026-01-01').expect(422);

    const created = await call('post', '/applications').send({ ...person, name: 'Aday' }).expect(201);
    await call('put', `/applications/${created.body.data.id}/status`).send({ status: 'İncelemede' }).expect(200);
    const reviewing = await call('get', '/applications').query({ status: 'İncelemede' }).expect(200);
    assert.deepEqual(reviewing.body.data.counts, { İncelemede: 1 });
    assert.equal((await call('get', '/coordination/summary').expect(200)).body.data.reviewing, 1);

    const activity = (await call('get', '/coordination/activity').expect(200)).body.data.logs.map(log => log.action);
    for (const action of ['APPLICATION_STATUS', 'MESSAGE_SEND', 'GROUP_CREATE', 'VOLUNTEER_IMPORT', 'VOLUNTEER_DELETE']) assert.ok(activity.includes(action), action);
    assert.ok(!activity.includes('ROLE_CHANGE'), 'başkasının işlemi görünmemeli');
  } finally {
    for (const { id } of orgs) {
      await prisma.notification.deleteMany({ where: { organizationId: id } });
      await prisma.application.deleteMany({ where: { organizationId: id } });
      await prisma.volunteer.deleteMany({ where: { organizationId: id } });
      await prisma.organization.delete({ where: { id } });
    }
    await prisma.$disconnect();
    await redis.quit();
  }
});
