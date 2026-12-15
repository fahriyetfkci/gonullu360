import { Router } from "express";
import { validate } from "../../middleware/validate";
import { authenticate } from "../../middleware/authenticate";
import { authorize, STAFF_ROLES } from "../../middleware/authorize";
import * as controller from "./form.controller";
import { FormDefinition, draftQuerySchema, publishRequestSchema, publishedQuerySchema, saveDraftRequestSchema } from "./form.schema";
import { asyncHandler } from '../../shared/asyncHandler';
import { prisma } from '../../database/prisma';
import { sendSuccess } from '../../shared/response';
import { NotFoundError } from '../../shared/errors';
import { writeAuditLog } from '../auth/audit.service';

export const formRouter = Router();
formRouter.get('/', authenticate, authorize(...STAFF_ROLES), asyncHandler(async (req, res) => {
  const forms = await prisma.form.findMany({ where: { orgId: req.user!.orgId }, orderBy: { updatedAt: 'desc' }, select: { id: true, clientFormId: true, title: true, publishedVersion: true, updatedAt: true, draftSchema: true, _count: { select: { submissions: true, registrationEvents: true } } } });
  sendSuccess(res, forms.map(({ _count, draftSchema, ...form }) => {
    const questions = (draftSchema as unknown as FormDefinition).sections.flatMap(section => section.fields);
    return { ...form, submissionCount: _count.submissions, eventCount: _count.registrationEvents, questionCount: questions.length, questions: questions.slice(0, 4).map(({ type, label }) => ({ type, label })) };
  }));
}));

formRouter.get("/draft", authenticate, authorize(...STAFF_ROLES), validate(draftQuerySchema), controller.getDraft);
formRouter.put("/draft", authenticate, authorize(...STAFF_ROLES), validate(saveDraftRequestSchema), controller.saveDraft);
formRouter.post("/publish", authenticate, authorize(...STAFF_ROLES), validate(publishRequestSchema), controller.publish);
// Yayınlanan sürümler, cevaplar ve dosyaları birlikte silinir; bağlı etkinlikler formsuz kalır.
formRouter.delete('/:formId', authenticate, authorize(...STAFF_ROLES), asyncHandler(async (req, res) => {
  const { orgId, id: userId } = req.user!;
  const form = await prisma.form.findFirst({ where: { id: String(req.params.formId), orgId }, select: { id: true, title: true, _count: { select: { submissions: true } } } });
  if (!form) throw new NotFoundError('Form bulunamadı');
  const { count } = await prisma.form.deleteMany({ where: { id: form.id, orgId } });
  if (!count) throw new NotFoundError('Form bulunamadı');
  await writeAuditLog({ action: 'FORM_DELETE', orgId, userId, ipAddress: req.ip ?? '', userAgent: req.headers['user-agent'], metadata: { name: form.title, count: form._count.submissions } });
  sendSuccess(res, { deleted: true });
}));
formRouter.get("/published", validate(publishedQuerySchema), controller.getPublished);
