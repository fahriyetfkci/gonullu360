import { Role } from "@prisma/client";
import { Request } from "express";
import { prisma } from "../../database/prisma";
import { AppError } from "../../shared/errors";

export interface ProvincialScope {
  user: {
    id: string;
    email: string;
    name: string;
    province: string;
    organization: { id: string; name: string; slug: string };
  };
  events: { orgId: string; city: string };
  records: { organizationId: string; city: string };
}

export async function provincialScope(req: Request): Promise<ProvincialScope> {
  if (req.user?.role !== Role.PROVINCIAL || !req.sessionId) {
    throw new AppError(403, "Bu panel İl Başkanı hesabına açıktır.", "FORBIDDEN");
  }
  const session = await prisma.refreshSession.findFirst({
    where: {
      id: req.sessionId,
      userId: req.user.id,
      revokedAt: null,
      expiresAt: { gt: new Date() },
      user: { orgId: req.user.orgId, role: Role.PROVINCIAL, isActive: true, organization: { isActive: true } },
    },
    select: { user: { select: {
      id: true, email: true, name: true, province: true,
      organization: { select: { id: true, name: true, slug: true } },
    } } },
  });
  if (!session) throw new AppError(401, "Oturum sona erdi.", "UNAUTHORIZED");
  const province = session.user.province?.trim();
  if (!province) throw new AppError(403, "Hesabınıza etkin bir il atanmamış.", "FORBIDDEN");
  return {
    user: { ...session.user, province },
    events: { orgId: session.user.organization.id, city: province },
    records: { organizationId: session.user.organization.id, city: province },
  };
}
