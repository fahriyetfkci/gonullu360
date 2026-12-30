import { Router, Request } from 'express';
import { Prisma, Role } from '@prisma/client';
import prisma from '../db/prisma';
import { getVolunteerProfile, updateVolunteerProfile, VolunteerProfileUpdate } from '../db/volunteerProfileService';
import { authMiddleware, requireManager, requireProvinceStaff } from '../middleware/auth';
import { organizationContext, OrganizationRequest } from '../middleware/organization';
import { provinceScope } from '../middleware/provinceScope';
import { EDUCATION_INSTITUTION_PERIOD, educationInstitutionStats } from '../data/educationInstitutionStats';
import { syncEducationInstitutionStats } from '../services/educationStatsSync';
import { educationSyncResponseSchema, volunteerMapResponseSchema } from '../schemas/volunteerMap';
import { normalizeEducationLevel } from '../utils/education';
import { normalizeVolunteerImportRows } from '../db/volunteerImport';
import { LANGUAGES, LANGUAGE_LEVELS } from '../shared/languages';

const router = Router();
// Gönüllü yönetimi uçlarının tamamı oturum ister; demo/token olmadan organizasyon fallback erişimi yoktur.
router.use(authMiddleware);
router.use(organizationContext);
router.use(provinceScope);

type StoredEducationStat = {
  city: string;
  studentCount: number;
  mebStudentCount: number;
  higherEducationStudentCount: number;
  universities: number;
  middleSchools: number;
  highSchools: number;
  vocationalHighSchools: number;
  period: string;
  syncStatus: string;
  syncError: string | null;
  lastAttemptAt: Date | null;
  syncedAt: Date;
};
const educationStatReader = prisma.educationInstitutionStat as unknown as {
  findMany(args: { orderBy: { city: 'asc' } }): Promise<StoredEducationStat[]>;
};

function pageParams(req: Request, defaultLimit: number) {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || defaultLimit));
  return { page, limit, skip: (page - 1) * limit };
}

type VolunteerDtoItem = {
  id: number;
  name: string;
  city: string;
  gender: string;
  age: number;
  education: string;
  active: boolean;
  provinceId: number | null;
  createdAt: Date;
  profile?: { phone: string | null; email: string | null; birthDate: Date | null; volunteerCode: string | null; address?: string | null } | null;
  province?: { name: string } | null;
  participants?: Array<{ attendanceHours?: unknown; attended?: boolean | null }>;
};

const volunteerInclude = {
  profile: { select: { phone: true, email: true, birthDate: true, volunteerCode: true, address: true } },
  province: { select: { name: true } },
  participants: { select: { attendanceHours: true, attended: true } },
} as const;

function attendanceHoursTotal(participants: VolunteerDtoItem['participants']): number {
  const total = (participants ?? []).reduce((sum, participant) => {
    if (participant.attendanceHours === null || participant.attendanceHours === undefined) return sum;
    const hours = Number(participant.attendanceHours);
    return Number.isFinite(hours) && hours > 0 ? sum + hours : sum;
  }, 0);
  return Math.round(total * 100) / 100;
}

function volunteerDto(item: VolunteerDtoItem) {
  return {
    id: item.id,
    name: item.name,
    city: item.city,
    gender: item.gender,
    age: item.age,
    education: item.education,
    active: item.active ? 1 : 0,
    provinceId: item.provinceId,
    provinceName: item.province?.name ?? null,
    date: item.createdAt,
    createdAt: item.createdAt,
    volunteerCode: item.profile?.volunteerCode ?? `#${String(item.id).padStart(5, '0')}`,
    phone: item.profile?.phone ?? null,
    email: item.profile?.email ?? null,
    birthDate: item.profile?.birthDate ?? null,
    district: null,
    eventCount: item.participants?.length ?? 0,
    totalAttendanceHours: attendanceHoursTotal(item.participants),
  };
}

const normalizePhone = (value: unknown) => String(value ?? '').replace(/\D/g, '').slice(-10);
const normalizeEmail = (value: unknown) => String(value ?? '').trim().toLowerCase();
const isValidEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
const isValidPhone = (value: string) => {
  const digits = String(value).replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 15;
};
const parseAge = (value: unknown) => {
  const age = Number(value);
  return Number.isInteger(age) && age >= 10 && age <= 100 ? age : null;
};

type DuplicateVolunteer = { id: number; name: string; matchedFields: string[] };

