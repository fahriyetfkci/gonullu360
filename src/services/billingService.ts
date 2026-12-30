import { SupportTicketStatus } from '@prisma/client';
import prisma from '../db/prisma';
import { AppError, NotFoundError } from '../shared/errors';
import { createOrganizationTicket } from './platformService';

// STK yöneticisinin "Abonelik ve ödeme" ekranı. Her sorgu yalnızca kendi kurumuna (organizationId) bakar.

const yearStart = () => new Date(new Date().getFullYear(), 0, 1);

export async function getOrganizationBilling(organizationId: string) {
  const organization = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: {
      id: true, name: true, slug: true, isActive: true,
      subscription: { include: { plan: true } },
      invoices: { orderBy: { issuedAt: 'desc' }, take: 50, select: { id: true, number: true, issuedAt: true, amount: true, status: true } },
    },
  });
  if (!organization) throw new NotFoundError('Kurum bulunamadı');

  const [volunteers, users, sms, plans, pendingRequests] = await Promise.all([
    prisma.volunteer.count({ where: { organizationId } }),
    prisma.user.count({ where: { organizationId } }),
    prisma.sentMessage.aggregate({ where: { organizationId, createdAt: { gte: yearStart() } }, _sum: { smsCount: true } }),
    prisma.plan.findMany({ orderBy: [{ sortOrder: 'asc' }, { price: 'asc' }] }),
    prisma.supportTicket.findMany({
      where: { organizationId, status: { not: SupportTicketStatus.CLOSED }, subject: { startsWith: 'Paket değişikliği talebi:' } },
      select: { subject: true },
    }),
  ]);

  const sub = organization.subscription;
  return {
    organization: { id: organization.id, name: organization.name, slug: organization.slug },
    subscription: sub ? {
      planId: sub.planId, planName: sub.plan.name, status: sub.status, startsAt: sub.startsAt, endsAt: sub.endsAt, price: sub.price, period: sub.period,
    } : null,
    usage: {
      volunteers: { used: volunteers, limit: sub?.plan.volunteerLimit ?? 0 },
      users: { used: users, limit: sub?.plan.userLimit ?? 0 },
      sms: { used: sms._sum.smsCount ?? 0, limit: sub?.plan.smsQuota ?? 0 },
    },
    plans: plans.map(plan => ({
      id: plan.id, name: plan.name, price: plan.price, period: plan.period, features: plan.features,
      volunteerLimit: plan.volunteerLimit, userLimit: plan.userLimit, smsQuota: plan.smsQuota,
      requested: pendingRequests.some(ticket => ticket.subject === `Paket değişikliği talebi: ${plan.name}`),
    })),
    invoices: organization.invoices,
  };
}

// Paket değişikliği doğrudan yapılmaz; Gönüllü360 ekibine destek talebi olarak iletilir.
export async function requestPlanChange(organizationId: string, userId: string, planId: string) {
  const [organization, plan] = await Promise.all([
    prisma.organization.findUnique({ where: { id: organizationId }, select: { name: true, subscription: { select: { planId: true } } } }),
    prisma.plan.findUnique({ where: { id: planId } }),
  ]);
  if (!organization) throw new NotFoundError('Kurum bulunamadı');
  if (!plan) throw new NotFoundError('Paket bulunamadı');
  if (organization.subscription?.planId === plan.id) throw new AppError(422, 'Bu paket zaten kullandığınız paket.', 'VALIDATION_ERROR');
  const subject = `Paket değişikliği talebi: ${plan.name}`;
  const pending = await prisma.supportTicket.count({ where: { organizationId, subject, status: { not: SupportTicketStatus.CLOSED } } });
  if (pending) throw new AppError(409, 'Bu paket için açık bir talebiniz zaten var.', 'DUPLICATE_REQUEST');
  return createOrganizationTicket(organizationId, userId, subject, `${organization.name} için ${plan.name} paketine geçiş talep ediyoruz.`);
}
