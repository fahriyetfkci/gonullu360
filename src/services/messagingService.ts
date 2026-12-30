import nodemailer from 'nodemailer';
import prisma from '../db/prisma';
import { config } from '../config';
import { logger } from './logger';
import { createNotification } from './notificationService';

export type Channel = 'sms' | 'email';
export type RecipientQuery = {
  type: 'all' | 'city' | 'applicants' | 'volunteer';
  onlyActive?: boolean;
  city?: string;
  volunteerId?: number;
};
type Recipient = { name: string; phone: string | null; email: string | null };

export const smsConfigured = () => Boolean(config.sms.providerUrl);
export const emailConfigured = () => {
  const { host, user, password, from } = config.smtp;
  return Boolean(host && user && password && from);
};

export async function resolveRecipients(organizationId: string, query: RecipientQuery): Promise<Recipient[]> {
  if (query.type === 'applicants') {
    const items = await prisma.application.findMany({
      where: { organizationId, status: 'İşlem Bekliyor' },
      select: { name: true, phone: true, email: true },
    });
    return items.map(item => ({ name: item.name, phone: item.phone || null, email: item.email || null }));
  }

  const where = {
    organizationId,
    ...(query.type === 'volunteer' ? { id: query.volunteerId ?? -1 } : {}),
    ...(query.type === 'city' ? { city: query.city || '' } : {}),
    ...(query.type !== 'volunteer' && query.onlyActive ? { active: true } : {}),
  };
  const volunteers = await prisma.volunteer.findMany({
    where,
    select: { name: true, profile: { select: { phone: true, email: true } } },
  });
  return volunteers.map(item => ({ name: item.name, phone: item.profile?.phone || null, email: item.profile?.email || null }));
}

export function recipientLabel(query: RecipientQuery, singleName?: string) {
  if (query.type === 'volunteer') return singleName || 'Tek gönüllü';
  if (query.type === 'applicants') return 'İncelemedeki başvuru sahipleri';
  if (query.type === 'city') return `${query.city} gönüllüleri${query.onlyActive ? ' (aktif)' : ''}`;
  return query.onlyActive ? 'Aktif gönüllüler' : 'Tüm gönüllüler';
}

export function personalize(text: string, name: string, eventName?: string | null) {
  const [firstName = '', ...rest] = name.trim().split(/\s+/);
  return text
    .split('{ad}').join(firstName)
    .split('{soyad}').join(rest.join(' '))
    .split('{etkinlik}').join(eventName || 'etkinliğimiz');
}

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]!));

async function sendSms(to: string, message: string) {
  const response = await fetch(config.sms.providerUrl!, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(config.sms.apiKey ? { Authorization: `Bearer ${config.sms.apiKey}` } : {}),
    },
    body: JSON.stringify({ to, message, sender: config.sms.sender }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`SMS sağlayıcısı ${response.status} döndürdü`);
}

// Kaydı gönderir; sağlayıcı tanımlı değilse "LOGGED" (yalnızca kayıt) olarak işaretler.
export async function deliverMessage(messageId: number) {
  // Aynı kaydın iki kez gönderilmemesi için durum atomik olarak "SENDING" yapılır.
  const claimed = await prisma.sentMessage.updateMany({
    where: { id: messageId, status: { in: ['SCHEDULED', 'QUEUED'] } },
    data: { status: 'SENDING' },
  });
  if (!claimed.count) return;
  const message = await prisma.sentMessage.findUnique({ where: { id: messageId } });
  if (!message) return;

  const channel = message.channel as Channel;
  const recipients = await resolveRecipients(message.organizationId, message.recipientQuery as RecipientQuery);
  // Destek modu kopyasından gerçek kişilere mesaj gitmez.
  if (await prisma.organization.count({ where: { id: message.organizationId, sandboxOfId: { not: null } } })) {
    await prisma.sentMessage.update({
      where: { id: messageId },
      data: { status: 'LOGGED', sentAt: new Date(), recipientCount: recipients.length, error: 'Destek modu (demo): gerçek gönderim yapılmadı' },
    });
    return;
  }
  const providerReady = channel === 'sms' ? smsConfigured() : emailConfigured();

  if (!providerReady) {
    await prisma.sentMessage.update({
      where: { id: messageId },
      data: { status: 'LOGGED', sentAt: new Date(), recipientCount: recipients.length, error: channel === 'sms' ? 'SMS sağlayıcısı tanımlı değil' : 'SMTP ayarları tanımlı değil' },
    });
    return;
  }

  const transporter = channel === 'email'
    ? nodemailer.createTransport({
      host: config.smtp.host, port: config.smtp.port, secure: config.smtp.secure,
      auth: { user: config.smtp.user, pass: config.smtp.password },
      disableFileAccess: true, disableUrlAccess: true,
    })
    : null;

  let delivered = 0;
  let failed = 0;
  let lastError: string | null = null;
  for (const recipient of recipients) {
    const target = channel === 'sms' ? recipient.phone : recipient.email;
    if (!target) { failed += 1; continue; }
    const text = personalize(message.message, recipient.name, message.eventName);
    try {
      if (channel === 'sms') await sendSms(target, text);
      else {
        await transporter!.sendMail({
          from: config.smtp.from,
          to: target,
          subject: personalize(message.subject || 'Gönüllü 360', recipient.name, message.eventName),
          text,
          html: `<p>${escapeHtml(text).replace(/\n/g, '<br>')}</p>`,
        });
      }
      delivered += 1;
    } catch (error) {
      failed += 1;
      lastError = error instanceof Error ? error.message : String(error);
    }
  }

  const status = delivered === 0 && recipients.length > 0 ? 'FAILED' : failed > 0 ? 'PARTIAL' : 'SENT';
  await prisma.sentMessage.update({
    where: { id: messageId },
    data: { status, sentAt: new Date(), recipientCount: recipients.length, deliveredCount: delivered, failedCount: failed, error: lastError },
  });

  if (message.createdById) {
    const label = channel === 'sms' ? 'SMS' : 'E-posta';
    await createNotification(message.createdById, message.organizationId, `${label} gönderimi tamamlandı: ${delivered} başarılı, ${failed} başarısız (${message.recipientLabel}).`).catch(() => undefined);
  }
}

export function deliverInBackground(messageId: number) {
  void deliverMessage(messageId).catch(async error => {
    logger.error('messaging.deliver_failed', { messageId, error: error instanceof Error ? error.message : String(error) });
    await prisma.sentMessage.update({ where: { id: messageId }, data: { status: 'FAILED', error: 'Gönderim sırasında hata oluştu' } }).catch(() => undefined);
  });
}

// Zamanı gelen planlı gönderimleri dakikada bir işler.
export function startScheduledMessageWorker(intervalMs = 60000) {
  const tick = async () => {
    try {
      const due = await prisma.sentMessage.findMany({
        where: { status: 'SCHEDULED', scheduledAt: { lte: new Date() } },
        select: { id: true },
        take: 20,
      });
      for (const item of due) await deliverMessage(item.id);
    } catch (error) {
      logger.error('messaging.scheduler_failed', { error: error instanceof Error ? error.message : String(error) });
    }
  };
  const timer = setInterval(() => { void tick(); }, intervalMs);
  timer.unref?.();
  void tick();
  return () => clearInterval(timer);
}
