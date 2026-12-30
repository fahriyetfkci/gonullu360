import { randomInt } from 'crypto';
import { Prisma, Role, SubscriptionStatus, SupportTicketStatus } from '@prisma/client';
import prisma from '../db/prisma';
import { hashPassword } from '../security/password';
import { AppError, NotFoundError } from '../shared/errors';
import { REAL_ORGANIZATION } from './supportSandboxService';

// Süper admin paneli için veritabanı işlemleri.
// STK durumu üç değerden biridir: ACTIVE (aktif abonelik), TRIAL (deneme), SUSPENDED (askıda).
// Askıya alma, mevcut organizations.is_active alanıyla yapılır; böylece mevcut giriş kontrolü
// askıdaki STK kullanıcılarını otomatik olarak dışarıda tutar.

export type OrganizationStatus = 'ACTIVE' | 'TRIAL' | 'SUSPENDED';
const DAY = 24 * 60 * 60 * 1000;

const organizationInclude = {
  subscription: { include: { plan: { select: { id: true, name: true } } } },
  _count: { select: { users: true, volunteers: true } },
} satisfies Prisma.OrganizationInclude;

type OrganizationWithRelations = Prisma.OrganizationGetPayload<{ include: typeof organizationInclude }>;

function organizationStatus(org: { isActive: boolean; subscription: { status: SubscriptionStatus } | null }): OrganizationStatus {
  if (!org.isActive) return 'SUSPENDED';
  return org.subscription?.status === SubscriptionStatus.TRIAL ? 'TRIAL' : 'ACTIVE';
}

function toOrganizationDto(org: OrganizationWithRelations) {
  return {
    id: org.id,
    name: org.name,
    slug: org.slug,
    type: org.type,
    city: org.city,
    contactEmail: org.contactEmail,
    status: organizationStatus(org),
    createdAt: org.createdAt,
    volunteerCount: org._count.volunteers,
    userCount: org._count.users,
    subscription: org.subscription ? {
      planId: org.subscription.planId,
      planName: org.subscription.plan.name,
      status: org.subscription.status,
      startsAt: org.subscription.startsAt,
      endsAt: org.subscription.endsAt,
      price: org.subscription.price,
      period: org.subscription.period,
    } : null,
  };
}

// Türkçe karakterleri sadeleştirip panel adresinde kullanılabilir bir kısa ad üretir.
export function toSlug(value: string) {
  const map: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', i: 'i', ö: 'o', ş: 's', ü: 'u' };
  return value.toLocaleLowerCase('tr-TR')
    .replace(/[çğıiöşü]/g, ch => map[ch] || ch)
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
}

// Mevcut parola kuralını (en az 10 karakter; büyük, küçük harf, rakam ve özel karakter) karşılayan geçici parola.
export function generateTemporaryPassword() {
  const sets = ['ABCDEFGHJKLMNPRSTUVYZ', 'abcdefghijkmnprstuvyz', '23456789', '!@#$%*?'];
  const chars = sets.map(set => set[randomInt(set.length)]);
  const all = sets.join('');
  while (chars.length < 12) chars.push(all[randomInt(all.length)]);
  for (let i = chars.length - 1; i > 0; i--) { const j = randomInt(i + 1); [chars[i], chars[j]] = [chars[j], chars[i]]; }
  return chars.join('');
}

function invoiceNumber() {
  return `G360-${new Date().getFullYear()}-${randomInt(100000, 999999)}`;
}