async function findDuplicateVolunteers(
  organizationId: string,
  provinceId: number | null,
  phone: unknown,
  email: unknown,
  excludeId?: number,
): Promise<DuplicateVolunteer[]> {
  const phoneKey = normalizePhone(phone);
  const emailKey = normalizeEmail(email);
  if (!phoneKey && !emailKey) return [];

  const rows = await prisma.volunteer.findMany({
    where: {
      organizationId,
      ...(provinceId ? { provinceId } : {}),
      ...(excludeId ? { id: { not: excludeId } } : {}),
      profile: { isNot: null },
    },
    select: { id: true, name: true, profile: { select: { phone: true, email: true } } },
  });

  return rows.flatMap((row) => {
    const matchedFields: string[] = [];
    if (phoneKey && normalizePhone(row.profile?.phone) === phoneKey) matchedFields.push('phone');
    if (emailKey && normalizeEmail(row.profile?.email) === emailKey) matchedFields.push('email');
    return matchedFields.length ? [{ id: row.id, name: row.name, matchedFields }] : [];
  });
}

// Gruplama/global arama yalnızca merkezi yöneticiye açıktır; IL kendi listesini /volunteers üzerinden kullanır.
router.get('/grouped', requireManager, async (req: OrganizationRequest, res) => {
  const { page, limit, skip } = pageParams(req, 50);
  const search = String(req.query.search || '');
  const status = String(req.query.status || '');
  const rawEducation = String(req.query.education || '');
  const education = rawEducation ? normalizeEducationLevel(rawEducation) : '';
  const sortField = String(req.query.sortField || 'applicationDate');
  const sortColumn = sortField === 'fullName' ? 'name' : 'date';
  const sortDirection = String(req.query.sortDirection || 'desc').toLowerCase() === 'asc' ? 'ASC' : 'DESC';
  const startDate = req.query.startDate ? new Date(`${req.query.startDate}T00:00:00Z`) : null;
  const endDate = req.query.endDate ? new Date(`${req.query.endDate}T23:59:59Z`) : null;
  const includeVolunteers = !status || status === 'Aktif Gönüllü';
  const includeApplications = !status || status === 'İşlem Bekliyor' || status === 'Reddedildi';

  const values: unknown[] = [];
  const parameter = (value: unknown) => {
    values.push(value);
    return `$${values.length}`;
  };
  const provinceParam = req.provinceId ? parameter(req.provinceId) : null;
  const conditions = (statusExpression: string) => {
    const searchParam = parameter(`${search}%`);
    const clauses = [`organization_id = ${parameter(req.organizationId!)}`, `(name ILIKE ${searchParam} OR education ILIKE ${searchParam} OR ${statusExpression} ILIKE ${searchParam})`];
    if (provinceParam) clauses.push(`province_id = ${provinceParam}`);
    if (education) clauses.push(`education = ${parameter(education)}`);
    if (startDate) clauses.push(`created_at >= ${parameter(startDate)}`);
    if (endDate) clauses.push(`created_at <= ${parameter(endDate)}`);
    return clauses.join(' AND ');
  };
  const relevance = (statusExpression: string) => {
    if (!search) return '0';
    const prefixParam = parameter(`${search}%`);
    return `CASE
      WHEN name ILIKE ${prefixParam} THEN 0
      WHEN education ILIKE ${prefixParam} THEN 1
      WHEN ${statusExpression} ILIKE ${prefixParam} THEN 2
      ELSE 3
    END`;
  };

  const parts: string[] = [];
  if (includeVolunteers) {
    parts.push(`
      SELECT 'volunteer_' || id AS key, name, education, created_at AS date,
             'Aktif Gönüllü' AS status, ${relevance("'Aktif Gönüllü'")} AS relevance
      FROM volunteers
      WHERE ${conditions("'Aktif Gönüllü'")}`);
  }
  if (includeApplications) {
    let applicationConditions = conditions('status');
    if (status) applicationConditions += ` AND status = ${parameter(status)}`;
    parts.push(`
      SELECT 'application_' || id AS key, name, education, created_at AS date, status,
             ${relevance('status')} AS relevance
      FROM applications
      WHERE ${applicationConditions}`);
  }
  if (!parts.length) {
    return res.json({ volunteers: [], pagination: { total: 0, page, limit, totalPages: 0 } });
  }

  const union = parts.join(' UNION ALL ');
  const selectedOrder = sortColumn === 'name'
    ? `name ${sortDirection}, date ASC, education ASC, key ASC`
    : `date ${sortDirection}, name ASC, education ASC, key ASC`;
  const orderBy = search
    ? `relevance ASC, ${selectedOrder}`
    : selectedOrder;
  const rowsQuery = `SELECT key, name, education, date, status FROM (${union}) AS grouped ORDER BY ${orderBy} LIMIT ${parameter(limit)} OFFSET ${parameter(skip)}`;
  const volunteers = await prisma.$queryRawUnsafe<Array<{ key: string; name: string; education: string; date: Date; status: string }>>(rowsQuery, ...values);

  // LIMIT ve OFFSET parametreleri sayım sorgusuna ait değildir.
  const countValues = values.slice(0, -2);
  const count = await prisma.$queryRawUnsafe<Array<{ total: bigint }>>(
    `SELECT COUNT(*) AS total FROM (${union}) AS grouped`,
    ...countValues,
  );
  const total = Number(count[0]?.total ?? 0);
  return res.json({ volunteers, pagination: { total, page, limit, totalPages: Math.ceil(total / limit) } });
});

