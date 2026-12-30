import { Router } from "express";
import { prisma } from "../../database/prisma";
import { ValidationError } from "../../shared/errors";
import { sendSuccess } from "../../shared/response";
import { withProvince } from "./with-province";

export const securityRouter = Router();

securityRouter.get("/security", withProvince(async ({ records, user }, req, res) => {
  const { q = "" } = req.query;
  if (typeof q !== "string" || q.length > 120) throw new ValidationError("Arama metni en fazla 120 karakter olabilir.");
  const term = q.trim();
  const name = user.name ?? user.email.split("@")[0];
  const [audits, volunteers, consented] = await prisma.$transaction([
    prisma.auditLog.findMany({
      where: {
        orgId: records.organizationId,
        userId: user.id,
        ...(term && !name.toLocaleLowerCase("tr").includes(term.toLocaleLowerCase("tr"))
          ? { OR: [{ action: { contains: term, mode: "insensitive" } }, { metadata: { path: ["target"], string_contains: term } }] }
          : {}),
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 200,
      select: { id: true, createdAt: true, action: true, metadata: true },
    }),
    prisma.volunteer.count({ where: records }),
    prisma.volunteer.count({ where: { ...records, kvkkConsent: true } }),
  ]);
  sendSuccess(res, {
    secure: req.secure,
    passwordProtection: "Argon2id",
    consentRate: volunteers ? Math.round(consented * 100 / volunteers) : null,
    audits: audits.map(({ id, createdAt, action, metadata }) => ({
      id, createdAt, action, user: name,
      target: metadata && typeof metadata === "object" && !Array.isArray(metadata) && typeof metadata.target === "string" ? metadata.target : null,
    })),
  });
}));
