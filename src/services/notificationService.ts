import { Role } from '@prisma/client';
import prisma from '../db/prisma';
import { NOTIFICATION_TYPES, NotificationType, resolveEventNotificationType } from '../db/notificationRules';

export interface NotificationScope {
  role: Role;
  provinceId?: number | null;
}

/**
 * Bildirim sahipliği + il izolasyonu.
 * IL_SORUMLUSU yalnızca kendi ilindeki etkinlik bildirimlerini görür; form ve
 * diğer yönetici bildirimleri IL kapsamına girmez.
 */
const ownerWhere = async (userId: string, organizationId: string, scope?: NotificationScope) => {
  if (scope?.role !== Role.IL_SORUMLUSU) return { userId, organizationId };
  const provinceId = scope.provinceId ?? null;
  if (!provinceId) {
    // İl ataması yoksa yalnızca etkinliğe bağlı olmayan genel bildirimler görülebilir.
    return { userId, organizationId, formId: null, eventId: null };
  }
  const events = await prisma.event.findMany({
    where: { organizationId, provinceId },
    select: { id: true },
  });
  const eventIds = events.map(event => event.id);
  return {
    userId,
    organizationId,
    formId: null,
    OR: [
      { eventId: null },
      ...(eventIds.length ? [{ eventId: { in: eventIds } }] : []),
    ],
  };
};
const DAY_MS = 24 * 60 * 60 * 1000;
const EVENT_SYNC_WINDOW_DAYS = 7;

interface NotifyOptions {
  type: NotificationType;
  message: string;
  eventId?: number | null;
  formId?: number | null;
  provinceId?: number | null;
  preferredUserId?: string | null;
}

/**
 * Etkinlik/form sahibi yöneticiyi seçer; yoksa organizasyondaki tüm
 * yöneticilere ulaşır.
 */
async function resolveManagerRecipients(organizationId: string, preferredUserId?: string | null) {
  if (preferredUserId) {
    const preferred = await prisma.user.findFirst({
      where: { id: preferredUserId, organizationId, role: 'ADMIN' },
      select: { id: true },
    });
    if (preferred) return [preferred.id];
  }

  const admins = await prisma.user.findMany({
    where: { organizationId, role: 'ADMIN' },
    select: { id: true },
  });
  return admins.map(admin => admin.id);
}

/**
 * Etkinlik bildirimlerinde organizasyon yöneticilerine ek olarak etkinliğin
 * ilindeki aktif IL_SORUMLUSU kullanıcıları da hedeflenir.
 */
async function resolveEventRecipients(organizationId: string, provinceId: number | null | undefined, preferredUserId: string | null | undefined) {
  const adminRecipients = await resolveManagerRecipients(organizationId, preferredUserId);
  if (!provinceId) return adminRecipients;

  const provinceManagers = await prisma.user.findMany({
    where: { organizationId, role: Role.IL_SORUMLUSU, provinceId, isActive: true },
    select: { id: true },
  });
  return [...new Set([...adminRecipients, ...provinceManagers.map(user => user.id)])];
}

/** İlgili yöneticiye(lere) bildirim oluşturur. */
export async function notifyManagers(organizationId: string, options: NotifyOptions) {
  const { type, message, eventId = null, formId = null, provinceId = null, preferredUserId = null } = options;
  const recipients = eventId !== null
    ? await resolveEventRecipients(organizationId, provinceId, preferredUserId)
    : await resolveManagerRecipients(organizationId, preferredUserId);
  if (!recipients.length) return { count: 0 };

  const data = recipients.map(userId => ({
    organizationId,
    userId,
    message,
    type,
    eventId,
    formId,
  }));

  // Etkinlik bildirimleri benzersizlik kısıtı ile tekilleştirilir.
  if (eventId !== null) {
    return prisma.notification.createMany({ data, skipDuplicates: true });
  }
  return prisma.notification.createMany({ data });
}

/**
 * Yaklaşan ve yeni tamamlanan etkinlikler için bildirimleri üretir.
 * Benzersizlik kısıtı sayesinde tekrar çağrılması mükerrer kayıt oluşturmaz.
 */
async function syncEventNotifications(organizationId: string) {
  const now = new Date();
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const windowStart = new Date(today.getTime() - EVENT_SYNC_WINDOW_DAYS * DAY_MS);
  const windowEnd = new Date(today.getTime() + EVENT_SYNC_WINDOW_DAYS * DAY_MS);

  const events = await prisma.event.findMany({
    where: { organizationId, date: { gte: windowStart, lte: windowEnd } },
    select: { id: true, name: true, date: true, completed: true, status: true, createdById: true, provinceId: true },
  });

  for (const event of events) {
    const type = resolveEventNotificationType(event, now);
    if (!type) continue;

    const message = type === NOTIFICATION_TYPES.EVENT_COMPLETED
      ? `"${event.name}" etkinliği tamamlandı.`
      : `"${event.name}" etkinliği yaklaşıyor.`;

    await notifyManagers(organizationId, {
      type,
      message,
      eventId: event.id,
      provinceId: event.provinceId,
      preferredUserId: event.createdById,
    });
  }
}

export async function listNotifications(userId: string, organizationId: string, page: number, limit: number, scope?: NotificationScope) {
  await syncEventNotifications(organizationId);

  const where = await ownerWhere(userId, organizationId, scope);
  const [items, total, unreadCount] = await Promise.all([
    prisma.notification.findMany({ where, orderBy: { id: 'desc' }, skip: (page - 1) * limit, take: limit }),
    prisma.notification.count({ where }), prisma.notification.count({ where: { ...where, read: false } }),
  ]);
  return { items, total, unreadCount };
}

export async function createNotification(
  userId: string,
  organizationId: string,
  message: string,
  meta: { type?: NotificationType; eventId?: number | null; formId?: number | null } = {},
) {
  return prisma.notification.create({
    data: {
      userId,
      organizationId,
      message,
      type: meta.type ?? 'GENERAL',
      eventId: meta.eventId ?? null,
      formId: meta.formId ?? null,
    },
  });
}

export async function markAllNotificationsRead(userId: string, organizationId: string, scope?: NotificationScope) { return prisma.notification.updateMany({ where: await ownerWhere(userId, organizationId, scope), data: { read: true } }); }
export async function markNotificationRead(id: number, userId: string, organizationId: string, scope?: NotificationScope) { const item = await prisma.notification.findFirst({ where: { id, ...(await ownerWhere(userId, organizationId, scope)) } }); if (!item) return null; return prisma.notification.update({ where: { id }, data: { read: true } }); }
export async function deleteNotification(id: number, userId: string, organizationId: string, scope?: NotificationScope) { const item = await prisma.notification.findFirst({ where: { id, ...(await ownerWhere(userId, organizationId, scope)) } }); if (!item) return false; await prisma.notification.delete({ where: { id } }); return true; }
