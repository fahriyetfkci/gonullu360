import { Prisma } from '@prisma/client';
import { Request, Router } from 'express';
import { prisma } from '../../database/prisma';
import { authorize, ROLE_MANAGER_ROLES } from '../../middleware/authorize';
import { asyncHandler } from '../../shared/asyncHandler';
import { ConflictError, NotFoundError, ValidationError } from '../../shared/errors';
import { sendSuccess } from '../../shared/response';
import { AuditAction, writeAuditLog } from '../auth/audit.service';
import { audienceInput, groupInput, importInput, importRow, memberInput, messageInput, reportQuery, roleInput } from './coordination.schema';
import { syncGroupCounts } from './group.service';
import { resolveAudience, sendMessage } from './message.service';
import { getReport } from './report.service';

export const coordinationRouter = Router();

function audit(req: Request, action: AuditAction, metadata: Prisma.InputJsonValue): Promise<void> {
  return writeAuditLog({ action, metadata, orgId: req.user!.orgId, userId: req.user!.id, ipAddress: req.ip ?? '', userAgent: req.headers['user-agent'] });
}
async function requireGroup(req: Request): Promise<{ id: string; name: string }> {
  const group = await prisma.eventGroup.findFirst({ where: { id: String(req.params.id), orgId: req.user!.orgId }, select: { id: true, name: true } });
  if (!group) throw new NotFoundError('Grup bulunamadı');
  return group;
}

// Anasayfadaki bekleyen işler ve menü sayacı
coordinationRouter.get('/summary', asyncHandler(async (req, res) => {
  const { orgId } = req.user!;
  const now = new Date();
  const upcomingWhere = { orgId, status: 'SCHEDULED' as const, startsAt: { gte: now } };
  const [newApplications, reviewing, upcomingCount, pastScheduled, upcoming] = await Promise.all([
    prisma.application.count({ where: { organizationId: orgId, status: 'İşlem Bekliyor' } }),
    prisma.application.count({ where: { organizationId: orgId, status: 'İncelemede' } }),
    prisma.event.count({ where: upcomingWhere }),
    prisma.event.count({ where: { orgId, status: 'SCHEDULED', endsAt: { lt: now } } }),
    prisma.event.findMany({ where: upcomingWhere, orderBy: { startsAt: 'asc' }, take: 5, select: { id: true, name: true, startsAt: true, address: true, type: true, capacity: true, _count: { select: { participants: true } } } }),
  ]);
  sendSuccess(res, { newApplications, reviewing, upcomingCount, pastScheduled, upcoming: upcoming.map(({ _count, ...event }) => ({ ...event, participants: _count.participants })) });
}));

coordinationRouter.get('/report', asyncHandler(async (req, res) => {
  sendSuccess(res, await getReport(req.user!.orgId, reportQuery.parse(req.query)));
}));

coordinationRouter.get('/groups', asyncHandler(async (req, res) => {
  const groups = await prisma.eventGroup.findMany({
    where: { orgId: req.user!.orgId }, orderBy: { name: 'asc' },
    select: { id: true, name: true, color: true, _count: { select: { members: true, events: true } } },
  });
  sendSuccess(res, groups.map(({ _count, ...group }) => ({ ...group, memberCount: _count.members, eventCount: _count.events })));
}));
coordinationRouter.post('/groups', asyncHandler(async (req, res) => {
  const input = groupInput.parse(req.body);
  try {
    const group = await prisma.eventGroup.create({ data: { ...input, orgId: req.user!.orgId }, select: { id: true, name: true, color: true } });
    await audit(req, 'GROUP_CREATE', { name: group.name });
    sendSuccess(res, group, 201);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw new ConflictError('Bu isimde bir grup zaten var');
    throw error;
  }
}));
coordinationRouter.delete('/groups/:id', asyncHandler(async (req, res) => {
  const group = await requireGroup(req);
  if (await prisma.eventGroupAssignment.count({ where: { groupId: group.id } })) throw new ConflictError('Bu grup etkinliklerde kullanılıyor; silinemez');
  await prisma.eventGroup.delete({ where: { id: group.id } });
  await audit(req, 'GROUP_DELETE', { name: group.name });
  sendSuccess(res, { id: group.id });
}));
coordinationRouter.get('/groups/:id/members', asyncHandler(async (req, res) => {
  const group = await requireGroup(req);
  const members = await prisma.volunteerGroupMember.findMany({
    where: { groupId: group.id }, orderBy: { volunteer: { name: 'asc' } },
    select: { volunteer: { select: { id: true, name: true, city: true, education: true, age: true, active: true } } },
  });
  sendSuccess(res, members.map(member => member.volunteer));
}));
coordinationRouter.post('/groups/:id/members', asyncHandler(async (req, res) => {
  const group = await requireGroup(req);
  const ids = [...new Set(memberInput.parse(req.body).volunteerIds)];
  const { orgId } = req.user!;
  if (await prisma.volunteer.count({ where: { id: { in: ids }, organizationId: orgId } }) !== ids.length) throw new NotFoundError('Gönüllü bulunamadı');
  const added = await prisma.$transaction(async tx => {
    const result = await tx.volunteerGroupMember.createMany({ data: ids.map(volunteerId => ({ groupId: group.id, volunteerId })), skipDuplicates: true });
    await syncGroupCounts(tx, orgId);
    return result.count;
  });
  await audit(req, 'GROUP_MEMBERS_ADD', { name: group.name, count: added });
  sendSuccess(res, { added }, 201);
}));
coordinationRouter.delete('/groups/:id/members/:volunteerId', asyncHandler(async (req, res) => {
  const group = await requireGroup(req);
  const volunteerId = Number(req.params.volunteerId);
  if (!Number.isInteger(volunteerId)) throw new ValidationError('Geçersiz gönüllü numarası');
  await prisma.$transaction(async tx => {
    const removed = await tx.volunteerGroupMember.deleteMany({ where: { groupId: group.id, volunteerId } });
    if (!removed.count) throw new NotFoundError('Gönüllü bu grupta değil');
    await syncGroupCounts(tx, req.user!.orgId);
  });
  await audit(req, 'GROUP_MEMBER_REMOVE', { name: group.name, volunteerId });
  sendSuccess(res, { volunteerId });
}));