router.get('/map', requireManager, async (req: OrganizationRequest, res) => {
  const organizationId = req.organizationId!;
  const [cityGroups, participationRows, storedEducationStats] = await Promise.all([
    prisma.volunteer.groupBy({
      by: ['city'],
      where: { organizationId, city: { not: '' }, ...(req.provinceId ? { provinceId: req.provinceId } : {}) },
      _count: { _all: true },
      orderBy: { city: 'asc' },
    }),
    prisma.$queryRaw<Array<{ city: string; eventCount: bigint }>>`
      SELECT v.city, COUNT(DISTINCT ep.event_id) AS "eventCount"
      FROM volunteers v
      LEFT JOIN event_participants ep ON ep.volunteer_id = v.id
      WHERE v.organization_id = ${organizationId} AND v.city <> ''
        AND (${req.provinceId ?? null}::int IS NULL OR v.province_id = ${req.provinceId ?? null})
      GROUP BY v.city`,
    educationStatReader.findMany({ orderBy: { city: 'asc' } }),
  ]);

  const availableEducationStats = storedEducationStats.length === 81
    ? Object.fromEntries(storedEducationStats.map(item => [item.city, {
      studentCount: item.studentCount,
      mebStudentCount: item.mebStudentCount,
      higherEducationStudentCount: item.higherEducationStudentCount,
      universities: item.universities,
      middleSchools: item.middleSchools,
      highSchools: item.highSchools,
      vocationalHighSchools: item.vocationalHighSchools,
    }]))
    : Object.fromEntries(Object.entries(educationInstitutionStats).map(([city, values]) => [city, {
      ...values,
      studentCount: 0,
      mebStudentCount: 0,
      higherEducationStudentCount: 0,
    }]));
  const educationInstitutionPeriod = storedEducationStats[0]?.period ?? EDUCATION_INSTITUTION_PERIOD;
  const educationStatsSyncedAt = storedEducationStats.length ? storedEducationStats.reduce(
    (latest, item) => item.syncedAt > latest ? item.syncedAt : latest,
    storedEducationStats[0].syncedAt,
  ) : null;
  const educationSyncStatus = storedEducationStats[0]?.syncStatus ?? 'not_started';
  const educationSyncError = storedEducationStats[0]?.syncError ?? null;
  const educationSyncLastAttemptAt = storedEducationStats[0]?.lastAttemptAt ?? null;

  const cities = Object.entries(availableEducationStats).map(([city, educationInstitutions]) => {
    const group = cityGroups.find(item => item.city === city);
    const eventCount = Number(participationRows.find(item => item.city === city)?.eventCount ?? 0);
    return {
      city,
      volunteerCount: group?._count._all ?? 0,
      studentCount: educationInstitutions.studentCount,
      mebStudentCount: educationInstitutions.mebStudentCount,
      higherEducationStudentCount: educationInstitutions.higherEducationStudentCount,
      monthlyAverageEvents: Number((eventCount / 12).toFixed(1)),
      educationInstitutions: {
        universities: educationInstitutions.universities,
        middleSchools: educationInstitutions.middleSchools,
        highSchools: educationInstitutions.highSchools,
        vocationalHighSchools: educationInstitutions.vocationalHighSchools,
      },
    };
  });
  const responsePayload = volunteerMapResponseSchema.parse({
    cities,
    educationInstitutionPeriod,
    educationStatsSyncedAt,
    educationSyncStatus,
    educationSyncError,
    educationSyncLastAttemptAt,
    totalVolunteers: cities.reduce((sum, city) => sum + city.volunteerCount, 0),
  });
  return res.json(responsePayload);
});

