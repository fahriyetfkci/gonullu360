import { Response } from 'express';
import { Role, SupportTicketStatus } from '@prisma/client';
import { z } from 'zod';
import prisma from '../db/prisma';
import { AuthRequest } from '../middleware/auth';
import { isSuperAdminUser, isSupportToken, superAdminId, supportClaims } from '../middleware/superAdmin';
import { writeAudit } from '../services/audit';
import * as platform from '../services/platformService';
import { REAL_ORGANIZATION } from '../services/supportSandboxService';
import * as supportSessions from '../services/supportSessionService';

// Süper admin (platform yöneticisi) paneli uç noktaları.
const param = (value: string | string[]) => (Array.isArray(value) ? value[0] : value);
const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();
const email = z.string().trim().email().max(254).toLowerCase();
const isoDate = z.string().refine(value => !Number.isNaN(Date.parse(value)), 'Geçerli bir tarih girin.');

const createOrganizationSchema = z.object({
  name: z.string().trim().min(2).max(160),
  type: optionalText(80),
  city: optionalText(80),
  planId: z.string().min(1),
  trial: z.boolean().default(true),
  presidentName: z.string().trim().min(2).max(120),
  presidentEmail: email,
}).strict();

const updateOrganizationSchema = z.object({
  name: z.string().trim().min(2).max(160).optional(),
  slug: z.string().trim().min(2).max(60).optional(),
  type: optionalText(80),
  city: optionalText(80),
  contactEmail: z.union([z.literal(''), email]).nullable().optional(),
  status: z.enum(['ACTIVE', 'TRIAL', 'SUSPENDED']).optional(),
  subscription: z.object({
    planId: z.string().min(1),
    startsAt: isoDate,
    endsAt: isoDate,
    price: z.coerce.number().int().min(0).max(10_000_000),
    period: z.string().trim().min(1).max(60),
  }).optional(),
  createInvoice: z.boolean().optional(),
}).strict();

const userSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email,
  phone: optionalText(40),
  jobTitle: optionalText(120),
  role: z.nativeEnum(Role).default(Role.ADMIN),
}).strict();

const updateUserSchema = userSchema.partial().extend({
  isActive: z.boolean().optional(),
  resetPassword: z.boolean().optional(),
}).strict();

const planSchema = z.object({
  name: z.string().trim().min(2).max(80),
  price: z.coerce.number().int().min(0).max(10_000_000),
  period: z.enum(['Yıllık', 'Aylık']),
  volunteerLimit: z.coerce.number().int().min(0),
  userLimit: z.coerce.number().int().min(0),
  smsQuota: z.coerce.number().int().min(0),
  features: z.array(z.string().max(200)).max(40).default([]),
  sortOrder: z.coerce.number().int().min(0).optional(),
}).strict();

const ticketStatus = z.nativeEnum(SupportTicketStatus);
const replySchema = z.object({ body: z.string().trim().min(1).max(5000) }).strict();
const statusSchema = z.object({ status: ticketStatus }).strict();

const actor = (req: AuthRequest) => req.user!;

// Menüyü belirlemek için: giriş yapan kişi platform yöneticisi mi?
export async function access(req: AuthRequest, res: Response) {
  const claims = supportClaims(req);
  return res.json({
    isSuperAdmin: await isSuperAdminUser(superAdminId(req)),
    supportMode: isSupportToken(req) ? { sessionId: claims.supportSessionId, organizationId: claims.supportOrganizationId } : null,
  });
}

export async function notifications(_req: AuthRequest, res: Response) {
  return res.json({ notifications: await platform.getPlatformNotifications() });
}

export async function overview(_req: AuthRequest, res: Response) {
  return res.json(await platform.getPlatformOverview());
}

export async function listOrganizations(req: AuthRequest, res: Response) {
  return res.json({ organizations: await platform.listOrganizations(String(req.query.search || '')) });
}

export async function createOrganization(req: AuthRequest, res: Response) {
  const data = createOrganizationSchema.parse(req.body);
  const result = await platform.createOrganization(data);
  await writeAudit(req, 'PLATFORM_ORGANIZATION_CREATED', actor(req).id, actor(req).organizationId, { organizationId: result.organization.id, name: result.organization.name });
  return res.status(201).json(result);
}

export async function updateOrganization(req: AuthRequest, res: Response) {
  const id = param(req.params.id);
  const data = updateOrganizationSchema.parse(req.body);
  const organization = await platform.updateOrganization(id, data, actor(req).organizationId);
  await writeAudit(req, 'PLATFORM_ORGANIZATION_UPDATED', actor(req).id, actor(req).organizationId, { organizationId: id, status: data.status ?? null, planId: data.subscription?.planId ?? null });
  return res.json({ organization });
}

export async function deleteOrganization(req: AuthRequest, res: Response) {
  const result = await platform.deleteOrganization(param(req.params.id), actor(req).organizationId);
  await writeAudit(req, 'PLATFORM_ORGANIZATION_DELETED', actor(req).id, actor(req).organizationId, result);
  return res.json({ message: 'STK silindi', ...result });
}

