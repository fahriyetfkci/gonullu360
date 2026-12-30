import { Response } from 'express';
import { z } from 'zod';
import { Prisma, Role } from '@prisma/client';
import prisma from '../db/prisma';
import { AuthRequest } from '../middleware/auth';
import crypto from 'crypto';
import path from 'path';
import { mkdir, writeFile } from 'fs/promises';

const eventId = (value: string | string[]) => {
  const parsed = Number(Array.isArray(value) ? value[0] : value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
};

const defaultTasks = [
  'Gönüllü bilgilendirmesi gerçekleştirildi',
  'Etkinlik alanı düzenlendi',
  'Yeni gönüllüler gruba eklendi',
  'Etkinlik gerçekleştirildi',
  'Etkinlik raporu yazıldı',
];

const reportSchema = z.object({
  summary: z.string().max(10000),
  achievements: z.string().max(10000),
  issues: z.string().max(10000),
  managerEvaluation: z.string().max(10000),
});

const managedEventSchema = z.object({
  name: z.string().trim().min(2).max(160),
  slug: z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(80),
  type: z.enum(['IN_PERSON', 'ONLINE']),
  startsAt: z.string().datetime({ offset: true }),
  endsAt: z.string().datetime({ offset: true }),
  timezone: z.string().trim().min(1).max(64).default('Europe/Istanbul'),
  address: z.string().trim().max(500).nullable().optional(),
  capacity: z.number().int().positive().max(1_000_000).nullable().optional(),
  contactInfo: z.string().trim().max(250).nullable().optional(),
  description: z.string().trim().max(5000).nullable().optional(),
  posterUrl: z.string().max(1000).nullable().optional(),
  posterStorageKey: z.string().max(1000).nullable().optional(),
  registrationFormId: z.union([z.string(), z.number()]).nullable().optional(),
  groupIds: z.array(z.string().min(1).max(128)).min(1).max(50),
}).superRefine((event, context) => {
  if (new Date(event.endsAt) <= new Date(event.startsAt)) context.addIssue({ code: 'custom', path: ['endsAt'], message: 'Bitiş zamanı başlangıç zamanından sonra olmalıdır' });
  if (event.type === 'IN_PERSON' && !event.address?.trim()) context.addIssue({ code: 'custom', path: ['address'], message: 'Fiziksel etkinliklerde adres zorunludur' });
  if (new Set(event.groupIds).size !== event.groupIds.length) context.addIssue({ code: 'custom', path: ['groupIds'], message: 'Aynı grup birden fazla seçilemez' });
});

const managedData = (data: z.infer<typeof managedEventSchema>) => {
  const startsAt = new Date(data.startsAt);
  const endsAt = new Date(data.endsAt);
  return {
    name: data.name, slug: data.slug, type: data.type,
    date: startsAt, time: startsAt.toLocaleTimeString('en-GB', { timeZone: data.timezone, hour: '2-digit', minute: '2-digit' }),
    endTime: endsAt.toLocaleTimeString('en-GB', { timeZone: data.timezone, hour: '2-digit', minute: '2-digit' }),
    startsAt, endsAt, timezone: data.timezone, address: data.type === 'ONLINE' ? null : data.address || null,
    capacity: data.capacity ?? null, contactInfo: data.contactInfo || null, description: data.description || null,
    imageUrl: data.posterUrl || null, posterStorageKey: data.posterStorageKey || null,
    registrationFormId: data.registrationFormId ? Number(data.registrationFormId) : null,
  };
};

async function validateManagedReferences(organizationId: string, data: z.infer<typeof managedEventSchema>) {
  const groupCount = await prisma.eventGroup.count({ where: { organizationId, id: { in: data.groupIds } } });
  if (groupCount !== data.groupIds.length) throw new z.ZodError([{ code: 'custom', path: ['groupIds'], message: 'Seçilen gruplardan biri bu organizasyona ait değil' }]);
  if (data.registrationFormId) {
    const form = await prisma.form.findFirst({ where: { id: Number(data.registrationFormId), organizationId, status: 'published' } });
    if (!form) throw new z.ZodError([{ code: 'custom', path: ['registrationFormId'], message: 'Seçilen kayıt formu bulunamadı veya yayımlanmamış' }]);
  }
}

const provinceEventFields = z.object({
  name: z.string().trim().min(2).max(160),
  startsAt: z.string().datetime({ offset: true }),
  endsAt: z.string().datetime({ offset: true }),
  timezone: z.string().trim().min(1).max(64),
  address: z.string().trim().max(500).nullable().optional(),
  capacity: z.number().int().positive().max(1_000_000).nullable().optional(),
  contactInfo: z.string().trim().max(250).nullable().optional(),
  description: z.string().trim().max(5000).nullable().optional(),
});

const provinceEventCreateSchema = provinceEventFields.extend({
  timezone: provinceEventFields.shape.timezone.default('Europe/Istanbul'),
});

const provinceEventUpdateSchema = provinceEventFields.partial();

function validateProvinceEvent(startsAt: Date, endsAt: Date, type: string, address: string | null | undefined) {
  if (endsAt <= startsAt) throw new z.ZodError([{ code: 'custom', path: ['endsAt'], message: 'Bitiş zamanı başlangıç zamanından sonra olmalıdır' }]);
  if (type === 'IN_PERSON' && !String(address || '').trim()) {
    throw new z.ZodError([{ code: 'custom', path: ['address'], message: 'Fiziksel etkinliklerde adres zorunludur' }]);
  }
}

function provinceEventData(
  data: z.infer<typeof provinceEventCreateSchema>,
  type: string,
) {
  const startsAt = new Date(data.startsAt);
  const endsAt = new Date(data.endsAt);
  return {
    name: data.name,
    type,
    date: startsAt,
    time: startsAt.toLocaleTimeString('en-GB', { timeZone: data.timezone, hour: '2-digit', minute: '2-digit' }),
    endTime: endsAt.toLocaleTimeString('en-GB', { timeZone: data.timezone, hour: '2-digit', minute: '2-digit' }),
    startsAt,
    endsAt,
    timezone: data.timezone,
    address: data.address || null,
    capacity: data.capacity ?? null,
    contactInfo: data.contactInfo || null,
    description: data.description || null,
  };
}

async function uniqueEventSlug(organizationId: string, name: string) {
  const base = name
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i').replace(/ğ/g, 'g').replace(/ü/g, 'u')
    .replace(/ş/g, 's').replace(/ö/g, 'o').replace(/ç/g, 'c')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'etkinlik';
  let slug = base;
  let suffix = 2;
  while (await prisma.event.findFirst({ where: { organizationId, slug }, select: { id: true } })) {
    slug = `${base}-${suffix++}`;
  }
  return slug;
}

function eventProvinceWhere(req: AuthRequest) {
  return req.provinceId ? { provinceId: req.provinceId } : {};
}

export async function options(req: AuthRequest, res: Response) {
  const [groups, forms] = await Promise.all([
    prisma.eventGroup.findMany({ where: { organizationId: req.user!.organizationId }, orderBy: { createdAt: 'asc' } }),
    prisma.form.findMany({ where: { organizationId: req.user!.organizationId, status: 'published' }, select: { id: true, title: true, currentVersion: true }, orderBy: { title: 'asc' } }),
  ]);
  return res.json({ data: { groups, forms: forms.map(form => ({ ...form, publishedVersion: form.currentVersion })) } });
}

export async function createGroup(req: AuthRequest, res: Response) {
  const data = z.object({ name: z.string().trim().min(2).max(80), color: z.string().regex(/^#[0-9a-fA-F]{6}$/) }).parse(req.body);
  const group = await prisma.eventGroup.create({ data: { ...data, organizationId: req.user!.organizationId } });
  return res.status(201).json({ data: group });
}

export async function list(req: AuthRequest, res: Response) {
  const query = z.object({
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().positive().max(100).default(20),
    status: z.enum(['SCHEDULED', 'CANCELLED', 'COMPLETED', 'ARCHIVED']).optional(),
    groupId: z.string().min(1).max(128).optional(),
    search: z.string().trim().max(160).optional(),
  }).parse(req.query);
  const where = {
    organizationId: req.user!.organizationId,
    ...eventProvinceWhere(req),
    ...(query.status ? { status: query.status } : { status: { not: 'ARCHIVED' as const } }),
    ...(query.groupId ? { groups: { some: { groupId: query.groupId } } } : {}),
    ...(query.search ? { OR: [{ name: { contains: query.search, mode: 'insensitive' as const } }, { slug: { contains: query.search, mode: 'insensitive' as const } }] } : {}),
  };
  const [events, total] = await prisma.$transaction([
    prisma.event.findMany({
      where,
      include: { _count: { select: { participants: true } }, groups: { include: { group: true } }, registrationForm: { select: { id: true, title: true, currentVersion: true } } },
      orderBy: [{ startsAt: 'asc' }, { date: 'asc' }, { id: 'asc' }],
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    }),
    prisma.event.count({ where }),
  ]);
  const items = events.map(event => {
    const { _count, groups, registrationForm, ...record } = event;
    return { ...record, participantCount: _count.participants, groups: groups.map(item => item.group), registrationForm: registrationForm ? { ...registrationForm, publishedVersion: registrationForm.currentVersion } : null };
  });
  return res.json({ data: { items, pagination: { page: query.page, limit: query.limit, total } } });
}

export async function overview(req: AuthRequest, res: Response) {
  const organizationId = req.user!.organizationId;
  const provinceWhere = eventProvinceWhere(req);
  const provinceId = req.provinceId ?? null;
  const now = new Date();
  const currentMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const nextMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  const previousMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  const eventScope = { organizationId, ...provinceWhere, status: { not: 'ARCHIVED' as const } };
  const [events, participantCount, currentMonthRows, previousMonthRows, activeVolunteers, participatingActiveVolunteers] = await prisma.$transaction([
    prisma.event.findMany({
      where: eventScope,
      select: { status: true, completed: true, startsAt: true, endsAt: true, date: true, capacity: true },
    }),
    prisma.eventParticipant.count({
      where: { event: eventScope },
    }),
    prisma.eventParticipant.findMany({
      where: { event: { ...eventScope, date: { gte: currentMonthStart, lt: nextMonthStart } } },
      select: { volunteerId: true },
      distinct: ['volunteerId'],
    }),
    prisma.eventParticipant.findMany({
      where: { event: { ...eventScope, date: { gte: previousMonthStart, lt: currentMonthStart } } },
      select: { volunteerId: true },
      distinct: ['volunteerId'],
    }),
    prisma.volunteer.count({ where: { organizationId, active: true, ...(provinceId ? { provinceId } : {}) } }),
    prisma.volunteer.count({
      where: { organizationId, active: true, ...(provinceId ? { provinceId } : {}), participants: { some: { event: eventScope } } },
    }),
  ]);

  const statusCounts = { completed: 0, scheduled: 0, cancelled: 0 };
  for (const event of events) {
    const eventEnd = event.endsAt || event.startsAt || event.date;
    if (event.status === 'CANCELLED') statusCounts.cancelled += 1;
    else if (event.status === 'COMPLETED' || event.completed || eventEnd < now) statusCounts.completed += 1;
    else statusCounts.scheduled += 1;
  }
  const totalEvents = statusCounts.completed + statusCounts.scheduled + statusCounts.cancelled;
  const percentage = (count: number) => totalEvents ? Math.round((count / totalEvents) * 100) : 0;
  const totalCapacity = events.reduce((total, event) => total + (event.capacity || 0), 0);
  const upcomingEvents = statusCounts.scheduled;
  const currentParticipants = new Set(currentMonthRows.map(row => row.volunteerId));
  const previousParticipants = new Set(previousMonthRows.map(row => row.volunteerId));
  const continuing = [...currentParticipants].filter(id => previousParticipants.has(id)).length;
  const newComparedToPreviousMonth = [...currentParticipants].filter(id => !previousParticipants.has(id)).length;
  const notContinuing = [...previousParticipants].filter(id => !currentParticipants.has(id)).length;
  const participationTotal = continuing + newComparedToPreviousMonth + notContinuing;
  const participationPercentage = (count: number) => participationTotal ? Math.round((count / participationTotal) * 100) : 0;
  const monthlyParticipantDifference = currentParticipants.size - previousParticipants.size;
  const monthlyParticipationChange = previousParticipants.size
    ? Math.round((monthlyParticipantDifference / previousParticipants.size) * 100)
    : currentParticipants.size ? 100 : 0;

  return res.json({
    data: {
      totalEvents,
      totalParticipants: participantCount,
      totalCapacity,
      capacityOccupancyRate: totalCapacity ? Math.min(100, Math.round((participantCount / totalCapacity) * 100)) : 0,
      activeVolunteers,
      activeVolunteerParticipationRate: activeVolunteers ? Math.round((participatingActiveVolunteers / activeVolunteers) * 100) : 0,
      upcomingEvents,
      distribution: {
        completed: { count: statusCounts.completed, percentage: percentage(statusCounts.completed) },
        scheduled: { count: statusCounts.scheduled, percentage: percentage(statusCounts.scheduled) },
        cancelled: { count: statusCounts.cancelled, percentage: percentage(statusCounts.cancelled) },
      },
      participationDistribution: {
        comparedToPreviousMonth: {
          count: monthlyParticipantDifference,
          percentage: monthlyParticipationChange,
          direction: monthlyParticipantDifference > 0 ? 'up' : monthlyParticipantDifference < 0 ? 'down' : 'steady',
          currentMonthParticipants: currentParticipants.size,
          previousMonthParticipants: previousParticipants.size,
        },
        continuing: { count: continuing, percentage: participationPercentage(continuing) },
        notContinuing: { count: notContinuing, percentage: participationPercentage(notContinuing) },
      },
    },
  });
}

export async function create(req: AuthRequest, res: Response) {
  if (req.user!.role === Role.IL_SORUMLUSU) {
    if (!req.provinceId) return res.status(403).json({ error: 'İl ataması doğrulanamadı' });
    const data = provinceEventCreateSchema.parse(req.body);
    const startsAt = new Date(data.startsAt);
    const endsAt = new Date(data.endsAt);
    validateProvinceEvent(startsAt, endsAt, 'IN_PERSON', data.address);
    const slug = await uniqueEventSlug(req.user!.organizationId, data.name);
    const event = await prisma.event.create({
      data: {
        ...provinceEventData(data, 'IN_PERSON'),
        slug,
        organizationId: req.user!.organizationId,
        provinceId: req.provinceId,
        createdById: req.user!.id,
      },
      include: { groups: { include: { group: true } }, registrationForm: { select: { id: true, title: true, currentVersion: true } } },
    });
    const { groups, ...record } = event;
    return res.status(201).json({ data: { ...record, groups: groups.map(item => item.group) } });
  }

  const data = managedEventSchema.parse(req.body);
  await validateManagedReferences(req.user!.organizationId, data);
  const event = await prisma.event.create({ data: { ...managedData(data), organizationId: req.user!.organizationId, createdById: req.user!.id, groups: { create: data.groupIds.map(groupId => ({ groupId })) } }, include: { groups: { include: { group: true } }, registrationForm: { select: { id: true, title: true, currentVersion: true } } } });
  const { groups, ...record } = event;
  return res.status(201).json({ data: { ...record, groups: groups.map(item => item.group) } });
}

export async function update(req: AuthRequest, res: Response) {
  const id = eventId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Geçersiz etkinlik numarası' });

  if (req.user!.role === Role.IL_SORUMLUSU) {
    if (!req.provinceId) return res.status(403).json({ error: 'İl ataması doğrulanamadı' });
    const existing = await prisma.event.findFirst({
      where: { id, organizationId: req.user!.organizationId, provinceId: req.provinceId },
    });
    if (!existing) return res.status(404).json({ error: 'Etkinlik bulunamadı' });

    const data = provinceEventUpdateSchema.parse(req.body);
    const startsAt = data.startsAt
      ? new Date(data.startsAt)
      : existing.startsAt ?? new Date(`${existing.date.toISOString().slice(0, 10)}T${existing.time || '09:00'}:00+03:00`);
    const endsAt = data.endsAt
      ? new Date(data.endsAt)
      : existing.endsAt ?? new Date(`${existing.date.toISOString().slice(0, 10)}T${existing.endTime || existing.time || '10:00'}:00+03:00`);
    const timezone = data.timezone ?? existing.timezone;
    const address = data.address !== undefined ? data.address : existing.address;
    validateProvinceEvent(startsAt, endsAt, existing.type, address);

    const event = await prisma.event.update({
      where: { id },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        startsAt,
        endsAt,
        date: startsAt,
        time: startsAt.toLocaleTimeString('en-GB', { timeZone: timezone, hour: '2-digit', minute: '2-digit' }),
        endTime: endsAt.toLocaleTimeString('en-GB', { timeZone: timezone, hour: '2-digit', minute: '2-digit' }),
        ...(data.timezone !== undefined ? { timezone } : {}),
        ...(data.address !== undefined ? { address: data.address || null } : {}),
        ...(data.capacity !== undefined ? { capacity: data.capacity ?? null } : {}),
        ...(data.contactInfo !== undefined ? { contactInfo: data.contactInfo || null } : {}),
        ...(data.description !== undefined ? { description: data.description || null } : {}),
      },
      include: { groups: { include: { group: true } }, registrationForm: { select: { id: true, title: true, currentVersion: true } } },
    });
    const { groups, ...record } = event;
    return res.json({ data: { ...record, groups: groups.map(item => item.group) } });
  }

  const data = managedEventSchema.parse(req.body);
  await validateManagedReferences(req.user!.organizationId, data);
  const owned = await prisma.event.count({ where: { id, organizationId: req.user!.organizationId } });
  if (!owned) return res.status(404).json({ error: 'Etkinlik bulunamadı' });
  const event = await prisma.$transaction(async transaction => {
    await transaction.eventGroupAssignment.deleteMany({ where: { eventId: id } });
    return transaction.event.update({ where: { id }, data: { ...managedData(data), groups: { create: data.groupIds.map(groupId => ({ groupId })) } }, include: { groups: { include: { group: true } } } });
  });
  const { groups, ...record } = event;
  return res.json({ data: { ...record, groups: groups.map(item => item.group) } });
}

export async function remove(req: AuthRequest, res: Response) {
  const id = eventId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Geçersiz etkinlik numarası' });
  const result = await prisma.event.updateMany({ where: { id, organizationId: req.user!.organizationId }, data: { status: 'ARCHIVED' } });
  if (!result.count) return res.status(404).json({ error: 'Etkinlik bulunamadı' });
  return res.json({ data: await prisma.event.findUnique({ where: { id } }) });
}

export async function uploadPoster(req: AuthRequest, res: Response) {
  if (!req.file) return res.status(400).json({ error: 'Afiş dosyası zorunludur' });
  const signature = req.file.mimetype === 'image/png' ? [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] : [0xff, 0xd8, 0xff];
  if (!signature.every((byte, index) => req.file!.buffer[index] === byte)) {
    return res.status(400).json({ error: 'Yalnızca geçerli PNG veya JPEG afişleri yüklenebilir' });
  }
  const extension = req.file.mimetype === 'image/png' ? '.png' : '.jpg';
  const storedName = `${req.user!.organizationId}-${crypto.randomUUID()}${extension}`;
  const directory = path.resolve(process.cwd(), 'uploads', 'event-posters');
  const destination = path.resolve(directory, storedName);
  if (!destination.startsWith(`${directory}${path.sep}`)) return res.status(400).json({ error: 'Geçersiz afiş yolu' });
  await mkdir(directory, { recursive: true });
  await writeFile(destination, req.file.buffer, { flag: 'wx' });
  const imageUrl = `${req.protocol}://${req.get('host')}/uploads/event-posters/${storedName}`;
  return res.status(201).json({ data: { posterUrl: imageUrl, posterStorageKey: `event-posters/${storedName}` } });
}

async function findOwnedEvent(id: number, organizationId: string, provinceId?: number | null) {
  return prisma.event.findFirst({
    where: { id, organizationId, ...(provinceId ? { provinceId } : {}) },
    include: {
      tasks: { orderBy: [{ position: 'asc' }, { id: 'asc' }] },
      participants: {
        where: { volunteer: { organizationId, ...(provinceId ? { provinceId } : {}) } },
        orderBy: { id: 'desc' },
        include: { volunteer: { select: { id: true, name: true, createdAt: true, profile: { select: { volunteerCode: true } } } } },
      },
    },
  });
}

function toAttendanceHours(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const parsed = Number(String(value));
  return Number.isFinite(parsed) ? parsed : null;
}

const MAX_ATTENDANCE_HOURS = 24;
const hasAtMostTwoDecimals = (value: number) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-8;

const participantScopeWhere = (req: AuthRequest, eventIdValue: number, participantId: number) => {
  const organizationId = req.user!.organizationId;
  const provinceId = req.provinceId ?? null;
  return {
    id: participantId,
    eventId: eventIdValue,
    event: { organizationId, ...(provinceId ? { provinceId } : {}) },
    volunteer: { organizationId, ...(provinceId ? { provinceId } : {}) },
  };
};

const serializeParticipantRecord = (item: {
  id: number;
  volunteerId: number;
  eventId: number;
  attended: boolean | null;
  attendanceHours: unknown;
}) => ({
  id: item.id,
  volunteerId: item.volunteerId,
  eventId: item.eventId,
  attended: item.attended,
  attendanceHours: toAttendanceHours(item.attendanceHours),
});

function serialize(event: NonNullable<Awaited<ReturnType<typeof findOwnedEvent>>>) {
  const applications = event.participants.map(item => ({
    id: item.id,
    volunteerId: item.volunteer.id,
    volunteerCode: item.volunteer.profile?.volunteerCode || `#${String(item.volunteer.id).padStart(5, '0')}`,
    name: item.volunteer.name,
    appliedAt: item.volunteer.createdAt,
    attended: item.attended,
    attendanceHours: toAttendanceHours(item.attendanceHours),
  }));
  return {
    id: event.id,
    name: event.name,
    date: event.date,
    time: event.time || '13:00',
    groupName: event.groupName || 'Genel',
    imageUrl: event.imageUrl,
    notes: event.notes || '',
    slug: event.slug,
    endTime: event.endTime,
    startsAt: event.startsAt,
    endsAt: event.endsAt,
    timezone: event.timezone,
    type: event.type,
    address: event.address,
    capacity: event.capacity,
    contactInfo: event.contactInfo,
    description: event.description,
    completed: event.completed,
    target: event.target,
    activeApplications: applications.length,
    participantCount: applications.length,
    firstApplications: applications.filter(item => item.appliedAt.getTime() === Math.min(...applications.map(row => row.appliedAt.getTime()))).length,
    applications,
    tasks: event.tasks,
  };
}

export async function latest(req: AuthRequest, res: Response) {
  const provinceId = req.provinceId ?? null;
  const isProvinceManager = req.user!.role === Role.IL_SORUMLUSU;
  const row = await prisma.event.findFirst({ where: { organizationId: req.user!.organizationId, ...(provinceId ? { provinceId } : {}) }, orderBy: [{ date: 'desc' }, { id: 'desc' }] });
  if (!row) return res.status(404).json({ error: 'Etkinlik bulunamadı' });
  let event = await findOwnedEvent(row.id, req.user!.organizationId, provinceId);
  if (!isProvinceManager && !event!.tasks.length) {
    await prisma.eventTask.createMany({ data: defaultTasks.map((title, position) => ({ eventId: row.id, title, position })) });
    event = await findOwnedEvent(row.id, req.user!.organizationId, provinceId);
  }
  const payload = serialize(event!);
  if (isProvinceManager) payload.tasks = [];
  return res.json({ data: payload });
}

export async function detail(req: AuthRequest, res: Response) {
  const id = eventId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Geçersiz etkinlik numarası' });
  const provinceId = req.provinceId ?? null;
  let event = await findOwnedEvent(id, req.user!.organizationId, provinceId);
  if (!event) return res.status(404).json({ error: 'Etkinlik bulunamadı' });
  // Varsayılan görevler sunucu tarafında oluşturulur; IL yalnızca görüntüler, yazma yetkisi yoktur.
  if (!event.tasks.length) {
    await prisma.eventTask.createMany({ data: defaultTasks.map((title, position) => ({ eventId: id, title, position })) });
    event = await findOwnedEvent(id, req.user!.organizationId, provinceId);
  }
  return res.json({ data: serialize(event!) });
}

export async function updateNotes(req: AuthRequest, res: Response) {
  const id = eventId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Geçersiz etkinlik numarası' });
  const { notes } = z.object({ notes: z.string().max(5000) }).parse(req.body);
  const result = await prisma.event.updateMany({ where: { id, organizationId: req.user!.organizationId, ...eventProvinceWhere(req) }, data: { notes } });
  if (!result.count) return res.status(404).json({ error: 'Etkinlik bulunamadı' });
  return res.json({ notes });
}

export async function updateTask(req: AuthRequest, res: Response) {
  const id = eventId(req.params.id);
  const taskId = eventId(req.params.taskId);
  if (!id || !taskId) return res.status(400).json({ error: 'Geçersiz etkinlik veya görev numarası' });
  const { completed } = z.object({ completed: z.boolean() }).parse(req.body);
  const task = await prisma.eventTask.findFirst({ where: { id: taskId, eventId: id, event: { organizationId: req.user!.organizationId, ...eventProvinceWhere(req) } } });
  if (!task) return res.status(404).json({ error: 'Görev bulunamadı' });
  const updated = await prisma.eventTask.update({ where: { id: taskId }, data: { completed } });
  return res.json({ data: updated });
}

export async function updateParticipantAttendance(req: AuthRequest, res: Response) {
  const id = eventId(req.params.id);
  const participantId = eventId(req.params.participantId);
  if (!id || !participantId) return res.status(400).json({ error: 'Geçersiz etkinlik veya katılımcı numarası' });
  const attended = req.body?.attended;
  if (!(attended === true || attended === false || attended === null)) {
    return res.status(400).json({ error: 'attended true, false veya null olmalıdır' });
  }

  const result = await prisma.eventParticipant.updateMany({
    where: participantScopeWhere(req, id, participantId),
    data: { attended },
  });
  if (!result.count) return res.status(404).json({ error: 'Katılımcı bulunamadı' });

  const updated = await prisma.eventParticipant.findFirst({
    where: { id: participantId, eventId: id },
    select: { id: true, volunteerId: true, eventId: true, attended: true, attendanceHours: true },
  });
  if (!updated) return res.status(404).json({ error: 'Katılımcı bulunamadı' });
  return res.json({ data: serializeParticipantRecord(updated) });
}

export async function updateParticipantHours(req: AuthRequest, res: Response) {
  const id = eventId(req.params.id);
  const participantId = eventId(req.params.participantId);
  if (!id || !participantId) return res.status(400).json({ error: 'Geçersiz etkinlik veya katılımcı numarası' });
  const data = z.object({
    attendanceHours: z.union([
      z.null(),
      z.number().finite()
        .min(0, 'Katılım saati 0 veya daha büyük olmalıdır')
        .max(MAX_ATTENDANCE_HOURS, 'Katılım saati 24 veya daha küçük olmalıdır')
        .refine(hasAtMostTwoDecimals, 'Katılım saati en fazla iki ondalık basamak içerebilir'),
    ]),
  }).strict().parse(req.body);

  const value = data.attendanceHours === null ? null : new Prisma.Decimal(data.attendanceHours.toFixed(2));
  const result = await prisma.eventParticipant.updateMany({
    where: participantScopeWhere(req, id, participantId),
    data: { attendanceHours: value },
  });
  if (!result.count) return res.status(404).json({ error: 'Katılımcı bulunamadı' });

  const updated = await prisma.eventParticipant.findFirst({
    where: { id: participantId, eventId: id },
    select: { id: true, volunteerId: true, eventId: true, attended: true, attendanceHours: true },
  });
  if (!updated) return res.status(404).json({ error: 'Katılımcı bulunamadı' });
  return res.json({ data: serializeParticipantRecord(updated) });
}

const participantInclude = { volunteer: { select: { id: true, name: true, profile: { select: { volunteerCode: true } } } } } as const;
const serializeParticipant = (item: { id: number; attended: boolean | null; attendanceHours?: unknown; volunteer: { id: number; name: string; profile: { volunteerCode: string | null } | null } }) => ({
  id: item.id,
  volunteerId: item.volunteer.id,
  volunteerCode: item.volunteer.profile?.volunteerCode || `#${String(item.volunteer.id).padStart(5, '0')}`,
  name: item.volunteer.name,
  attended: item.attended,
  attendanceHours: toAttendanceHours(item.attendanceHours),
});

// ADMIN tüm organizasyondan, IL yalnızca kendi ilindeki etkinlik ve gönüllüyle ekleyebilir.
export async function addParticipant(req: AuthRequest, res: Response) {
  const id = eventId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Geçersiz etkinlik numarası' });
  const { volunteerId } = z.object({ volunteerId: z.coerce.number().int().positive() }).parse(req.body);
  const organizationId = req.user!.organizationId;
  const provinceId = req.provinceId ?? null;

  const event = await prisma.event.findFirst({ where: { id, organizationId, ...(provinceId ? { provinceId } : {}) }, select: { id: true } });
  if (!event) return res.status(404).json({ error: 'Etkinlik bulunamadı' });
  const volunteer = await prisma.volunteer.findFirst({ where: { id: volunteerId, organizationId, ...(provinceId ? { provinceId } : {}) }, select: { id: true } });
  if (!volunteer) return res.status(404).json({ error: 'Gönüllü bulunamadı' });

  const exists = await prisma.eventParticipant.findUnique({ where: { volunteerId_eventId: { volunteerId, eventId: id } }, select: { id: true } });
  if (exists) return res.status(409).json({ error: 'Gönüllü zaten etkinliğe kayıtlı' });

  const item = await prisma.eventParticipant.create({ data: { eventId: id, volunteerId }, include: participantInclude });
  return res.status(201).json({ data: serializeParticipant(item) });
}

export async function removeParticipant(req: AuthRequest, res: Response) {
  const id = eventId(req.params.id);
  const participantId = eventId(req.params.participantId);
  if (!id || !participantId) return res.status(400).json({ error: 'Geçersiz etkinlik veya katılımcı numarası' });
  const organizationId = req.user!.organizationId;
  const provinceId = req.provinceId ?? null;

  const event = await prisma.event.findFirst({ where: { id, organizationId, ...(provinceId ? { provinceId } : {}) }, select: { id: true } });
  if (!event) return res.status(404).json({ error: 'Etkinlik bulunamadı' });
  const participant = await prisma.eventParticipant.findFirst({
    where: { id: participantId, eventId: id, volunteer: { organizationId, ...(provinceId ? { provinceId } : {}) } },
    select: { id: true },
  });
  if (!participant) return res.status(404).json({ error: 'Katılımcı bulunamadı' });

  await prisma.eventParticipant.delete({ where: { id: participantId } });
  return res.json({ message: 'Katılımcı çıkarıldı' });
}

// Toplu yoklama: yetki kapsamı dışındaki katılımcılar sessizce atlanır, yalnızca erişilebilenler güncellenir.
export async function updateParticipantsAttendance(req: AuthRequest, res: Response) {
  const id = eventId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Geçersiz etkinlik numarası' });
  const data = z.object({
    participantIds: z.array(z.coerce.number().int().positive()).min(1).max(500),
    attended: z.boolean().nullable(),
  }).parse(req.body);
  const organizationId = req.user!.organizationId;
  const provinceId = req.provinceId ?? null;

  const event = await prisma.event.findFirst({ where: { id, organizationId, ...(provinceId ? { provinceId } : {}) }, select: { id: true } });
  if (!event) return res.status(404).json({ error: 'Etkinlik bulunamadı' });

  const participantIds = [...new Set(data.participantIds)];
  const result = await prisma.eventParticipant.updateMany({
    where: { id: { in: participantIds }, eventId: id, volunteer: { organizationId, ...(provinceId ? { provinceId } : {}) } },
    data: { attended: data.attended },
  });
  return res.json({ data: { updated: result.count } });
}

export async function createTask(req: AuthRequest, res: Response) {
  const id = eventId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Geçersiz etkinlik numarası' });
  const { title } = z.object({ title: z.string().trim().min(1).max(200) }).parse(req.body);
  const event = await prisma.event.findFirst({ where: { id, organizationId: req.user!.organizationId, ...eventProvinceWhere(req) }, select: { id: true } });
  if (!event) return res.status(404).json({ error: 'Etkinlik bulunamadı' });
  const last = await prisma.eventTask.findFirst({ where: { eventId: id }, orderBy: { position: 'desc' }, select: { position: true } });
  const task = await prisma.eventTask.create({ data: { eventId: id, title, position: (last?.position ?? -1) + 1 } });
  return res.status(201).json({ data: task });
}

export async function updateTaskDetails(req: AuthRequest, res: Response) {
  const id = eventId(req.params.id);
  const taskId = eventId(req.params.taskId);
  if (!id || !taskId) return res.status(400).json({ error: 'Geçersiz etkinlik veya görev numarası' });
  const data = z.object({ title: z.string().trim().min(1).max(200).optional(), completed: z.boolean().optional() }).parse(req.body);
  const task = await prisma.eventTask.findFirst({ where: { id: taskId, eventId: id, event: { organizationId: req.user!.organizationId, ...eventProvinceWhere(req) } }, select: { id: true } });
  if (!task) return res.status(404).json({ error: 'Görev bulunamadı' });
  return res.json({ data: await prisma.eventTask.update({ where: { id: taskId }, data }) });
}

export async function deleteTask(req: AuthRequest, res: Response) {
  const id = eventId(req.params.id);
  const taskId = eventId(req.params.taskId);
  if (!id || !taskId) return res.status(400).json({ error: 'Geçersiz etkinlik veya görev numarası' });
  const task = await prisma.eventTask.findFirst({ where: { id: taskId, eventId: id, event: { organizationId: req.user!.organizationId, ...eventProvinceWhere(req) } }, select: { id: true } });
  if (!task) return res.status(404).json({ error: 'Görev bulunamadı' });
  await prisma.eventTask.delete({ where: { id: taskId } });
  return res.json({ message: 'Görev silindi' });
}

export async function getReport(req: AuthRequest, res: Response) {
  const id = eventId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Geçersiz etkinlik numarası' });
  const event = await prisma.event.findFirst({
    where: { id, organizationId: req.user!.organizationId },
    select: {
      id: true, name: true, date: true, target: true, completed: true,
      _count: { select: { participants: true } }, report: true,
    },
  });
  if (!event) return res.status(404).json({ error: 'Etkinlik bulunamadı' });
  return res.json({
    event: { id: event.id, name: event.name, date: event.date, target: event.target, completed: event.completed, participantCount: event._count.participants },
    report: event.report || { summary: '', achievements: '', issues: '', managerEvaluation: '', updatedAt: null },
  });
}

export async function saveReport(req: AuthRequest, res: Response) {
  const id = eventId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Geçersiz etkinlik numarası' });
  const data = reportSchema.parse(req.body);
  const owned = await prisma.event.count({ where: { id, organizationId: req.user!.organizationId } });
  if (!owned) return res.status(404).json({ error: 'Etkinlik bulunamadı' });
  const report = await prisma.eventReport.upsert({ where: { eventId: id }, create: { eventId: id, ...data }, update: data });
  return res.json(report);
}