// ---------------------------------------------------------------- Platform özeti
export async function getPlatformOverview() {
  const [organizations, plans, totalVolunteers, totalUsers, latestTickets, openTickets] = await Promise.all([
    prisma.organization.findMany({ where: REAL_ORGANIZATION, include: organizationInclude, orderBy: { createdAt: 'asc' } }),
    prisma.plan.findMany({ orderBy: [{ sortOrder: 'asc' }, { price: 'asc' }], select: { id: true, name: true } }),
    prisma.volunteer.count({ where: { organization: REAL_ORGANIZATION } }),
    prisma.user.count({ where: { organization: REAL_ORGANIZATION } }),
    prisma.supportTicket.findMany({ where: { organization: REAL_ORGANIZATION }, orderBy: { createdAt: 'desc' }, take: 5, include: { organization: { select: { name: true } } } }),
    prisma.supportTicket.count({ where: { status: SupportTicketStatus.OPEN, organization: REAL_ORGANIZATION } }),
  ]);

  const rows = organizations.map(toOrganizationDto);
  const now = Date.now();
  const renewals = rows
    .filter(org => org.status !== 'SUSPENDED' && org.subscription && new Date(org.subscription.endsAt).getTime() - now < 60 * DAY)
    .sort((a, b) => new Date(a.subscription!.endsAt).getTime() - new Date(b.subscription!.endsAt).getTime())
    .map(org => ({ id: org.id, name: org.name, planName: org.subscription!.planName, endsAt: org.subscription!.endsAt }));

  return {
    kpis: {
      organizations: rows.length,
      activeSubscriptions: rows.filter(org => org.status === 'ACTIVE' && org.subscription).length,
      trials: rows.filter(org => org.status === 'TRIAL').length,
      totalVolunteers,
      totalUsers,
      yearlyRevenue: rows.filter(org => org.status === 'ACTIVE').reduce((sum, org) => sum + (org.subscription?.price || 0), 0),
      openTickets,
    },
    volunteersByOrganization: rows.map(org => ({ id: org.id, name: org.name, value: org.volunteerCount })),
    planDistribution: plans.map(plan => ({ id: plan.id, name: plan.name, value: rows.filter(org => org.subscription?.planId === plan.id).length })),
    renewals,
    latestTickets: latestTickets.map(ticket => ({ id: ticket.id, subject: ticket.subject, status: ticket.status, organizationName: ticket.organization.name, createdAt: ticket.createdAt })),
  };
}

// ---------------------------------------------------------------- Bildirimler (üst bardaki zil)
// Kalıcı bildirim tablosu yerine, o anki durumdan hesaplanır: açık talepler, deneme süresindeki
// STK'lar ve 14 gün içinde biten abonelikler. Kimlikler duruma göre değiştiği için okundu bilgisi
// tarayıcıda tutulabilir (ör. talep kapanınca bildirim kendiliğinden kaybolur).
export async function getPlatformNotifications() {
  const soon = new Date(Date.now() + 14 * DAY);
  const [tickets, subscriptions] = await Promise.all([
    prisma.supportTicket.findMany({
      where: { status: SupportTicketStatus.OPEN, organization: REAL_ORGANIZATION }, orderBy: { createdAt: 'desc' }, take: 20,
      select: { id: true, subject: true, createdAt: true, organization: { select: { name: true } } },
    }),
    prisma.organizationSubscription.findMany({
      where: { organization: { isActive: true, ...REAL_ORGANIZATION }, OR: [{ status: SubscriptionStatus.TRIAL }, { endsAt: { lte: soon } }] },
      orderBy: { endsAt: 'asc' }, take: 20,
      select: { organizationId: true, status: true, endsAt: true, organization: { select: { name: true } } },
    }),
  ]);
  const items = [
    ...tickets.map(ticket => ({
      id: `ticket:${ticket.id}`, kind: 'ticket', tone: 'info', page: 'tickets', at: ticket.createdAt,
      text: `${ticket.organization.name}: ${ticket.subject}`,
    })),
    ...subscriptions.map(sub => {
      const expired = sub.endsAt.getTime() < Date.now();
      const label = sub.status === SubscriptionStatus.TRIAL ? 'deneme süresi' : 'aboneliği';
      return {
        id: `subscription:${sub.organizationId}:${sub.status}:${sub.endsAt.toISOString().slice(0, 10)}`,
        kind: 'subscription', tone: expired || sub.endsAt <= soon ? 'danger' : 'info', page: 'orgs', at: sub.endsAt,
        text: `${sub.organization.name} ${label} ${expired ? 'sona erdi' : `${sub.endsAt.toLocaleDateString('tr-TR')} tarihinde bitiyor`}`,
      };
    }),
  ];
  return items.sort((a, b) => b.at.getTime() - a.at.getTime());
}

