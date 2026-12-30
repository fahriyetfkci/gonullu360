import { NextFunction, Response } from 'express';
import { Role } from '@prisma/client';
import prisma from '../db/prisma';
import { AppError } from '../shared/errors';
import { AuthRequest } from './auth';

export type ProvinceScopedRecord = { provinceId?: number | null } | null | undefined;

export function isProvinceScoped(req: AuthRequest): boolean {
  return req.user?.role === Role.IL_SORUMLUSU;
}

function assignedProvinceId(req: AuthRequest): number {
  // Yalnızca provinceScope middleware'inin DB'den doğrulayıp yerleştirdiği değer güvenilirdir.
  if (!req.provinceId) {
    throw new AppError(403, 'İl kapsamı doğrulanmadan işlem yapılamaz', 'PROVINCE_SCOPE_REQUIRED');
  }
  return req.provinceId;
}

/**
 * Sorgu koşullarına il kapsamı ekler.
 * ADMIN için koşul değişmez; IL_SORUMLUSU için provinceId zorunludur.
 */
export function applyProvinceFilter<T extends Record<string, unknown>>(
  where: T,
  req: AuthRequest,
  field: keyof T & string = 'provinceId' as keyof T & string,
): T {
  if (!isProvinceScoped(req)) return where;
  return { ...where, [field]: assignedProvinceId(req) } as T;
}

/**
 * İstemciden gelen il filtresini yalnızca ADMIN için kabul eder.
 * IL_SORUMLUSU her zaman kendi iline sabitlenir.
 */
export function resolveProvinceId(req: AuthRequest, requestedProvinceId?: number | null): number | null {
  if (req.user?.role === Role.ADMIN) return requestedProvinceId ?? null;
  if (isProvinceScoped(req)) return assignedProvinceId(req);
  return null;
}

export function assertProvinceAccess(record: ProvinceScopedRecord, req: AuthRequest): boolean {
  if (!record) return false;
  if (req.user?.role === Role.ADMIN) return true;
  if (!isProvinceScoped(req)) return false;
  return record.provinceId === req.provinceId;
}

/**
 * IL_SORUMLUSU için kullanıcının güncel il atamasını DB'den doğrular.
 * ADMIN ve VOLUNTEER akışları mevcut davranışlarını korur.
 */
export async function provinceScope(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  if (!req.user) {
    next();
    return;
  }

  if (req.user.role !== Role.IL_SORUMLUSU) {
    req.provinceId = null;
    req.provinceName = null;
    next();
    return;
  }

  try {
    const user = await prisma.user.findFirst({
      where: {
        id: req.user.id,
        organizationId: req.user.organizationId,
        role: Role.IL_SORUMLUSU,
        isActive: true,
      },
      select: { provinceId: true, province: { select: { name: true, isActive: true } } },
    });

    if (!user) {
      res.status(401).json({ error: 'Oturumdaki kullanıcı bulunamadı veya aktif değil' });
      return;
    }
    if (!user.provinceId || !user.province) {
      res.status(403).json({ error: 'Bu hesaba il ataması yapılmamış' });
      return;
    }
    if (!user.province.isActive) {
      res.status(403).json({ error: 'Atanmış il aktif değil' });
      return;
    }

    req.user = { ...req.user, provinceId: user.provinceId };
    req.provinceId = user.provinceId;
    req.provinceName = user.province?.name ?? null;
    next();
  } catch {
    res.status(503).json({ error: 'İl kapsamı doğrulanamadı' });
  }
}
