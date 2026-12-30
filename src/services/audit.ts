import { Prisma } from '@prisma/client';
import { Request } from 'express';
import prisma from '../db/prisma';
import { logger } from './logger';

export async function writeAudit(req: Request, action: string, userId?: string | null, organizationId?: string | null, metadata?: Prisma.InputJsonValue) {
  // Destek modunda işlem geçici kopyada yapılır; kayıt gerçek süper admin ve gerçek STK adına düşer.
  const claims = (req as Request & { user?: { id: string; supportSessionId?: string; supportActorId?: string; supportOrganizationId?: string } }).user;
  if (claims?.supportSessionId && claims.supportActorId) {
    userId = claims.supportActorId;
    organizationId = claims.supportOrganizationId;
    metadata = { ...(metadata && typeof metadata === 'object' ? metadata as Record<string, Prisma.InputJsonValue> : {}), supportSessionId: claims.supportSessionId, demo: true };
  }
  try { await prisma.auditLog.create({
    data: {
      action,
      userId: userId ?? null,
      organizationId: organizationId ?? null,
      ipAddress: req.ip || req.socket.remoteAddress || 'unknown',
      userAgent: req.get('user-agent') || null,
      metadata,
    },
  }); } catch (error) {
    logger.error('audit.write_failed', { action, error: error instanceof Error ? error.message : String(error) });
  }
}
