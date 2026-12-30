import { NextFunction, Response } from 'express';
import { Role } from '@prisma/client';
import prisma from '../db/prisma';
import { AuthRequest } from './auth';

// Destek modu token'ları normal token'a ek olarak bu alanları taşır.
export interface SupportTokenClaims {
  supportSessionId?: string;
  homeOrganizationId?: string;
  // Token'daki id ve organizationId geçici kopyaya aittir; gerçek süper admin ve STK burada taşınır.
  supportActorId?: string;
  supportOrganizationId?: string;
}

export const supportClaims = (req: AuthRequest): SupportTokenClaims => (req.user || {}) as SupportTokenClaims;
export const isSupportToken = (req: AuthRequest) => Boolean(supportClaims(req).supportSessionId);
export const superAdminId = (req: AuthRequest) => (isSupportToken(req) ? supportClaims(req).supportActorId || '' : req.user!.id);

// Süper admin bilgisi token'da taşınmaz; her istekte veritabanından okunur.
// Böylece yetki geri alındığında, kişinin oturumu açık olsa bile hemen geçerli olur.
export async function isSuperAdminUser(userId: string) {
  const user = await prisma.user.findFirst({
    where: { id: userId, isSuperAdmin: true, isActive: true, role: Role.ADMIN, organization: { isActive: true } },
    select: { id: true },
  });
  return Boolean(user);
}

// Platform uç noktaları yalnızca süper adminin kendi (destek modu olmayan) oturumuyla çağrılabilir.
export async function requireSuperAdmin(req: AuthRequest, res: Response, next: NextFunction) {
  if (!req.user) return res.status(401).json({ error: 'Oturum açmanız gerekiyor' });
  if (isSupportToken(req)) return res.status(403).json({ error: 'Destek modundayken platform işlemleri yapılamaz; önce destek modundan çıkın', code: 'SUPPORT_MODE' });
  if (!await isSuperAdminUser(req.user.id)) return res.status(403).json({ error: 'Bu sayfa yalnızca Gönüllü360 platform yöneticilerine açıktır' });
  next();
}

// Parola değiştirme gibi hesaba ait işlemler destek modunda yapılamaz.
export function rejectSupportToken(req: AuthRequest, res: Response, next: NextFunction) {
  if (isSupportToken(req)) return res.status(403).json({ error: 'Bu işlem destek modunda yapılamaz', code: 'SUPPORT_MODE' });
  next();
}

// Destek oturumunu yenileme / bitirme: token bir destek oturumuna ait olmalı ve kişi hâlâ süper admin olmalı.
export async function requireSupportSession(req: AuthRequest, res: Response, next: NextFunction) {
  if (!req.user) return res.status(401).json({ error: 'Oturum açmanız gerekiyor' });
  if (!isSupportToken(req)) return res.status(400).json({ error: 'Etkin bir destek oturumu yok', code: 'NO_SUPPORT_SESSION' });
  if (!await isSuperAdminUser(superAdminId(req))) return res.status(403).json({ error: 'Destek modu yalnızca platform yöneticilerine açıktır' });
  next();
}
