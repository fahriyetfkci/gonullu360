import { Router, Response } from 'express';
import { ipKeyGenerator } from 'express-rate-limit';
import { z } from 'zod';
import crypto from 'crypto';
import prisma from '../db/prisma';
import { authMiddleware, AuthRequest, requireManager, requireProvinceStaff } from '../middleware/auth';
import { provinceScope } from '../middleware/provinceScope';
import { createRateLimiter } from '../middleware/operations';
import { hashPassword, isStrongPassword, verifyPassword } from '../security/password';
import { REFRESH_COOKIE } from '../security/csrf';
import { writeAudit } from '../services/audit';

const router = Router();
router.use(authMiddleware, provinceScope, requireProvinceStaff);

const profileSelect = {
  id: true, name: true, email: true, role: true, phone: true, website: true,
  jobTitle: true, about: true, address: true, photoUrl: true,
  emailNotifications: true, systemNotifications: true,
  organization: { select: { id: true, name: true, slug: true } },
} as const;

function validProfilePhoto(value: string) {
  const match = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match) return false;
  const bytes = Buffer.from(match[2], 'base64');
  if (bytes.length > 1024 * 1024 || bytes.length < 8) return false;
  const signature = match[1] === 'png' ? [137, 80, 78, 71, 13, 10, 26, 10] : [255, 216, 255];
  return signature.every((byte, index) => bytes[index] === byte);
}

const profileSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().email().max(254).toLowerCase().optional(),
  phone: z.string().trim().max(40).nullable().optional(),
  website: z.union([z.literal(''), z.string().trim().url().max(500).refine(value => /^https?:\/\//i.test(value), 'Website http veya https ile başlamalıdır.')]).nullable().optional(),
  jobTitle: z.string().trim().max(120).nullable().optional(),
  about: z.string().trim().max(2000).nullable().optional(),
  address: z.string().trim().max(500).nullable().optional(),
  photoUrl: z.string().max(1_400_000).refine(validProfilePhoto, 'En fazla 1 MB boyutunda PNG veya JPEG görsel seçin.').nullable().optional(),
  emailNotifications: z.boolean().optional(),
  systemNotifications: z.boolean().optional(),
}).strict();

const passwordSchema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: z.string().min(1).max(200),
}).strict();

const hashToken = (token: string) => crypto.createHash('sha256').update(token).digest('hex');

router.get('/profile', async (req: AuthRequest, res: Response) => {
  const profile = await prisma.user.findFirst({ where: { id: req.user!.id, organizationId: req.user!.organizationId }, select: profileSelect });
  if (!profile) return res.status(404).json({ error: 'Profil bulunamadı' });
  return res.json(profile);
});

router.put('/profile', async (req: AuthRequest, res: Response) => {
  const data = profileSchema.parse(req.body);
  if (data.email) {
    const duplicate = await prisma.user.count({ where: { organizationId: req.user!.organizationId, email: data.email, id: { not: req.user!.id } } });
    if (duplicate) return res.status(409).json({ error: 'Bu e-posta adresi kurumunuzda zaten kullanılıyor.' });
  }
  const current = await prisma.user.findUnique({ where: { id: req.user!.id }, select: { email: true } });
  const profile = await prisma.user.update({ where: { id: req.user!.id }, data: { ...data, ...(data.email && data.email !== current?.email ? { isVerified: false } : {}) }, select: profileSelect });
  return res.json(profile);
});

router.put('/password',
  createRateLimiter(15 * 60 * 1000, 10, req => `user:${(req as AuthRequest).user?.id || ipKeyGenerator(req.ip || 'unknown')}`, 'rl:password-change:'),
  async (req: AuthRequest, res: Response) => {
    const data = passwordSchema.parse(req.body);
    if (!isStrongPassword(data.newPassword)) {
      return res.status(422).json({ error: 'Yeni parola en az 10 karakter olmalı; büyük harf, küçük harf, rakam ve özel karakter içermelidir.' });
    }

    const user = await prisma.user.findFirst({
      where: { id: req.user!.id, organizationId: req.user!.organizationId, isActive: true },
      select: { id: true, password: true },
    });
    if (!user) return res.status(404).json({ error: 'Kullanıcı bulunamadı' });
    if (!await verifyPassword(user.password, data.currentPassword)) {
      await writeAudit(req, 'PASSWORD_CHANGE_FAILED', user.id, req.user!.organizationId);
      return res.status(401).json({ error: 'Mevcut parola hatalı' });
    }
    if (await verifyPassword(user.password, data.newPassword)) {
      return res.status(400).json({ error: 'Yeni parola mevcut paroladan farklı olmalıdır.' });
    }

    const currentRefreshToken = String(req.signedCookies?.[REFRESH_COOKIE] || '');
    const currentSession = currentRefreshToken
      ? await prisma.refreshSession.findUnique({ where: { tokenHash: hashToken(currentRefreshToken) }, select: { id: true } })
      : null;
    const newPasswordHash = await hashPassword(data.newPassword);

    await prisma.$transaction(async tx => {
      await tx.user.update({
        where: { id: user.id },
        data: { password: newPasswordHash, failedLoginAttempts: 0, lockedUntil: null },
      });
      await tx.refreshSession.updateMany({
        where: { userId: user.id, revokedAt: null, ...(currentSession ? { id: { not: currentSession.id } } : {}) },
        data: { revokedAt: new Date() },
      });
    });
    await writeAudit(req, 'PASSWORD_CHANGED', user.id, req.user!.organizationId);
    return res.json({ message: 'Parolanız güncellendi. Diğer cihazlardaki oturumlar kapatıldı.' });
  },
);

router.get('/activity', async (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;
  const [logs, sessions, user] = await Promise.all([
    prisma.auditLog.findMany({
      where: { userId, action: { not: 'TOKEN_REFRESHED' } },
      orderBy: { createdAt: 'desc' },
      take: 200,
      select: { id: true, action: true, metadata: true, ipAddress: true, userAgent: true, createdAt: true },
    }),
    prisma.refreshSession.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
      take: 20,
      select: { id: true, deviceInfo: true, userAgent: true, ipAddress: true, createdAt: true, expiresAt: true },
    }),
    prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, email: true, role: true, lastLoginAt: true, isVerified: true, mfaEnabled: true, province: { select: { name: true } } },
    }),
  ]);
  if (!user) return res.status(404).json({ error: 'Kullanıcı bulunamadı' });
  return res.json({
    logs,
    sessions,
    lastLoginAt: user.lastLoginAt,
    isVerified: user.isVerified,
    mfaEnabled: user.mfaEnabled,
    name: user.name,
    email: user.email,
    role: user.role,
    provinceName: user.province?.name ?? null,
  });
});

router.get('/users', requireManager, async (req: AuthRequest, res: Response) => {
  const users = await prisma.user.findMany({
    where: { organizationId: req.user!.organizationId },
    select: { id: true, name: true, email: true, role: true, isActive: true, lastLoginAt: true, createdAt: true },
    orderBy: [{ name: 'asc' }, { email: 'asc' }],
  });
  return res.json({ users });
});

export default router;