router.post('/map/sync', requireManager, async (_req, res) => {
  try {
    await syncEducationInstitutionStats();
    return res.json(educationSyncResponseSchema.parse({ message: 'Eğitim istatistikleri güncellendi.' }));
  } catch (error) {
    return res.status(502).json({
      error: 'Resmî eğitim istatistikleri şu anda güncellenemedi.',
      detail: error instanceof Error ? error.message : String(error),
    });
  }
});

router.get('/', requireProvinceStaff, async (req: OrganizationRequest, res) => {
  const { page, limit, skip } = pageParams(req, 10);
  const search = String(req.query.search || '').trim();
  const city = String(req.query.city || '').trim();
  const gender = String(req.query.gender || '').trim();
  const ageRange = String(req.query.ageRange || '').trim();
  const rawEducation = String(req.query.education || '').trim();
  const education = rawEducation ? normalizeEducationLevel(rawEducation) : '';
  const status = String(req.query.status || '').trim();
  const startDateValue = String(req.query.startDate || '').trim();
  const endDateValue = String(req.query.endDate || '').trim();
  const sortField = String(req.query.sortField || 'applicationDate');
  const sortDirection = String(req.query.sortDirection || 'desc').toLowerCase() === 'asc' ? 'asc' : 'desc';

  let age: { gte?: number; lte?: number } | undefined;
  if (ageRange === '17-25') age = { gte: 17, lte: 25 };
  if (ageRange === '26-35') age = { gte: 26, lte: 35 };
  if (ageRange === '36-45') age = { gte: 36, lte: 45 };
  if (ageRange === '46+') age = { gte: 46 };

  let active: boolean | undefined;
  if (status === 'Aktif Gönüllü' || status === 'Aktif') active = true;
  if (status === 'Pasif Gönüllü' || status === 'Pasif') active = false;

  const startDate = startDateValue ? new Date(`${startDateValue}T00:00:00.000Z`) : null;
  const endDate = endDateValue ? new Date(`${endDateValue}T23:59:59.999Z`) : null;
  const validStartDate = startDate && !Number.isNaN(startDate.getTime()) ? startDate : null;
  const validEndDate = endDate && !Number.isNaN(endDate.getTime()) ? endDate : null;

  const searchDigits = search.replace(/\D/g, '');
  let normalizedPhoneIds: number[] = [];
  if (search && searchDigits.length >= 3) {
    // Telefon aramasında boşluk/tire gibi biçim farklarını eşitlemek için rakamları karşılaştır.
    const phoneRows = await prisma.$queryRaw<Array<{ id: number }>>(Prisma.sql`
      SELECT v."id"
      FROM "volunteers" v
      LEFT JOIN "volunteer_profiles" vp ON vp."volunteer_id" = v."id"
      WHERE v."organization_id" = ${req.organizationId!}
        ${req.provinceId ? Prisma.sql`AND v."province_id" = ${req.provinceId}` : Prisma.empty}
        AND regexp_replace(COALESCE(vp."phone", ''), '[^0-9]', '', 'g') LIKE ${`%${searchDigits}%`}
      LIMIT 500
    `);
    normalizedPhoneIds = phoneRows.map((row) => Number(row.id));
  }

  const searchClause = search ? {
    OR: [
      { name: { contains: search, mode: 'insensitive' as const } },
      { profile: { is: { phone: { contains: search, mode: 'insensitive' as const } } } },
      { profile: { is: { email: { contains: search, mode: 'insensitive' as const } } } },
      { profile: { is: { volunteerCode: { contains: search, mode: 'insensitive' as const } } } },
      ...(normalizedPhoneIds.length ? [{ id: { in: normalizedPhoneIds } }] : []),
    ],
  } : {};

  const where = {
    organizationId: req.organizationId!,
    ...(req.provinceId ? { provinceId: req.provinceId } : {}),
    ...searchClause,
    ...(city ? { city } : {}),
    ...(gender ? { gender } : {}),
    ...(age ? { age } : {}),
    ...(education ? { education } : {}),
    ...(active !== undefined ? { active } : {}),
    ...(validStartDate || validEndDate ? {
      createdAt: {
        ...(validStartDate ? { gte: validStartDate } : {}),
        ...(validEndDate ? { lte: validEndDate } : {}),
      },
    } : {}),
  };

  const sortKey = sortField === 'fullName' || sortField === 'name'
    ? 'name'
    : sortField === 'education'
      ? 'education'
      : 'createdAt';

  const [items, total, cityRows] = await Promise.all([
    prisma.volunteer.findMany({
      where,
      include: volunteerInclude,
      orderBy: [{ [sortKey]: sortDirection }, { id: 'desc' }],
      skip,
      take: limit,
    }),
    prisma.volunteer.count({ where }),
    prisma.volunteer.findMany({
      where: { organizationId: req.organizationId!, city: { not: '' }, ...(req.provinceId ? { provinceId: req.provinceId } : {}) },
      distinct: ['city'],
      select: { city: true },
      orderBy: { city: 'asc' },
    }),
  ]);
  return res.json({
    volunteers: items.map(volunteerDto),
    pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
    filterOptions: { cities: cityRows.map(item => item.city) },
    scope: { provinceId: req.provinceId ?? null, provinceName: req.provinceName ?? null },
  });
});

