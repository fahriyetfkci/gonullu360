export const NOTIFICATION_TYPES = {
  EVENT_APPROACHING: 'EVENT_APPROACHING',
  EVENT_COMPLETED: 'EVENT_COMPLETED',
  FORM_SUBMISSION: 'FORM_SUBMISSION',
} as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[keyof typeof NOTIFICATION_TYPES];

export interface EventNotificationInput {
  date: Date;
  completed: boolean;
  status: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

const startOfDay = (value: Date) => {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  return date;
};

/**
 * Bir etkinliğin hangi bildirim türünü üretmesi gerektiğini belirler.
 * - Tamamlanmış veya günü geçmiş etkinlikler: EVENT_COMPLETED
 * - Bugün veya önümüzdeki `upcomingDays` gün içindeki etkinlikler: EVENT_APPROACHING
 * - Diğerleri: null (bildirim yok)
 */
export function resolveEventNotificationType(
  event: EventNotificationInput,
  now: Date = new Date(),
  upcomingDays = 7,
): NotificationType | null {
  if (event.status === 'CANCELLED' || event.status === 'ARCHIVED') return null;

  const today = startOfDay(now);
  const eventDay = startOfDay(event.date);

  if (event.completed || event.status === 'COMPLETED' || eventDay < today) {
    return NOTIFICATION_TYPES.EVENT_COMPLETED;
  }

  const upcomingLimit = new Date(today.getTime() + upcomingDays * DAY_MS);
  if (eventDay >= today && eventDay <= upcomingLimit) {
    return NOTIFICATION_TYPES.EVENT_APPROACHING;
  }

  return null;
}
