import { Request } from 'express';
import jwt from 'jsonwebtoken';
import { Role } from '@prisma/client';
import prisma from '../db/prisma';
import { config } from '../config';
import { AppError, NotFoundError } from '../shared/errors';
import { ACCOUNT_LEVELS, accountLevel, ENTERABLE_LEVELS } from './accountLevels';
import { logger } from './logger';
import { createSandbox, deleteSandbox, REAL_ORGANIZATION } from './supportSandboxService';

// Destek modu: süper admin, STK'daki bir kişinin hesabını o kişinin gördüğü gibi açar.
// - Oturum açılırken STK'nın geçici bir kopyası oluşturulur (supportSandboxService). Token bu kopyaya aittir;
//   bu yüzden yapılan hiçbir değişiklik gerçek STK'ya yazılmaz. Oturum bitince kopya silinir.
// - Her oturum support_sessions tablosuna yazılır (kim, hangi STK, hangi hesap, ne zaman, hangi IP).
// - Erişim token'ı kısa ömürlüdür (TOKEN_MINUTES); panel açık kaldıkça yenilenir.
// - Bir oturum en fazla MAX_SESSION_HOURS sürer; bittiğinde ya da kapatıldığında yenilenemez.
// - Token'daki supportSessionId sayesinde bu oturumla platform uç noktaları ve parola işlemleri çağrılamaz.

export const TOKEN_MINUTES = 15;
export const MAX_SESSION_HOURS = 4;
const MINUTE = 60 * 1000;

type SupportToken = { sessionId: string; actorId: string; homeOrganizationId: string; organizationId: string; sandboxOrganizationId: string; user: { id: string; email: string; role: Role } };

function signSupportToken({ sessionId, actorId, homeOrganizationId, organizationId, sandboxOrganizationId, user }: SupportToken) {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role, organizationId: sandboxOrganizationId, supportSessionId: sessionId, supportActorId: actorId, supportOrganizationId: organizationId, homeOrganizationId },
    config.jwtSecret,
    { expiresIn: `${TOKEN_MINUTES}m` },
  );
}

const requestInfo = (req: Request) => ({ ipAddress: req.ip || req.socket.remoteAddress || 'unknown', userAgent: req.get('user-agent') || null });

type SessionRow = { id: string; organizationId: string; targetUserName: string | null; startedAt: Date; expiresAt: Date };
function toDto(session: SessionRow, organizationName: string, accessToken: string) {
  return {
    sessionId: session.id,
    organizationId: session.organizationId,
    organizationName,
    accountName: session.targetUserName,
    startedAt: session.startedAt,
    expiresAt: session.expiresAt,
    tokenExpiresAt: new Date(Date.now() + TOKEN_MINUTES * MINUTE),
    accessToken,
  };
}

// STK'daki hesaplar, seviyelerine göre gruplanmış olarak. Platform yöneticileri listelenmez.
export async function listSupportAccounts(organizationId: string) {
  const organization = await prisma.organization.findFirst({ where: { id: organizationId, ...REAL_ORGANIZATION }, select: { id: true, name: true, isActive: true } });
  if (!organization) throw new NotFoundError('STK bulunamadı');
  const users = await prisma.user.findMany({
    where: { organizationId, isSuperAdmin: false },
    select: { id: true, name: true, email: true, jobTitle: true, role: true, isActive: true, lastLoginAt: true },
    orderBy: { name: 'asc' },
  });
  return {
    organization,
    levels: ACCOUNT_LEVELS.map(level => ({
      ...level,
      accounts: users.filter(user => accountLevel(user.role, user.jobTitle) === level.key)
        // Gönüllülerin bu panelde ekranı yoktur, pasif hesaplar da giriş yapamaz.
        .map(user => ({ ...user, canEnter: user.isActive && user.role === Role.ADMIN && ENTERABLE_LEVELS.includes(level.key) })),
    })),
  };
}

async function discardSandbox(sandboxOrganizationId: string | null) {
  if (!sandboxOrganizationId) return;
  // Silinemezse oturumu kapatmayı engellemez; düzenli temizlik yeniden dener.
  await deleteSandbox(sandboxOrganizationId).catch(error => logger.error('support.sandbox_delete_failed', { id: sandboxOrganizationId, error: error instanceof Error ? error.message : String(error) }));
}