// Aynı il içinde telefon veya e-posta ile mükerrer kayıt kontrolü.
router.get('/duplicate-check', requireProvinceStaff, async (req: OrganizationRequest, res) => {
  const phone = String(req.query.phone || '').trim();
  const email = String(req.query.email || '').trim();
  if (!phone && !email) return res.json({ duplicates: [] });
  const duplicates = await findDuplicateVolunteers(
    req.organizationId!,
    req.provinceId ?? null,
    phone,
    email,
  );
  return res.json({ duplicates });
});

router.get('/:id/profile', requireProvinceStaff, async (req: OrganizationRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'Geçersiz gönüllü numarası' });
  const profile = await getVolunteerProfile(id, req.organizationId!, req.provinceId ?? null);
  if (!profile) return res.status(404).json({ error: 'Gönüllü bulunamadı' });
  return res.json(profile);
});

router.put('/:id/profile', requireProvinceStaff, async (req: OrganizationRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'Geçersiz gönüllü numarası' });
  const fields: (keyof VolunteerProfileUpdate)[] = [
  'birthDate',
  'department',
  'phone',
  'email',
  'address',
  'photoUrl',
  'managerNote',
  'coverLetter',
  'interests',
  'languages',
  'isStkMember',
  'stkTitle',
];
  const isAdmin = req.user?.role === Role.ADMIN;
  if (!isAdmin && (Object.prototype.hasOwnProperty.call(req.body, 'isStkMember') || Object.prototype.hasOwnProperty.call(req.body, 'stkTitle'))) {
    return res.status(403).json({ error: 'STK bilgilerini yalnızca yönetici güncelleyebilir.' });
  }
  const input = Object.fromEntries(
    fields.filter(field => Object.prototype.hasOwnProperty.call(req.body, field)).map(field => [field, req.body[field]]),
  ) as VolunteerProfileUpdate;
  if (input.birthDate !== undefined && input.birthDate !== null) {
    if (typeof input.birthDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(input.birthDate) || Number.isNaN(new Date(`${input.birthDate}T00:00:00Z`).getTime())) {
      return res.status(400).json({ error: 'Doğum tarihi YYYY-AA-GG biçiminde geçerli bir tarih olmalıdır.' });
    }
  }
  if (
  input.isStkMember !== undefined &&
  typeof input.isStkMember !== 'boolean'
) {
  return res.status(400).json({
    error: 'isStkMember boolean olmalıdır.',
  });
}
  if (input.stkTitle !== undefined && input.stkTitle !== null && typeof input.stkTitle !== 'string') {
    return res.status(400).json({ error: 'stkTitle metin olmalıdır.' });
  }
  if (typeof input.stkTitle === 'string') {
    input.stkTitle = input.stkTitle.trim() || null;
    if (input.stkTitle && input.stkTitle.length > 120) {
      return res.status(400).json({ error: 'Görev unvanı en fazla 120 karakter olabilir.' });
    }
  }
  // STK üyesi olmayan gönüllünün görev unvanı saklanmaz.
  if (input.isStkMember === false) {
    input.stkTitle = null;
  }
  if (input.interests !== undefined && (!Array.isArray(input.interests) || input.interests.some(item => typeof item !== 'string'))) {
    return res.status(400).json({ error: 'interests bir metin dizisi olmalıdır' });
  }
  if (input.languages !== undefined) {
  if (
    !Array.isArray(input.languages) ||
    input.languages.some(
      item =>
        !item ||
        typeof item.language !== 'string' ||
        !LANGUAGES.includes(item.language as (typeof LANGUAGES)[number]) ||
        typeof item.level !== 'string' ||
        !LANGUAGE_LEVELS.includes(item.level as (typeof LANGUAGE_LEVELS)[number])
    )
  ) {
    return res.status(400).json({
      error: 'Geçersiz dil veya dil seviyesi seçildi.',
    });
  }

  const selectedLanguages = input.languages.map(item => item.language);

  if (new Set(selectedLanguages).size !== selectedLanguages.length) {
    return res.status(400).json({
      error: 'Aynı dil birden fazla kez eklenemez.',
    });
  }
}
  if (req.provinceId && (input.phone !== undefined || input.email !== undefined)) {
    const duplicates = await findDuplicateVolunteers(req.organizationId!, req.provinceId, input.phone, input.email, id);
    if (duplicates.length) {
      return res.status(409).json({ error: 'Bu ilde aynı telefon veya e-posta ile kayıtlı bir gönüllü bulunuyor.', duplicates });
    }
  }
  const profile = await updateVolunteerProfile(id, req.organizationId!, input, req.user?.id, req.provinceId ?? null);
  if (!profile) return res.status(404).json({ error: 'Gönüllü bulunamadı' });
  return res.json(profile);
});