export async function addOrganizationUser(req: AuthRequest, res: Response) {
  const organizationId = param(req.params.id);
  const result = await platform.addOrganizationUser(organizationId, userSchema.parse(req.body));
  await writeAudit(req, 'PLATFORM_USER_CREATED', actor(req).id, actor(req).organizationId, { organizationId, userId: result.user.id });
  return res.status(201).json(result);
}

export async function listUsers(req: AuthRequest, res: Response) {
  const users = await platform.listAllUsers(String(req.query.search || ''), String(req.query.organizationId || ''));
  const organizations = await prisma.organization.findMany({ where: REAL_ORGANIZATION, select: { id: true, name: true }, orderBy: { name: 'asc' } });
  return res.json({ users, organizations });
}

export async function updateUser(req: AuthRequest, res: Response) {
  const id = param(req.params.id);
  const data = updateUserSchema.parse(req.body);
  const result = await platform.updateUser(id, data);
  await writeAudit(req, data.resetPassword ? 'PLATFORM_USER_PASSWORD_RESET' : 'PLATFORM_USER_UPDATED', actor(req).id, actor(req).organizationId, { userId: id, isActive: data.isActive ?? null });
  return res.json(result);
}

export async function listPlans(_req: AuthRequest, res: Response) {
  return res.json({ plans: await platform.listPlans() });
}

export async function createPlan(req: AuthRequest, res: Response) {
  const plan = await platform.savePlan(null, planSchema.parse(req.body));
  await writeAudit(req, 'PLATFORM_PLAN_CREATED', actor(req).id, actor(req).organizationId, { planId: plan.id, name: plan.name });
  return res.status(201).json({ plan });
}

export async function updatePlan(req: AuthRequest, res: Response) {
  const plan = await platform.savePlan(param(req.params.id), planSchema.parse(req.body));
  await writeAudit(req, 'PLATFORM_PLAN_UPDATED', actor(req).id, actor(req).organizationId, { planId: plan.id, name: plan.name });
  return res.json({ plan });
}

export async function deletePlan(req: AuthRequest, res: Response) {
  const result = await platform.deletePlan(param(req.params.id));
  await writeAudit(req, 'PLATFORM_PLAN_DELETED', actor(req).id, actor(req).organizationId, result);
  return res.json({ message: 'Paket silindi', ...result });
}

export async function listSubscriptions(_req: AuthRequest, res: Response) {
  return res.json({ subscriptions: await platform.listSubscriptions() });
}

export async function listTickets(req: AuthRequest, res: Response) {
  const raw = String(req.query.status || '');
  const status = raw ? ticketStatus.parse(raw) : undefined;
  return res.json(await platform.listTickets(status));
}

export async function replyToTicket(req: AuthRequest, res: Response) {
  const id = param(req.params.id);
  const { body } = replySchema.parse(req.body);
  const ticket = await platform.replyToTicket(id, body, { id: actor(req).id, name: 'Gönüllü360 Destek' });
  await writeAudit(req, 'PLATFORM_TICKET_REPLIED', actor(req).id, actor(req).organizationId, { ticketId: id });
  return res.json({ ticket });
}

export async function updateTicketStatus(req: AuthRequest, res: Response) {
  const id = param(req.params.id);
  const { status } = statusSchema.parse(req.body);
  const ticket = await platform.setTicketStatus(id, status);
  await writeAudit(req, 'PLATFORM_TICKET_STATUS_CHANGED', actor(req).id, actor(req).organizationId, { ticketId: id, status });
  return res.json({ ticket });
}

// ---------------------------------------------------------------- Destek modu
export async function listSupportAccounts(req: AuthRequest, res: Response) {
  return res.json(await supportSessions.listSupportAccounts(param(req.params.id)));
}

export async function startSupportSession(req: AuthRequest, res: Response) {
  const organizationId = param(req.params.id);
  const { userId } = z.object({ userId: z.string().min(1).max(100) }).strict().parse(req.body);
  const session = await supportSessions.startSupportSession(actor(req).id, organizationId, userId, req);
  await writeAudit(req, 'PLATFORM_SUPPORT_SESSION_STARTED', actor(req).id, organizationId, { supportSessionId: session.sessionId, targetUserId: userId, homeOrganizationId: actor(req).organizationId });
  return res.status(201).json(session);
}

export async function renewSupportSession(req: AuthRequest, res: Response) {
  return res.json(await supportSessions.renewSupportSession(superAdminId(req), supportClaims(req).supportSessionId!));
}

export async function endSupportSession(req: AuthRequest, res: Response) {
  const sessionId = supportClaims(req).supportSessionId!;
  await supportSessions.endSupportSession(superAdminId(req), sessionId);
  await writeAudit(req, 'PLATFORM_SUPPORT_SESSION_ENDED', actor(req).id, actor(req).organizationId, { supportSessionId: sessionId });
  return res.json({ message: 'Destek modundan çıkıldı' });
}

export async function listSupportSessions(req: AuthRequest, res: Response) {
  return res.json({ sessions: await supportSessions.listSupportSessions(String(req.query.organizationId || '') || undefined) });
}
