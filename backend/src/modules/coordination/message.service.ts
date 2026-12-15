import { Prisma } from '@prisma/client';
import { prisma } from '../../database/prisma';
import { NotFoundError, ValidationError } from '../../shared/errors';
import { sendMail } from '../../utils/email';
import { logger } from '../../utils/logger';
import type { Audience } from './coordination.schema';

const MAX_RECIPIENTS = 2000;
interface Recipient { name: string; city: string; email: string }

async function audienceLabel(orgId: string, audience: Audience): Promise<string> {
  if (audience.type === 'ALL') return 'Tüm aktif gönüllüler';
  if (audience.type === 'CITY') return `İl: ${audience.value}`;
  if (audience.type === 'GROUP') {
    const group = await prisma.eventGroup.findFirst({ where: { id: audience.value, orgId }, select: { name: true } });
    if (!group) throw new NotFoundError('Grup bulunamadı');
    return `Grup: ${group.name}`;
  }
  const event = await prisma.event.findFirst({ where: { id: audience.value, orgId }, select: { name: true } });
  if (!event) throw new NotFoundError('Etkinlik bulunamadı');
  return `Etkinlik: ${event.name}`;
}

/** Yalnızca aktif ve e-postası kayıtlı gönüllüler; aynı adrese tek ileti gider. */
export async function resolveAudience(orgId: string, audience: Audience): Promise<{ label: string; recipients: Recipient[]; withoutEmail: number }> {
  const label = await audienceLabel(orgId, audience);
  const where: Prisma.VolunteerWhereInput = { organizationId: orgId, active: true };
  if (audience.type === 'CITY') where.city = audience.value;
  if (audience.type === 'GROUP') where.groups = { some: { groupId: audience.value } };
  if (audience.type === 'EVENT') where.participants = { some: { eventId: audience.value } };
  const volunteers = await prisma.volunteer.findMany({ where, select: { name: true, city: true, profile: { select: { email: true } } }, orderBy: { id: 'asc' } });
  const unique = new Map<string, Recipient>();
  let withoutEmail = 0;
  for (const { name, city, profile } of volunteers) {
    const email = profile?.email?.trim().toLowerCase();
    if (!email) withoutEmail += 1;
    else if (!unique.has(email)) unique.set(email, { name, city, email });
  }
  return { label, recipients: [...unique.values()], withoutEmail };
}

export function personalize(template: string, recipient: { name: string; city: string }): string {
  const parts = recipient.name.trim().split(/\s+/);
  const surname = parts.length > 1 ? parts[parts.length - 1] : '';
  const values: Record<string, string> = { ad: (surname ? parts.slice(0, -1) : parts).join(' '), soyad: surname, il: recipient.city };
  return template.replace(/\{(ad|soyad|il)\}/g, (_match, key: string) => values[key]);
}

export function textToHtml(text: string): string {
  const escapes: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return `<p>${text.replace(/[&<>"']/g, char => escapes[char]).replace(/\r?\n/g, '<br>')}</p>`;
}

async function deliver(messageId: string, subject: string, body: string, recipients: Recipient[]): Promise<void> {
  let sent = 0, failed = 0;
  for (let index = 0; index < recipients.length; index += 5) {
    const results = await Promise.allSettled(recipients.slice(index, index + 5).map(recipient =>
      sendMail({ to: recipient.email, subject: personalize(subject, recipient), html: textToHtml(personalize(body, recipient)) })));
    for (const result of results) { if (result.status === 'fulfilled') sent += 1; else failed += 1; }
    await prisma.message.update({ where: { id: messageId }, data: { sentCount: sent, failedCount: failed } });
  }
  await prisma.message.update({ where: { id: messageId }, data: { status: failed === 0 ? 'SENT' : sent === 0 ? 'FAILED' : 'PARTIAL' } });
}

export async function sendMessage(orgId: string, senderId: string, input: { audience: Audience; subject: string; body: string }): Promise<{ id: string; recipientCount: number; audience: string }> {
  const { label, recipients } = await resolveAudience(orgId, input.audience);
  if (!recipients.length) throw new ValidationError('Bu seçimde e-posta adresi kayıtlı aktif gönüllü yok');
  if (recipients.length > MAX_RECIPIENTS) throw new ValidationError(`Tek gönderimde en fazla ${MAX_RECIPIENTS} alıcı olabilir`);
  const message = await prisma.message.create({ data: { organizationId: orgId, senderId, subject: input.subject, body: input.body, audience: label, recipientCount: recipients.length } });
  // İstek SMTP'yi beklemez; ilerleme kayıt üzerinden izlenir.
  void deliver(message.id, input.subject, input.body, recipients).catch((error: unknown) => {
    logger.error('Message delivery stopped', { messageId: message.id, error: error instanceof Error ? error.message : String(error) });
  });
  return { id: message.id, recipientCount: recipients.length, audience: label };
}
