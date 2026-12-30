import { randomBytes, randomUUID } from 'crypto';
import { readdir, unlink } from 'fs/promises';
import path from 'path';
import { Prisma } from '@prisma/client';
import { config } from '../config';
import prisma from '../db/prisma';
import { hashPassword } from '../security/password';
import { NotFoundError } from '../shared/errors';
import { removeStoredNames } from './formFileStorage';
import { logger } from './logger';

// Destek modu kopyası: STK'nın verisi geçici bir kuruma (organizations.sandbox_of_id dolu) kopyalanır.
// Süper admin bu kopyada her şeyi değiştirebilir; gerçek STK'ya hiçbir şey yazılmaz. Oturum bitince kopya silinir.
// Kopyalar platform ekranlarında görünmez (REAL_ORGANIZATION) ve kopyadan SMS / e-posta gönderilmez.

export const REAL_ORGANIZATION = { sandboxOfId: null } satisfies Prisma.OrganizationWhereInput;

type Tx = Prisma.TransactionClient;
const TX_OPTIONS = { timeout: 120_000, maxWait: 10_000 };
const CHUNK = 1000;
const COPIED_FILE_PREFIX = 'demo-';

async function insert<T>(rows: T[], create: (data: T[]) => Promise<unknown>) {
  for (let i = 0; i < rows.length; i += CHUNK) await create(rows.slice(i, i + CHUNK));
}

// Sayısal kimlikli tablolar için sıradan yeni kimlikler alınır: eski kimlik -> yeni kimlik.
async function numericIds(tx: Tx, table: string, rows: { id: number }[]) {
  if (!rows.length) return new Map<number, number>();
  const values = await tx.$queryRaw<{ id: number }[]>`SELECT nextval(pg_get_serial_sequence(${table}, 'id'))::int AS id FROM generate_series(1, ${rows.length}::int)`;
  return new Map(rows.map((row, index) => [row.id, values[index].id]));
}
const textIds = (rows: { id: string }[]) => new Map(rows.map(row => [row.id, randomUUID()]));
const withoutId = <T extends { id: number }>(row: T): Omit<T, 'id'> => { const copy: Partial<T> = { ...row }; delete copy.id; return copy as Omit<T, 'id'>; };

function remapJsonId(value: Prisma.JsonValue, key: string, ids: Map<number, number>): Prisma.InputJsonValue {
  if (!value || typeof value !== 'object' || Array.isArray(value) || typeof value[key] !== 'number') return value as Prisma.InputJsonValue;
  return { ...value, [key]: ids.get(value[key]) ?? value[key] } as Prisma.InputJsonValue;
}