// ---------------------------------------------------------------- STK yönetimi
export async function listOrganizations(search = '') {
  const term = search.trim();
  const organizations = await prisma.organization.findMany({
    where: { ...REAL_ORGANIZATION, ...(term ? { OR: [
      { name: { contains: term, mode: 'insensitive' } },
      { slug: { contains: term, mode: 'insensitive' } },
      { city: { contains: term, mode: 'insensitive' } },
    ] } : {}) },
    include: organizationInclude,
    orderBy: { createdAt: 'desc' },
  });
  return organizations.map(toOrganizationDto);
}

export interface CreateOrganizationInput {
  name: string; type?: string | null; city?: string | null; planId: string; trial: boolean;
  presidentName: string; presidentEmail: string;
}

export async function createOrganization(input: CreateOrganizationInput) {
  const slug = toSlug(input.name);
  if (!slug) throw new AppError(422, 'Kurum adından geçerli bir panel adresi üretilemedi.', 'VALIDATION_ERROR');
  if (await prisma.organization.count({ where: { slug } })) throw new AppError(409, 'Bu kurum adresi kullanımda.', 'SLUG_TAKEN');
  const plan = await prisma.plan.findUnique({ where: { id: input.planId } });
  if (!plan) throw new NotFoundError('Paket bulunamadı');

  const temporaryPassword = generateTemporaryPassword();
  const password = await hashPassword(temporaryPassword);
  const startsAt = new Date();
  const endsAt = new Date(startsAt.getTime() + (input.trial ? 14 : 365) * DAY);

  const organization = await prisma.$transaction(async tx => {
    const created = await tx.organization.create({
      data: {
        name: input.name.trim(), slug, type: input.type || null, city: input.city || null,
        contactEmail: input.presidentEmail,
        subscription: { create: {
          planId: plan.id,
          status: input.trial ? SubscriptionStatus.TRIAL : SubscriptionStatus.ACTIVE,
          startsAt, endsAt,
          price: input.trial ? 0 : plan.price,
          period: input.trial ? 'Deneme (14 gün)' : plan.period,
        } },
      },
    });
    await tx.user.create({
      data: {
        organizationId: created.id, name: input.presidentName.trim(), email: input.presidentEmail,
        password, role: Role.ADMIN, jobTitle: 'Genel Başkan', isVerified: true,
      },
    });
    return tx.organization.findUniqueOrThrow({ where: { id: created.id }, include: organizationInclude });
  });

  return { organization: toOrganizationDto(organization), temporaryPassword };
}

export interface UpdateOrganizationInput {
  name?: string; slug?: string; type?: string | null; city?: string | null; contactEmail?: string | null;
  status?: OrganizationStatus;
  subscription?: { planId: string; startsAt: string; endsAt: string; price: number; period: string };
  createInvoice?: boolean;
}