coordinationRouter.get('/messages', asyncHandler(async (req, res) => {
  sendSuccess(res, await prisma.message.findMany({
    where: { organizationId: req.user!.orgId }, orderBy: { createdAt: 'desc' }, take: 100,
    include: { sender: { select: { name: true } } },
  }));
}));
coordinationRouter.post('/messages/preview', asyncHandler(async (req, res) => {
  const { label, recipients, withoutEmail } = await resolveAudience(req.user!.orgId, audienceInput.parse(req.body.audience));
  sendSuccess(res, { label, recipientCount: recipients.length, withoutEmail, sample: recipients[0] ? { name: recipients[0].name, city: recipients[0].city } : null });
}));
coordinationRouter.post('/messages', asyncHandler(async (req, res) => {
  const result = await sendMessage(req.user!.orgId, req.user!.id, messageInput.parse(req.body));
  await audit(req, 'MESSAGE_SEND', { name: result.audience, count: result.recipientCount });
  sendSuccess(res, result, 202);
}));

coordinationRouter.post('/volunteers/import', asyncHandler(async (req, res) => {
  const { rows } = importInput.parse(req.body);
  const { orgId } = req.user!;
  const errors: Array<{ row: number; fields: string[] }> = [];
  const valid = rows.flatMap((row, index) => {
    const result = importRow.safeParse(row);
    if (result.success) return [result.data];
    errors.push({ row: index + 1, fields: [...new Set(result.error.issues.map(issue => String(issue.path[0] ?? 'row')))] });
    return [];
  });
  const digits = (phone: string | null | undefined): string => (phone ?? '').replace(/\D/g, '').slice(-10);
  const existing = await prisma.volunteerProfile.findMany({ where: { volunteer: { organizationId: orgId } }, select: { email: true, phone: true } });
  const emails = new Set(existing.map(item => item.email?.toLowerCase()).filter(Boolean));
  const phones = new Set(existing.map(item => digits(item.phone)).filter(Boolean));
  const accepted = valid.filter(item => {
    const phone = digits(item.phone);
    if ((item.email && emails.has(item.email)) || (phone && phones.has(phone))) return false;
    if (item.email) emails.add(item.email);
    if (phone) phones.add(phone);
    return true;
  });
  await prisma.$transaction(async tx => {
    for (const { phone, email, ...volunteer } of accepted) {
      const created = await tx.volunteer.create({ data: { ...volunteer, organizationId: orgId } });
      await tx.volunteerProfile.create({ data: { volunteerId: created.id, volunteerCode: `#${String(created.id).padStart(5, '0')}`, phone, email } });
    }
  }, { timeout: 30000 });
  if (accepted.length) await audit(req, 'VOLUNTEER_IMPORT', { count: accepted.length });
  sendSuccess(res, { created: accepted.length, duplicates: valid.length - accepted.length, errors }, 201);
}));

coordinationRouter.get('/users', asyncHandler(async (req, res) => {
  sendSuccess(res, await prisma.user.findMany({
    where: { orgId: req.user!.orgId }, orderBy: [{ role: 'asc' }, { name: 'asc' }],
    select: { id: true, name: true, email: true, role: true, jobTitle: true, isActive: true, isVerified: true, lastLoginAt: true },
  }));
}));
coordinationRouter.patch('/users/:id/role', authorize(...ROLE_MANAGER_ROLES), asyncHandler(async (req, res) => {
  const id = String(req.params.id), { role } = roleInput.parse(req.body);
  if (id === req.user!.id) throw new ValidationError('Kendi rolünüzü değiştiremezsiniz');
  const user = await prisma.user.findFirst({ where: { id, orgId: req.user!.orgId }, select: { name: true, role: true } });
  if (!user) throw new NotFoundError('Kullanıcı bulunamadı');
  if (user.role !== role) {
    // Rol access token içinde taşınır; yenileme oturumları kapatılır, eski token en geç süresi dolunca düşer.
    await prisma.$transaction([
      prisma.user.update({ where: { id }, data: { role } }),
      prisma.refreshSession.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } }),
    ]);
    await audit(req, 'ROLE_CHANGE', { name: user.name, from: user.role, to: role });
  }
  sendSuccess(res, { id, role });
}));

// Yalnızca oturumdaki kullanıcının kendi işlemleri
coordinationRouter.get('/activity', asyncHandler(async (req, res) => {
  const userId = req.user!.id;
  const [logs, sessions, user] = await Promise.all([
    prisma.auditLog.findMany({ where: { userId, action: { not: 'TOKEN_REFRESH' } }, orderBy: { createdAt: 'desc' }, take: 200, select: { id: true, action: true, metadata: true, ipAddress: true, createdAt: true } }),
    prisma.refreshSession.findMany({ where: { userId, revokedAt: null, expiresAt: { gt: new Date() } }, orderBy: { createdAt: 'desc' }, take: 20, select: { id: true, userAgent: true, ipAddress: true, createdAt: true } }),
    prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { lastLoginAt: true, isVerified: true } }),
  ]);
  sendSuccess(res, { logs, sessions, ...user });
}));