export async function createSandbox(sourceId: string, targetUserId: string) {
  const sandboxId = randomUUID();
  // Kopya hesaplarla giriş yapılamaz: parola kimsenin bilmediği rastgele bir değerdir.
  const password = await hashPassword(randomBytes(32).toString('base64url'));

  return prisma.$transaction(async tx => {
    const source = await tx.organization.findUnique({ where: { id: sourceId } });
    if (!source || source.sandboxOfId) throw new NotFoundError('STK bulunamadı');
    const inOrg = { where: { organizationId: sourceId }, orderBy: { id: 'asc' as const } };
    const organizationId = sandboxId;

    await tx.organization.create({
      data: { id: sandboxId, sandboxOfId: sourceId, name: source.name, slug: `kopya-${sandboxId}`, type: source.type, city: source.city, contactEmail: source.contactEmail },
    });

    const users = await tx.user.findMany({ where: { organizationId: sourceId, isSuperAdmin: false } });
    const userIds = textIds(users);
    const sandboxUserId = userIds.get(targetUserId);
    if (!sandboxUserId) throw new NotFoundError('Hesap bulunamadı');
    const optionalUser = (id: string | null) => (id ? userIds.get(id) ?? null : null);
    const requiredUser = (id: string) => userIds.get(id) ?? sandboxUserId;
    await insert(users, data => tx.user.createMany({ data: data.map(user => ({
      ...user, id: userIds.get(user.id)!, organizationId, password, mfaEnabled: false, mfaSecret: null, backupCodesHash: null,
      notificationPrefs: (user.notificationPrefs ?? undefined) as Prisma.InputJsonValue | undefined,
    })) }));

    // Formlar
    const forms = await tx.form.findMany(inOrg);
    const formIds = await numericIds(tx, 'forms', forms);
    await insert(forms, data => tx.form.createMany({ data: data.map(form => ({
      ...form, publicId: randomUUID(), id: formIds.get(form.id)!, organizationId, createdById: requiredUser(form.createdById), draftSchema: form.draftSchema as Prisma.InputJsonValue,
    })) }));
    const inForms = { where: { form: { organizationId: sourceId } }, orderBy: { id: 'asc' as const } };
    await insert(await tx.formVersion.findMany(inForms), data => tx.formVersion.createMany({ data: data.map(row => ({
      ...withoutId(row), formId: formIds.get(row.formId)!, publishedById: requiredUser(row.publishedById), schema: row.schema as Prisma.InputJsonValue,
    })) }));
    const submissions = await tx.formSubmission.findMany(inForms);
    const submissionIds = await numericIds(tx, 'form_submissions', submissions);
    await insert(submissions, data => tx.formSubmission.createMany({ data: data.map(row => ({
      ...row, id: submissionIds.get(row.id)!, formId: formIds.get(row.formId)!, submittedBy: optionalUser(row.submittedBy), answers: row.answers as Prisma.InputJsonValue,
    })) }));
    // Dosyalar kopyalanmaz. Klasörlü ad sayesinde gerçek dosya okunabilir (basename) ama kopyadan silinemez.
    await insert(await tx.formSubmissionFile.findMany({ where: { submission: { form: { organizationId: sourceId } } } }), data => tx.formSubmissionFile.createMany({ data: data.map(row => ({
      ...row, id: randomUUID(), submissionId: submissionIds.get(row.submissionId)!, storedName: `${COPIED_FILE_PREFIX}${sandboxId}/${row.storedName}`,
    })) }));

    // Gönüllüler
    const volunteers = await tx.volunteer.findMany(inOrg);
    const volunteerIds = await numericIds(tx, 'volunteers', volunteers);
    await insert(volunteers, data => tx.volunteer.createMany({ data: data.map(row => ({ ...row, id: volunteerIds.get(row.id)!, organizationId })) }));
    const inVolunteers = { where: { volunteer: { organizationId: sourceId } } };
    await insert(await tx.volunteerProfile.findMany(inVolunteers), data => tx.volunteerProfile.createMany({ data: data.map(row => ({
      ...row, volunteerId: volunteerIds.get(row.volunteerId)!, volunteerCode: null, managerNoteAuthorId: optionalUser(row.managerNoteAuthorId),
    })) }));
    await insert(await tx.volunteerInterest.findMany(inVolunteers), data => tx.volunteerInterest.createMany({ data: data.map(row => ({ ...row, volunteerId: volunteerIds.get(row.volunteerId)! })) }));
    await insert(await tx.volunteerEducation.findMany({ ...inVolunteers, orderBy: { id: 'asc' } }), data => tx.volunteerEducation.createMany({ data: data.map(row => ({ ...withoutId(row), volunteerId: volunteerIds.get(row.volunteerId)! })) }));

    // Etkinlikler
    const events = await tx.event.findMany(inOrg);
    const eventIds = await numericIds(tx, 'events', events);
    await insert(events, data => tx.event.createMany({ data: data.map(row => ({
      ...row, id: eventIds.get(row.id)!, organizationId, createdById: optionalUser(row.createdById),
      registrationFormId: row.registrationFormId ? formIds.get(row.registrationFormId) ?? null : null,
    })) }));
    const groups = await tx.eventGroup.findMany(inOrg);
    const groupIds = textIds(groups);
    await insert(groups, data => tx.eventGroup.createMany({ data: data.map(row => ({ ...row, id: groupIds.get(row.id)!, organizationId })) }));
    const inEvents = { where: { event: { organizationId: sourceId } } };
    const byId = { ...inEvents, orderBy: { id: 'asc' as const } };
    await insert((await tx.eventGroupAssignment.findMany(inEvents)).filter(row => groupIds.has(row.groupId)), data => tx.eventGroupAssignment.createMany({ data: data.map(row => ({ eventId: eventIds.get(row.eventId)!, groupId: groupIds.get(row.groupId)! })) }));
    await insert(await tx.eventReport.findMany(byId), data => tx.eventReport.createMany({ data: data.map(row => ({ ...withoutId(row), eventId: eventIds.get(row.eventId)! })) }));
    await insert(await tx.eventTask.findMany(byId), data => tx.eventTask.createMany({ data: data.map(row => ({ ...withoutId(row), eventId: eventIds.get(row.eventId)! })) }));
    await insert(await tx.eventExtra.findMany(byId), data => tx.eventExtra.createMany({ data: data.map(row => ({ ...withoutId(row), eventId: eventIds.get(row.eventId)!, data: remapJsonId(row.data, 'formId', formIds) })) }));
    await insert((await tx.eventParticipant.findMany(byId)).filter(row => volunteerIds.has(row.volunteerId)), data => tx.eventParticipant.createMany({ data: data.map(row => ({ eventId: eventIds.get(row.eventId)!, volunteerId: volunteerIds.get(row.volunteerId)! })) }));

    // Diğer kurum kayıtları
    await insert((await tx.notification.findMany(inOrg)).filter(row => userIds.has(row.userId)), data => tx.notification.createMany({ data: data.map(row => ({ ...withoutId(row), organizationId, userId: userIds.get(row.userId)! })) }));
    await insert(await tx.application.findMany(inOrg), data => tx.application.createMany({ data: data.map(row => ({ ...withoutId(row), organizationId })) }));
    await insert(await tx.dataUpload.findMany(inOrg), data => tx.dataUpload.createMany({ data: data.map(row => ({
      ...withoutId(row), organizationId, uploadedById: optionalUser(row.uploadedById), columns: row.columns as Prisma.InputJsonValue, rows: row.rows as Prisma.InputJsonValue,
    })) }));
    await insert(await tx.reportTask.findMany(inOrg), data => tx.reportTask.createMany({ data: data.map(row => ({ ...withoutId(row), organizationId })) }));
    await insert(await tx.sentMessage.findMany(inOrg), data => tx.sentMessage.createMany({ data: data.map(row => ({
      ...withoutId(row), organizationId, createdById: optionalUser(row.createdById), recipientQuery: remapJsonId(row.recipientQuery, 'volunteerId', volunteerIds),
    })) }));
    const subscription = await tx.organizationSubscription.findUnique({ where: { organizationId: sourceId } });
    if (subscription) await tx.organizationSubscription.create({ data: { ...subscription, id: randomUUID(), organizationId } });
    await insert(await tx.invoice.findMany(inOrg), data => tx.invoice.createMany({ data: data.map(row => ({ ...row, id: randomUUID(), organizationId, number: `${row.number} (demo ${sandboxId.slice(0, 8)})` })) }));
    const tickets = await tx.supportTicket.findMany(inOrg);
    const ticketIds = textIds(tickets);
    await insert(tickets, data => tx.supportTicket.createMany({ data: data.map(row => ({ ...row, id: ticketIds.get(row.id)!, organizationId, createdById: optionalUser(row.createdById) })) }));
    await insert(await tx.supportTicketReply.findMany({ where: { ticket: { organizationId: sourceId } } }), data => tx.supportTicketReply.createMany({ data: data.map(row => ({ ...row, id: randomUUID(), ticketId: ticketIds.get(row.ticketId)!, authorId: optionalUser(row.authorId) })) }));

    return { sandboxOrganizationId: sandboxId, sandboxUserId };
  }, TX_OPTIONS);
}