export async function updateOrganization(id: string, input: UpdateOrganizationInput, actorOrganizationId: string) {
  const current = await prisma.organization.findUnique({ where: { id }, include: { subscription: true } });
  if (!current) throw new NotFoundError('STK bulunamadı');
  if (input.status === 'SUSPENDED' && id === actorOrganizationId) throw new AppError(422, 'Kendi kurumunuzu askıya alamazsınız.', 'VALIDATION_ERROR');

  const slug = input.slug !== undefined ? toSlug(input.slug) : undefined;
  if (slug !== undefined) {
    if (!slug) throw new AppError(422, 'Panel adresi boş olamaz.', 'VALIDATION_ERROR');
    if (await prisma.organization.count({ where: { slug, id: { not: id } } })) throw new AppError(409, 'Bu kurum adresi kullanımda.', 'SLUG_TAKEN');
  }

  const sub = input.subscription;
  if (sub && !await prisma.plan.count({ where: { id: sub.planId } })) throw new NotFoundError('Paket bulunamadı');
  if (sub && new Date(sub.endsAt) <= new Date(sub.startsAt)) throw new AppError(422, 'Bitiş tarihi başlangıçtan sonra olmalıdır.', 'VALIDATION_ERROR');
  if (input.status && input.status !== 'SUSPENDED' && !sub && !current.subscription) throw new AppError(422, 'Durumu değiştirmek için önce bir paket seçin.', 'VALIDATION_ERROR');

  await prisma.$transaction(async tx => {
    await tx.organization.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(slug !== undefined ? { slug } : {}),
        ...(input.type !== undefined ? { type: input.type || null } : {}),
        ...(input.city !== undefined ? { city: input.city || null } : {}),
        ...(input.contactEmail !== undefined ? { contactEmail: input.contactEmail || null } : {}),
        ...(input.status ? { isActive: input.status !== 'SUSPENDED' } : {}),
      },
    });
    const subscriptionStatus = input.status === 'TRIAL' ? SubscriptionStatus.TRIAL
      : input.status === 'ACTIVE' ? SubscriptionStatus.ACTIVE
        : undefined;
    if (sub) {
      const data = {
        planId: sub.planId, startsAt: new Date(sub.startsAt), endsAt: new Date(sub.endsAt), price: sub.price, period: sub.period,
        ...(subscriptionStatus ? { status: subscriptionStatus } : {}),
      };
      await tx.organizationSubscription.upsert({ where: { organizationId: id }, create: { organizationId: id, ...data }, update: data });
    } else if (subscriptionStatus && current.subscription) {
      await tx.organizationSubscription.update({ where: { organizationId: id }, data: { status: subscriptionStatus } });
    }
    if (input.createInvoice && sub) {
      await tx.invoice.create({ data: { organizationId: id, number: invoiceNumber(), amount: sub.price, status: 'Ödendi' } });
    }
    // Askıya alınan STK'nın açık oturumları kapatılır.
    if (input.status === 'SUSPENDED') {
      await tx.refreshSession.updateMany({ where: { user: { organizationId: id }, revokedAt: null }, data: { revokedAt: new Date() } });
    }
  });

  const updated = await prisma.organization.findUniqueOrThrow({ where: { id }, include: organizationInclude });
  return toOrganizationDto(updated);
}