export async function startSupportSession(actorId: string, organizationId: string, targetUserId: string, req: Request) {
  const [actor, organization, target] = await Promise.all([
    prisma.user.findUnique({ where: { id: actorId }, select: { organizationId: true } }),
    prisma.organization.findFirst({ where: { id: organizationId, ...REAL_ORGANIZATION }, select: { id: true, name: true, isActive: true } }),
    prisma.user.findFirst({ where: { id: targetUserId, organizationId, isSuperAdmin: false }, select: { id: true, name: true, email: true, role: true, jobTitle: true, isActive: true } }),
  ]);
  if (!actor) throw new NotFoundError('Kullanıcı bulunamadı');
  if (!organization) throw new NotFoundError('STK bulunamadı');
  if (!organization.isActive) throw new AppError(422, 'Askıdaki STK için destek modu açılamaz.', 'ORGANIZATION_SUSPENDED');
  if (!target) throw new NotFoundError('Hesap bulunamadı');
  if (!target.isActive) throw new AppError(422, 'Pasif hesaba girilemez.', 'ACCOUNT_INACTIVE');
  if (target.role !== Role.ADMIN) throw new AppError(422, 'Gönüllü hesaplarının bu panelde ekranı yok.', 'NO_PANEL');
  if (!ENTERABLE_LEVELS.includes(accountLevel(target.role, target.jobTitle))) throw new AppError(422, 'Bu seviyedeki hesaplara giriş henüz açık değil.', 'LEVEL_NOT_READY');

  // Aynı anda tek destek oturumu: açık kalan eski oturumlar kapatılır, kopyaları silinir.
  const now = new Date();
  const open = await prisma.supportSession.findMany({ where: { userId: actorId, endedAt: null }, select: { sandboxOrganizationId: true } });
  await prisma.supportSession.updateMany({ where: { userId: actorId, endedAt: null }, data: { endedAt: now } });
  for (const item of open) await discardSandbox(item.sandboxOrganizationId);

  const sandbox = await createSandbox(organizationId, target.id);
  const session = await prisma.supportSession.create({
    data: {
      userId: actorId, organizationId, ...requestInfo(req), expiresAt: new Date(now.getTime() + MAX_SESSION_HOURS * 60 * MINUTE),
      targetUserId: target.id, targetUserName: target.name, ...sandbox,
    },
  });
  return toDto(session, organization.name, signSupportToken({
    sessionId: session.id, actorId, homeOrganizationId: actor.organizationId, organizationId,
    sandboxOrganizationId: sandbox.sandboxOrganizationId, user: { id: sandbox.sandboxUserId, email: target.email, role: target.role },
  }));
}

export async function renewSupportSession(actorId: string, sessionId: string) {
  const session = await prisma.supportSession.findFirst({
    where: { id: sessionId, userId: actorId },
    include: { organization: { select: { name: true } }, user: { select: { organizationId: true } } },
  });
  if (!session || session.endedAt || !session.sandboxOrganizationId || !session.sandboxUserId) throw new AppError(401, 'Destek oturumu kapatılmış.', 'SUPPORT_SESSION_ENDED');
  if (session.expiresAt <= new Date()) {
    await prisma.supportSession.update({ where: { id: sessionId }, data: { endedAt: session.expiresAt } });
    await discardSandbox(session.sandboxOrganizationId);
    throw new AppError(401, `Destek oturumu ${MAX_SESSION_HOURS} saatlik süreyi doldurdu.`, 'SUPPORT_SESSION_ENDED');
  }
  const user = await prisma.user.findUnique({ where: { id: session.sandboxUserId }, select: { id: true, email: true, role: true } });
  if (!user) throw new AppError(401, 'Destek oturumu kapatılmış.', 'SUPPORT_SESSION_ENDED');
  return toDto(session, session.organization.name, signSupportToken({
    sessionId, actorId, homeOrganizationId: session.user.organizationId, organizationId: session.organizationId, sandboxOrganizationId: session.sandboxOrganizationId, user,
  }));
}

export async function endSupportSession(actorId: string, sessionId: string) {
  const session = await prisma.supportSession.findFirst({ where: { id: sessionId, userId: actorId }, select: { sandboxOrganizationId: true } });
  await prisma.supportSession.updateMany({ where: { id: sessionId, userId: actorId, endedAt: null }, data: { endedAt: new Date() } });
  await discardSandbox(session?.sandboxOrganizationId ?? null);
  return { sessionId };
}

export async function listSupportSessions(organizationId?: string) {
  const sessions = await prisma.supportSession.findMany({
    where: organizationId ? { organizationId } : undefined,
    orderBy: { startedAt: 'desc' },
    take: 50,
    include: { user: { select: { name: true, email: true } }, organization: { select: { name: true } } },
  });
  return sessions.map(session => ({
    id: session.id, organizationId: session.organizationId, organizationName: session.organization.name,
    accountName: session.targetUserName, userName: session.user.name, userEmail: session.user.email, ipAddress: session.ipAddress,
    startedAt: session.startedAt, expiresAt: session.expiresAt, endedAt: session.endedAt,
  }));
}