async function removePrefixedFiles(directory: string, prefix: string) {
  const names = await readdir(directory).catch(() => [] as string[]);
  await Promise.allSettled(names.filter(name => name.startsWith(prefix)).map(name => unlink(path.join(directory, name))));
}

export async function deleteSandbox(id: string) {
  // Yalnızca kopya kurumlar silinebilir; gerçek bir STK'nın kimliği gelirse hiçbir şey yapılmaz.
  if (!await prisma.organization.count({ where: { id, sandboxOfId: { not: null } } })) return;
  const uploaded = await prisma.formSubmissionFile.findMany({
    where: { submission: { form: { organizationId: id } }, storedName: { not: { startsWith: COPIED_FILE_PREFIX } } }, select: { storedName: true },
  });
  const where = { organizationId: id };
  await prisma.$transaction(async tx => {
    await tx.notification.deleteMany({ where });
    await tx.application.deleteMany({ where });
    await tx.event.deleteMany({ where });
    await tx.form.deleteMany({ where });
    await tx.volunteer.deleteMany({ where });
    await tx.user.deleteMany({ where });
    await tx.organization.delete({ where: { id } });
  }, TX_OPTIONS);
  // Kopyada yüklenen dosyalar da kaldırılır (adları kopyanın kimliğiyle başlar).
  await removeStoredNames(uploaded.map(file => file.storedName));
  await removePrefixedFiles(path.resolve(process.cwd(), config.eventPhotoDir), `${id}-`);
  await removePrefixedFiles(path.resolve(process.cwd(), 'uploads', 'event-posters'), `${id}-`);
}

// Kapanan ya da süresi dolan oturumların kopyaları ile sahipsiz kalmış kopyaları siler.
export async function cleanupSandboxes() {
  const active = await prisma.supportSession.findMany({
    where: { endedAt: null, expiresAt: { gt: new Date() }, sandboxOrganizationId: { not: null } }, select: { sandboxOrganizationId: true },
  });
  const stale = await prisma.organization.findMany({
    where: { sandboxOfId: { not: null }, id: { notIn: active.map(item => item.sandboxOrganizationId!) }, createdAt: { lt: new Date(Date.now() - 5 * 60 * 1000) } },
    select: { id: true },
  });
  for (const { id } of stale) {
    await deleteSandbox(id).catch(error => logger.error('support.sandbox_cleanup_failed', { id, error: error instanceof Error ? error.message : String(error) }));
  }
  return stale.length;
}

export function startSandboxCleanup(intervalMs = 15 * 60 * 1000) {
  const tick = () => { void cleanupSandboxes().catch(error => logger.error('support.sandbox_cleanup_failed', { error: error instanceof Error ? error.message : String(error) })); };
  const timer = setInterval(tick, intervalMs);
  timer.unref?.();
  tick();
  return () => clearInterval(timer);
}