// Silme yalnızca içinde operasyon verisi olmayan STK'lar için yapılır; veri varsa askıya alma önerilir.
export async function deleteOrganization(id: string, actorOrganizationId: string) {
  if (id === actorOrganizationId) throw new AppError(422, 'Kendi kurumunuzu silemezsiniz.', 'VALIDATION_ERROR');
  const org = await prisma.organization.findUnique({
    where: { id },
    select: { id: true, name: true, _count: { select: { volunteers: true, events: true, forms: true, applications: true, dataUploads: true, sentMessages: true } } },
  });
  if (!org) throw new NotFoundError('STK bulunamadı');
  const usage = Object.values(org._count).reduce((sum, value) => sum + value, 0);
  if (usage > 0) throw new AppError(409, 'Bu STK\'ya ait gönüllü, etkinlik veya form kayıtları var. Veri kaybını önlemek için silmek yerine askıya alın.', 'ORGANIZATION_HAS_DATA');
  try {
    await prisma.$transaction(async tx => {
      await tx.user.deleteMany({ where: { organizationId: id } });
      await tx.organization.delete({ where: { id } });
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
      throw new AppError(409, 'Bu STK\'nın kullanıcılarına bağlı kayıtlar var. Silmek yerine askıya alın.', 'ORGANIZATION_HAS_DATA');
    }
    throw error;
  }
  return { id, name: org.name };
}

// ---------------------------------------------------------------- Kullanıcılar
const userSelect = {
  id: true, name: true, email: true, phone: true, jobTitle: true, role: true, isActive: true, isSuperAdmin: true,
  lastLoginAt: true, createdAt: true, organizationId: true,
  organization: { select: { id: true, name: true, slug: true } },
} satisfies Prisma.UserSelect;

export async function listAllUsers(search = '', organizationId = '') {
  const term = search.trim();
  return prisma.user.findMany({
    where: {
      organization: REAL_ORGANIZATION,
      ...(organizationId ? { organizationId } : {}),
      ...(term ? { OR: [
        { name: { contains: term, mode: 'insensitive' } },
        { email: { contains: term, mode: 'insensitive' } },
        { organization: { name: { contains: term, mode: 'insensitive' } } },
      ] } : {}),
    },
    select: userSelect,
    orderBy: [{ organization: { name: 'asc' } }, { role: 'asc' }, { name: 'asc' }],
    take: 500,
  });
}

export interface OrganizationUserInput { name: string; email: string; phone?: string | null; jobTitle?: string | null; role: Role }

export async function addOrganizationUser(organizationId: string, input: OrganizationUserInput) {
  if (!await prisma.organization.count({ where: { id: organizationId } })) throw new NotFoundError('STK bulunamadı');
  if (await prisma.user.count({ where: { organizationId, email: input.email } })) throw new AppError(409, 'Bu e-posta adresi bu STK\'da zaten kayıtlı.', 'EMAIL_TAKEN');
  const temporaryPassword = generateTemporaryPassword();
  const user = await prisma.user.create({
    data: {
      organizationId, name: input.name.trim(), email: input.email, phone: input.phone || null, jobTitle: input.jobTitle || null,
      role: input.role, password: await hashPassword(temporaryPassword), isVerified: true,
    },
    select: userSelect,
  });
  return { user, temporaryPassword };
}

export interface UpdateUserInput { name?: string; email?: string; phone?: string | null; jobTitle?: string | null; role?: Role; isActive?: boolean; resetPassword?: boolean }

export async function updateUser(id: string, input: UpdateUserInput) {
  const current = await prisma.user.findUnique({ where: { id }, select: { id: true, organizationId: true, isSuperAdmin: true } });
  if (!current) throw new NotFoundError('Kullanıcı bulunamadı');
  // Platform yöneticileri bu ekrandan düzenlenmez (kendini kilitleme ve yetki yükseltme riskine karşı).
  if (current.isSuperAdmin) throw new AppError(403, 'Platform yöneticileri bu ekrandan düzenlenemez.', 'FORBIDDEN');
  if (input.email && await prisma.user.count({ where: { organizationId: current.organizationId, email: input.email, id: { not: id } } })) {
    throw new AppError(409, 'Bu e-posta adresi bu STK\'da zaten kayıtlı.', 'EMAIL_TAKEN');
  }
  const temporaryPassword = input.resetPassword ? generateTemporaryPassword() : null;
  const user = await prisma.$transaction(async tx => {
    const updated = await tx.user.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.email !== undefined ? { email: input.email } : {}),
        ...(input.phone !== undefined ? { phone: input.phone || null } : {}),
        ...(input.jobTitle !== undefined ? { jobTitle: input.jobTitle || null } : {}),
        ...(input.role !== undefined ? { role: input.role } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(temporaryPassword ? { password: await hashPassword(temporaryPassword), failedLoginAttempts: 0, lockedUntil: null } : {}),
      },
      select: userSelect,
    });
    // Parola sıfırlanan ya da pasifleştirilen kullanıcının açık oturumları kapatılır.
    if (temporaryPassword || input.isActive === false) {
      await tx.refreshSession.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
    }
    return updated;
  });
  return { user, temporaryPassword };
}

// ---------------------------------------------------------------- Paketler ve abonelikler
export interface PlanInput { name: string; price: number; period: string; volunteerLimit: number; userLimit: number; smsQuota: number; features: string[]; sortOrder?: number }

export async function listPlans() {
  const plans = await prisma.plan.findMany({ orderBy: [{ sortOrder: 'asc' }, { price: 'asc' }], include: { _count: { select: { subscriptions: { where: { organization: REAL_ORGANIZATION } } } } } });
  return plans.map(({ _count, ...plan }) => ({ ...plan, organizationCount: _count.subscriptions }));
}

export async function savePlan(id: string | null, input: PlanInput) {
  const duplicate = await prisma.plan.count({ where: { name: input.name, ...(id ? { id: { not: id } } : {}) } });
  if (duplicate) throw new AppError(409, 'Bu adla bir paket zaten var.', 'PLAN_NAME_TAKEN');
  const data = { ...input, features: input.features.map(item => item.trim()).filter(Boolean) };
  if (!id) return prisma.plan.create({ data });
  if (!await prisma.plan.count({ where: { id } })) throw new NotFoundError('Paket bulunamadı');
  return prisma.plan.update({ where: { id }, data });
}

export async function deletePlan(id: string) {
  const plan = await prisma.plan.findUnique({ where: { id }, include: { _count: { select: { subscriptions: { where: { organization: REAL_ORGANIZATION } } } } } });
  if (!plan) throw new NotFoundError('Paket bulunamadı');
  if (plan._count.subscriptions) throw new AppError(409, 'Bu paketi kullanan STK var; önce STK\'ları başka pakete taşıyın.', 'PLAN_IN_USE');
  await prisma.organizationSubscription.deleteMany({ where: { planId: id, organization: { sandboxOfId: { not: null } } } });
  await prisma.plan.delete({ where: { id } });
  return { id };
}

