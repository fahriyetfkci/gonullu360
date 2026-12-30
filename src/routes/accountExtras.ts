import { ipKeyGenerator } from 'express-rate-limit';
import crypto from 'crypto';
import { Router, Response } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import prisma from '../db/prisma';
import { authMiddleware, AuthRequest, requireManager } from '../middleware/auth';
import { createRateLimiter } from '../middleware/operations';
import { rejectSupportToken } from '../middleware/superAdmin';
import { REFRESH_COOKIE } from '../security/csrf';
import { hashPassword, isStrongPassword, verifyPassword } from '../security/password';
import { writeAudit } from '../services/audit';

// /api/account altına eklenen hesap işlemleri: parola değiştirme ve bildirim tercihleri.
// (Mevcut /api/account rotalarına dokunmadan aynı önek altında çalışır.)
const router = Router();
router.use(authMiddleware, requireManager);

const hashToken = (token: string) => crypto.createHash('sha256').update(token).digest('hex');

// ---------------------------------------------------------------- Parola değiştirme
const passwordSchema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: z.string().min(1).max(200),
}).strict();

router.post(
  '/password',
  rejectSupportToken,
  createRateLimiter(15 * 60 * 1000, 5, req => `pw:${(req as AuthRequest).user?.id || ipKeyGenerator(req.ip || 'unknown')}`, 'rl:pwchange:'),
  async (req: AuthRequest, res: Response) => {
    const { currentPassword, newPassword } = passwordSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { id: req.user!.id }, select: { id: true, password: true, organizationId: true, isActive: true } });
    if (!user || !user.isActive) return res.status(404).json({ error: 'Kullanıcı bulunamadı' });
    if (!await verifyPassword(user.password, currentPassword)) {
      await writeAudit(req, 'PASSWORD_CHANGE_FAILED', user.id, user.organizationId);
      return res.status(400).json({ error: 'Mevcut parola hatalı.', code: 'WRONG_PASSWORD' });
    }
    if (!isStrongPassword(newPassword)) {
      return res.status(422).json({ error: 'Yeni parola en az 10 karakter olmalı; büyük harf, küçük harf, rakam ve özel karakter içermelidir.', code: 'WEAK_PASSWORD' });
    }
    if (await verifyPassword(user.password, newPassword)) return res.status(422).json({ error: 'Yeni parola mevcut parolayla aynı olamaz.', code: 'SAME_PASSWORD' });

    // Bu cihazdaki oturum açık kalır; diğer cihazlardaki oturumlar kapatılır.
    const currentRefresh = String(req.signedCookies?.[REFRESH_COOKIE] || '');
    const keepTokenHash = currentRefresh ? hashToken(currentRefresh) : null;
    await prisma.$transaction([
      prisma.user.update({ where: { id: user.id }, data: { password: await hashPassword(newPassword), failedLoginAttempts: 0, lockedUntil: null } }),
      prisma.refreshSession.updateMany({
        where: { userId: user.id, revokedAt: null, ...(keepTokenHash ? { tokenHash: { not: keepTokenHash } } : {}) },
        data: { revokedAt: new Date() },
      }),
    ]);
    await writeAudit(req, 'PASSWORD_CHANGED', user.id, user.organizationId);
    return res.json({ message: 'Parolanız güncellendi. Diğer cihazlardaki oturumlar kapatıldı.' });
  },
);

// ---------------------------------------------------------------- Bildirim tercihleri
export const NOTIFICATION_DEFAULTS = {
  eventCreated: true,
  eventReminder: false,
  taskAssigned: true,
  reportReady: true,
  dataRequestReviewed: false,
  systemUpdated: false,
  accountLogin: true,
  // Platform yöneticisine özel
  supportTicketOpened: true,
  subscriptionEnding: true,
};
type NotificationKey = keyof typeof NOTIFICATION_DEFAULTS;
const preferenceKeys = Object.keys(NOTIFICATION_DEFAULTS) as NotificationKey[];

const preferencesSchema = z.object(
  Object.fromEntries(preferenceKeys.map(key => [key, z.boolean().optional()])) as Record<NotificationKey, z.ZodOptional<z.ZodBoolean>>,
).strict();

function readPreferences(stored: Prisma.JsonValue | null) {
  const source = stored && typeof stored === 'object' && !Array.isArray(stored) ? stored as Record<string, unknown> : {};
  return Object.fromEntries(preferenceKeys.map(key => [key, typeof source[key] === 'boolean' ? source[key] : NOTIFICATION_DEFAULTS[key]])) as Record<NotificationKey, boolean>;
}

router.get('/notification-preferences', async (req: AuthRequest, res: Response) => {
  const user = await prisma.user.findUnique({ where: { id: req.user!.id }, select: { notificationPrefs: true } });
  if (!user) return res.status(404).json({ error: 'Kullanıcı bulunamadı' });
  return res.json({ preferences: readPreferences(user.notificationPrefs) });
});

router.put('/notification-preferences', async (req: AuthRequest, res: Response) => {
  const changes = preferencesSchema.parse(req.body);
  const user = await prisma.user.findUnique({ where: { id: req.user!.id }, select: { notificationPrefs: true } });
  if (!user) return res.status(404).json({ error: 'Kullanıcı bulunamadı' });
  const preferences = { ...readPreferences(user.notificationPrefs), ...changes };
  await prisma.user.update({ where: { id: req.user!.id }, data: { notificationPrefs: preferences } });
  return res.json({ preferences });
});

export default router;