router.get('/:id/educations', requireProvinceStaff, async (req: OrganizationRequest, res) => {
  const volunteerId = Number(req.params.id);
  if (!await prisma.volunteer.count({ where: { id: volunteerId, organizationId: req.organizationId!, ...(req.provinceId ? { provinceId: req.provinceId } : {}) } })) return res.status(404).json({ error: 'Gönüllü bulunamadı' });
  const educations = await prisma.volunteerEducation.findMany({ where: { volunteerId }, orderBy: [{ current: 'desc' }, { startYear: 'desc' }] });
  return res.json({ educations });
});

router.post('/:id/educations', requireManager, async (req: OrganizationRequest, res) => {
  const volunteerId = Number(req.params.id);
  const { level, school, department = null, startYear = null, endYear = null, current = false } = req.body;
  if (!await prisma.volunteer.count({ where: { id: volunteerId, organizationId: req.organizationId! } })) return res.status(404).json({ error: 'Gönüllü bulunamadı' });
  if (!level || !school) return res.status(400).json({ error: 'level ve school zorunludur' });
  const education = await prisma.volunteerEducation.create({ data: { volunteerId, level: normalizeEducationLevel(level), school, department, startYear, endYear: current ? null : endYear, current: Boolean(current) } });
  return res.status(201).json(education);
});

router.delete('/:id/educations/:educationId', requireManager, async (req: OrganizationRequest, res) => {
  if (!await prisma.volunteer.count({ where: { id: Number(req.params.id), organizationId: req.organizationId! } })) return res.status(404).json({ error: 'Gönüllü bulunamadı' });
  const deleted = await prisma.volunteerEducation.deleteMany({ where: { id: Number(req.params.educationId), volunteerId: Number(req.params.id) } });
  if (!deleted.count) return res.status(404).json({ error: 'Eğitim kaydı bulunamadı' });
  return res.json({ message: 'Eğitim kaydı silindi' });
});

router.get('/:id', requireProvinceStaff, async (req: OrganizationRequest, res) => {
  const item = await prisma.volunteer.findFirst({
    where: { id: Number(req.params.id), organizationId: req.organizationId!, ...(req.provinceId ? { provinceId: req.provinceId } : {}) },
    include: volunteerInclude,
  });
  if (!item) return res.status(404).json({ error: 'Gönüllü bulunamadı' });
  return res.json(volunteerDto(item));
});

// Veri girişi dosyasından gelen satırları toplu olarak oluşturur.
router.post('/import', requireManager, async (req: OrganizationRequest, res) => {
  const raw = req.body?.volunteers;
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 1000) {
    return res.status(400).json({ error: 'İçe aktarılacak gönüllü listesi geçersiz.' });
  }

  const { rows, errors } = normalizeVolunteerImportRows(raw);
  if (errors.length) {
    return res.status(400).json({ error: 'Bazı satırlar geçersiz.', rowErrors: errors });
  }

  const created = await prisma.$transaction(
    rows.map(row => prisma.volunteer.create({
      data: { organizationId: req.organizationId!, ...row },
    })),
  );

  return res.status(201).json({
    imported: created.length,
    volunteerIds: created.map(volunteer => volunteer.id),
  });
});

