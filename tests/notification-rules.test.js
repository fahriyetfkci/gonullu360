const { test } = require('node:test');
const assert = require('node:assert/strict');
const { NOTIFICATION_TYPES, resolveEventNotificationType } = require('../dist/db/notificationRules');

const now = new Date('2026-12-04T10:00:00.000Z');
const day = (offset) => new Date(now.getTime() + offset * 24 * 60 * 60 * 1000);

test('yaklaşan etkinlik için EVENT_APPROACHING döner', () => {
  assert.equal(
    resolveEventNotificationType({ date: day(3), completed: false, status: 'SCHEDULED' }, now),
    NOTIFICATION_TYPES.EVENT_APPROACHING,
  );
});

test('tamamlanmış veya günü geçmiş etkinlik için EVENT_COMPLETED döner', () => {
  assert.equal(
    resolveEventNotificationType({ date: day(-1), completed: false, status: 'SCHEDULED' }, now),
    NOTIFICATION_TYPES.EVENT_COMPLETED,
  );
  assert.equal(
    resolveEventNotificationType({ date: day(1), completed: true, status: 'SCHEDULED' }, now),
    NOTIFICATION_TYPES.EVENT_COMPLETED,
  );
});

test('iptal/arşiv ve uzak etkinlikler için bildirim üretmez', () => {
  assert.equal(resolveEventNotificationType({ date: day(2), completed: false, status: 'CANCELLED' }, now), null);
  assert.equal(resolveEventNotificationType({ date: day(2), completed: false, status: 'ARCHIVED' }, now), null);
  assert.equal(resolveEventNotificationType({ date: day(30), completed: false, status: 'SCHEDULED' }, now), null);
});
