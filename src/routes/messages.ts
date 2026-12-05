import { Response, Router } from 'express';
import { z } from 'zod';
import prisma from '../db/prisma';
import { AuthRequest, authMiddleware, requireManager } from '../middleware/auth';
import {
  deliverInBackground,
  emailConfigured,
  RecipientQuery,
  recipientLabel,
  resolveRecipients,
  smsConfigured,
} from '../services/messagingService';
import { createNotification } from '../services/notificationService';

// Bildirim ve İletişim: SMS / e-posta gönderimleri.
const router = Router();
router.use(authMiddleware, requireManager);

const recipientSchema = z.object({
  type: z.enum(['all', 'city', 'applicants', 'volunteer']).default('all'),
  onlyActive: z.preprocess(value => value === true || value === 'true', z.boolean()).default(false),
  city: z.string().trim().max(120).optional(),
  volunteerId: z.coerce.number().int().positive().optional(),
}).superRefine((value, context) => {
  if (value.type === 'city' && !value.city) context.addIssue({ code: z.ZodIssueCode.custom, path: ['city'], message: 'Şehir seçilmelidir' });
  if (value.type === 'volunteer' && !value.volunteerId) context.addIssue({ code: z.ZodIssueCode.custom, path: ['volunteerId'], message: 'Gönüllü seçilmelidir' });
});

const sendSchema = z.object({
  channel: z.enum(['sms', 'email']),
  recipients: recipientSchema,
  subject: z.string().trim().max(200).optional().nullable(),
  message: z.string().trim().min(1, 'Mesaj boş olamaz').max(2000),
  eventName: z.string().trim().max(160).optional().nullable(),
  smsCount: z.number().int().min(0).max(1_000_000).optional(),
  scheduledAt: z.string().datetime({ offset: true }).optional().nullable(),
});

const statusLabels: Record<string, string> = {
  SCHEDULED: 'Planlandı', QUEUED: 'Sırada', SENDING: 'Gönderiliyor', SENT: 'Gönderildi',
  PARTIAL: 'Kısmen gönderildi', FAILED: 'Başarısız', LOGGED: 'Kaydedildi',
};

const serialize = (item: Awaited<ReturnType<typeof prisma.sentMessage.findFirst>>) => item && ({
  id: item.id,
  channel: item.channel,
  recipients: item.recipientLabel,
  recipientCount: item.recipientCount,
  subject: item.subject,
  message: item.message,
  smsCount: item.smsCount,
  status: statusLabels[item.status] || item.status,
  statusCode: item.status,
  scheduledAt: item.scheduledAt,
  sentAt: item.sentAt,
  deliveredCount: item.deliveredCount,
  failedCount: item.failedCount,
  error: item.error,
  createdAt: item.createdAt,
});

// Sağlayıcıların tanımlı olup olmadığı (arayüzde bilgilendirme için).
router.get('/providers', (_req, res) => res.json({ sms: smsConfigured(), email: emailConfigured() }));

// Seçilen alıcı grubundaki kişi sayısı ve iletişim bilgisi olanların sayısı.
router.get('/recipients', async (req: AuthRequest, res: Response) => {
  const query = recipientSchema.parse(req.query) as RecipientQuery;
  const recipients = await resolveRecipients(req.user!.organizationId, query);
  return res.json({
    count: recipients.length,
    withPhone: recipients.filter(item => item.phone).length,
    withEmail: recipients.filter(item => item.email).length,
    ...(query.type === 'volunteer' ? { contact: { phone: recipients[0]?.phone ?? null, email: recipients[0]?.email ?? null } } : {}),
  });
});

router.get('/', async (req: AuthRequest, res: Response) => {
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
  const items = await prisma.sentMessage.findMany({ where: { organizationId: req.user!.organizationId }, orderBy: { createdAt: 'desc' }, take: limit });
  return res.json({ messages: items.map(serialize) });
});

router.post('/', async (req: AuthRequest, res: Response) => {
  const input = sendSchema.parse(req.body);
  if (input.channel === 'email' && !input.subject) return res.status(422).json({ error: 'E-posta için konu zorunludur' });
  const scheduledAt = input.scheduledAt ? new Date(input.scheduledAt) : null;
  if (scheduledAt && scheduledAt.getTime() <= Date.now()) return res.status(422).json({ error: 'Planlı gönderim tarihi gelecekte olmalıdır' });

  const query = input.recipients as RecipientQuery;
  const recipients = await resolveRecipients(req.user!.organizationId, query);
  if (!recipients.length) return res.status(422).json({ error: 'Seçilen alıcı grubunda kişi bulunmuyor' });

  let singleName: string | undefined;
  if (query.type === 'volunteer') singleName = recipients[0]?.name;

  const message = await prisma.sentMessage.create({
    data: {
      organizationId: req.user!.organizationId,
      createdById: req.user!.id,
      channel: input.channel,
      recipientType: query.type,
      recipientLabel: recipientLabel(query, singleName),
      recipientQuery: query,
      recipientCount: recipients.length,
      subject: input.channel === 'email' ? input.subject : null,
      message: input.message,
      eventName: input.eventName || null,
      smsCount: input.channel === 'sms' ? input.smsCount ?? 0 : 0,
      status: scheduledAt ? 'SCHEDULED' : 'QUEUED',
      scheduledAt,
    },
  });

  const channelLabel = input.channel === 'sms' ? 'SMS' : 'E-posta';
  await createNotification(
    req.user!.id,
    req.user!.organizationId,
    scheduledAt
      ? `${recipients.length} kişiye ${channelLabel} gönderimi planlandı (${message.recipientLabel}).`
      : `${recipients.length} kişiye ${channelLabel} gönderimi başlatıldı (${message.recipientLabel}).`,
  ).catch(() => undefined);

  if (!scheduledAt) deliverInBackground(message.id);
  return res.status(201).json(serialize(message));
});

export default router;