// Son içe aktarmadaki kayıtları geri alır. İlişkili verisi olan kayıtlara
// dokunmaz; herhangi biri engellenirse hiçbir kayıt silinmez.
router.post('/import/undo', requireManager, async (req: OrganizationRequest, res) => {
  const rawIds: unknown = req.body?.volunteerIds;
  if (!Array.isArray(rawIds) || rawIds.length === 0 || rawIds.length > 1000) {
    return res.status(400).json({ error: 'Geri alınacak gönüllü listesi geçersiz.' });
  }

  const volunteerIds = [...new Set(rawIds.map(value => Number(value)))];
  if (volunteerIds.some(id => !Number.isInteger(id) || id < 1)) {
    return res.status(400).json({ error: 'Geri alınacak gönüllü numaraları geçersiz.' });
  }

  const volunteers = await prisma.volunteer.findMany({
    where: { id: { in: volunteerIds }, organizationId: req.organizationId! },
    include: {
      profile: true,
      _count: { select: { participants: true, interests: true, educations: true, languages: true } },
    },
  });

  if (!volunteers.length) {
    return res.json({ deleted: 0, volunteerIds: [], missing: volunteerIds });
  }

  const blocked = volunteers
    .filter(volunteer => {
      const p = volunteer.profile;
      return volunteer._count.participants > 0
        || volunteer._count.interests > 0
        || volunteer._count.educations > 0
        || volunteer._count.languages > 0
        || Boolean(p && (
          p.managerNote
          || p.coverLetter
          || p.birthDate
          || p.department
          || p.phone
          || p.email
          || p.address
          || p.photoUrl
          || p.isStkMember !== null
          || p.stkTitle
        ));
    })
    .map(volunteer => ({ id: volunteer.id, name: volunteer.name }));

  if (blocked.length) {
    return res.status(409).json({
      error: 'Bazı kayıtlar ilişkili olduğu için geri alınamadı. Hiçbir kayıt silinmedi.',
      blocked,
    });
  }

  const deletableIds = volunteers.map(volunteer => volunteer.id);
  await prisma.$transaction([
    prisma.volunteer.deleteMany({ where: { id: { in: deletableIds }, organizationId: req.organizationId! } }),
  ]);

  return res.json({
    deleted: deletableIds.length,
    volunteerIds: deletableIds,
    missing: volunteerIds.filter(id => !deletableIds.includes(id)),
  });
});

router.post('/', requireProvinceStaff, async (req: OrganizationRequest, res) => {
  const isProvinceStaff = req.user?.role === Role.IL_SORUMLUSU;
  const name = String(req.body?.name ?? '').trim();
  const gender = String(req.body?.gender ?? '').trim();
  const age = parseAge(req.body?.age);
  const city = isProvinceStaff ? String(req.provinceName ?? '').trim() : String(req.body?.city ?? '').trim();
  const education = normalizeEducationLevel(req.body?.education);
  const phone = req.body?.phone ? String(req.body.phone).trim() : null;
  const email = req.body?.email ? String(req.body.email).trim().toLowerCase() : null;
  const requestedProvinceId = Number(req.body?.provinceId);
  const provinceId = isProvinceStaff
    ? req.provinceId ?? null
    : Number.isInteger(requestedProvinceId) && requestedProvinceId > 0 ? requestedProvinceId : null;

  if (!name) return res.status(400).json({ error: 'Ad soyad zorunludur.' });
  if (!gender) return res.status(400).json({ error: 'Cinsiyet zorunludur.' });
  if (age === null) return res.status(400).json({ error: 'Yaş 10 ile 100 arasında bir tam sayı olmalıdır.' });
  if (!city) return res.status(400).json({ error: 'Bölge / şehir zorunludur.' });
  if (phone && !isValidPhone(phone)) return res.status(400).json({ error: 'Geçerli bir telefon numarası girin.' });
  if (email && !isValidEmail(email)) return res.status(400).json({ error: 'Geçerli bir e-posta adresi girin.' });

  const duplicates = isProvinceStaff && provinceId
    ? await findDuplicateVolunteers(req.organizationId!, provinceId, phone, email)
    : [];
  if (duplicates.length) {
    return res.status(409).json({ error: 'Bu ilde aynı telefon veya e-posta ile kayıtlı bir gönüllü bulunuyor.', duplicates });
  }

  const created = await prisma.$transaction(async (transaction) => {
    const volunteer = await transaction.volunteer.create({
      data: {
        organizationId: req.organizationId!,
        provinceId,
        name,
        city,
        gender,
        age,
        education,
        active: req.body?.active === undefined ? true : Boolean(req.body.active),
      },
    });
    await transaction.volunteerProfile.create({
      data: {
        volunteerId: volunteer.id,
        volunteerCode: `#${String(volunteer.id).padStart(5, '0')}`,
        phone,
        email,
      },
    });
    return volunteer;
  });

  const detailed = await prisma.volunteer.findUnique({ where: { id: created.id }, include: volunteerInclude });
  return res.status(201).json(volunteerDto(detailed ?? created));
});