export async function listSubscriptions() {
  const organizations = await prisma.organization.findMany({ where: REAL_ORGANIZATION, include: organizationInclude, orderBy: { name: 'asc' } });
  return organizations.map(toOrganizationDto).map(org => ({
    organizationId: org.id, organizationName: org.name, status: org.status,
    planName: org.subscription?.planName ?? null, period: org.subscription?.period ?? null,
    startsAt: org.subscription?.startsAt ?? null, endsAt: org.subscription?.endsAt ?? null, price: org.subscription?.price ?? 0,
  }));
}

// ---------------------------------------------------------------- Destek talepleri
const ticketInclude = {
  organization: { select: { id: true, name: true } },
  createdBy: { select: { id: true, name: true } },
  replies: { orderBy: { createdAt: 'asc' } },
} satisfies Prisma.SupportTicketInclude;

type TicketWithRelations = Prisma.SupportTicketGetPayload<{ include: typeof ticketInclude }>;

function toTicketDto(ticket: TicketWithRelations) {
  return {
    id: ticket.id, subject: ticket.subject, body: ticket.body, status: ticket.status,
    organizationId: ticket.organizationId, organizationName: ticket.organization.name,
    createdByName: ticket.createdBy?.name ?? 'Silinmiş kullanıcı',
    createdAt: ticket.createdAt, updatedAt: ticket.updatedAt,
    replies: ticket.replies.map(reply => ({ id: reply.id, authorName: reply.authorName, body: reply.body, createdAt: reply.createdAt })),
  };
}

export async function listTickets(status?: SupportTicketStatus) {
  const [tickets, grouped] = await Promise.all([
    prisma.supportTicket.findMany({ where: { ...(status ? { status } : {}), organization: REAL_ORGANIZATION }, include: ticketInclude, orderBy: { createdAt: 'desc' }, take: 300 }),
    prisma.supportTicket.groupBy({ by: ['status'], where: { organization: REAL_ORGANIZATION }, _count: { _all: true } }),
  ]);
  const counts = { OPEN: 0, ANSWERED: 0, CLOSED: 0, ALL: 0 };
  for (const row of grouped) { counts[row.status] = row._count._all; counts.ALL += row._count._all; }
  return { tickets: tickets.map(toTicketDto), counts };
}

export async function replyToTicket(id: string, body: string, author: { id: string; name: string }) {
  if (!await prisma.supportTicket.count({ where: { id } })) throw new NotFoundError('Destek talebi bulunamadı');
  await prisma.$transaction([
    prisma.supportTicketReply.create({ data: { ticketId: id, authorId: author.id, authorName: author.name, body: body.trim() } }),
    prisma.supportTicket.update({ where: { id }, data: { status: SupportTicketStatus.ANSWERED } }),
  ]);
  return toTicketDto(await prisma.supportTicket.findUniqueOrThrow({ where: { id }, include: ticketInclude }));
}

export async function setTicketStatus(id: string, status: SupportTicketStatus) {
  if (!await prisma.supportTicket.count({ where: { id } })) throw new NotFoundError('Destek talebi bulunamadı');
  await prisma.supportTicket.update({ where: { id }, data: { status } });
  return toTicketDto(await prisma.supportTicket.findUniqueOrThrow({ where: { id }, include: ticketInclude }));
}

// STK yöneticilerinin kendi taleplerini görmesi ve yeni talep açması.
export async function listOrganizationTickets(organizationId: string) {
  const tickets = await prisma.supportTicket.findMany({ where: { organizationId }, include: ticketInclude, orderBy: { createdAt: 'desc' }, take: 100 });
  return tickets.map(toTicketDto);
}

export async function createOrganizationTicket(organizationId: string, userId: string, subject: string, body: string) {
  const ticket = await prisma.supportTicket.create({
    data: { organizationId, createdById: userId, subject: subject.trim(), body: body.trim() },
    include: ticketInclude,
  });
  return toTicketDto(ticket);
}
