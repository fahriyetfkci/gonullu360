import { Role } from "@prisma/client";
import { AuthRequest } from "../../middleware/auth";
import prisma from "../../db/prisma";
import { AppError } from "../../shared/errors";

export interface ProvincialScope {
  user: {
    id: string;
    email: string;
    name: string;
    province: string;
    organization: { id: string; name: string; slug: string };
  };
  records: { organizationId: string; city: string };
}

export async function provincialScope(req: AuthRequest): Promise<ProvincialScope> {
  if (req.user?.role !== Role.PROVINCIAL || !req.user.sessionId) {
    throw new AppError(403, "Bu panel İl Başkanı hesabına açıktır.", "FORBIDDEN");
  }
  const session = await prisma.refreshSession.findFirst({
    where: {
      id: req.user.sessionId,
      userId: req.user.id,
      revokedAt: null,
      expiresAt: { gt: new Date() },
      user: { organizationId: req.user.organizationId, role: Role.PROVINCIAL, isActive: true, organization: { isActive: true } },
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
    records: { organizationId: session.user.organization.id, city: province },
  };
}