router.put('/:id', requireProvinceStaff, async (req: OrganizationRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'Geçersiz gönüllü numarası' });
  const existing = await prisma.volunteer.findFirst({
    where: { id, organizationId: req.organizationId!, ...(req.provinceId ? { provinceId: req.provinceId } : {}) },
    select: { id: true, provinceId: true },
  });
  if (!existing) return res.status(404).json({ error: 'Gönüllü bulunamadı' });

  const { name, city, gender, age, active, education, phone, email } = req.body ?? {};
  if (name !== undefined && !String(name).trim()) return res.status(400).json({ error: 'Ad soyad boş olamaz.' });
  if (age !== undefined && parseAge(age) === null) return res.status(400).json({ error: 'Yaş 10 ile 100 arasında bir tam sayı olmalıdır.' });
  if (phone !== undefined && phone !== null && phone !== '' && !isValidPhone(String(phone))) return res.status(400).json({ error: 'Geçerli bir telefon numarası girin.' });
  if (email !== undefined && email !== null && email !== '' && !isValidEmail(String(email))) return res.status(400).json({ error: 'Geçerli bir e-posta adresi girin.' });

  const duplicateScope = req.user?.role === Role.IL_SORUMLUSU ? req.provinceId ?? null : null;
  const duplicates = duplicateScope
    ? await findDuplicateVolunteers(req.organizationId!, duplicateScope, phone, email, id)
    : [];
  if (duplicates.length) {
    return res.status(409).json({ error: 'Bu ilde aynı telefon veya e-posta ile kayıtlı bir gönüllü bulunuyor.', duplicates });
  }

  const updated = await prisma.$transaction(async (transaction) => {
    const volunteer = await transaction.volunteer.update({
      where: { id },
      data: {
        ...(name !== undefined ? { name: String(name).trim() } : {}),
        ...(city !== undefined ? { city: req.user?.role === Role.IL_SORUMLUSU ? String(req.provinceName ?? '').trim() : String(city).trim() } : {}),
        ...(gender !== undefined ? { gender: String(gender).trim() } : {}),
        ...(age !== undefined ? { age: parseAge(age)! } : {}),
        ...(active !== undefined ? { active: Boolean(active) } : {}),
        ...(education !== undefined ? { education: normalizeEducationLevel(education) } : {}),
      },
    });

    if (phone !== undefined || email !== undefined) {
      const contact = {
        ...(phone !== undefined ? { phone: phone ? String(phone).trim() : null } : {}),
        ...(email !== undefined ? { email: email ? String(email).trim().toLowerCase() : null } : {}),
      };
      await transaction.volunteerProfile.upsert({
        where: { volunteerId: id },
        create: {
          volunteerId: id,
          volunteerCode: `#${String(id).padStart(5, '0')}`,
          ...contact,
        },
        update: contact,
      });
    }

    return volunteer;
  });

  const detailed = await prisma.volunteer.findUnique({ where: { id: updated.id }, include: volunteerInclude });
  return res.json(volunteerDto(detailed ?? updated));
});

router.delete('/:id', requireManager, async (req: OrganizationRequest, res) => {
  const id = Number(req.params.id);
  if (!await prisma.volunteer.count({ where: { id, organizationId: req.organizationId! } })) return res.status(404).json({ error: 'Gönüllü bulunamadı' });
  await prisma.volunteer.delete({ where: { id } });
  return res.json({ message: 'Gönüllü silindi' });
});

export default router;
