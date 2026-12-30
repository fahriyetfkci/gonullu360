import prisma from './prisma';

const toNumber = (value: unknown): number => Number(value ?? 0);
const monthNames = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const defaultCities = ['İstanbul', 'Ankara', 'İzmir', 'Kocaeli', 'Bursa', 'Sivas', 'Antalya', 'Konya'];

type MonthlyRow = { month: number; city: string; gender: string; count: bigint };
type DemographicRow = { ageGroup: string; city: string; gender: string; activeCount: bigint; totalCount: bigint };

export async function getDashboardStats(year: number, organizationId: string, provinceId?: number | null) {
  const province = provinceId ?? null;
  const [activeRows, eventRows, previousRows, monthlyRows, participationRows, demographicRows, latest, totalVolunteers] = await Promise.all([
    prisma.$queryRaw<Array<{ totalActive: bigint; lowParticipation: bigint }>>`
      SELECT COUNT(*) AS "totalActive",
             COUNT(*) FILTER (WHERE participation_count <= 1) AS "lowParticipation"
      FROM (
        SELECT v.id, COUNT(ep.id) AS participation_count
        FROM volunteers v
        LEFT JOIN event_participants ep ON ep.volunteer_id = v.id
        WHERE v.active = true AND v.organization_id = ${organizationId}
          AND (${province}::int IS NULL OR v.province_id = ${province})
        GROUP BY v.id
      ) AS active_volunteers`,
    prisma.$queryRaw<Array<{ totalEvents: bigint; completedEvents: bigint }>>`
      SELECT COUNT(*) AS "totalEvents",
             COUNT(*) FILTER (WHERE completed = true) AS "completedEvents"
      FROM events
      WHERE organization_id = ${organizationId} AND EXTRACT(YEAR FROM date) = ${year}
        AND (${province}::int IS NULL OR province_id = ${province})`,
    prisma.$queryRaw<Array<{ count: bigint }>>`
      SELECT COUNT(*) AS "count"
      FROM events
      WHERE organization_id = ${organizationId} AND completed = true AND EXTRACT(YEAR FROM date) = ${year - 1}
        AND (${province}::int IS NULL OR province_id = ${province})`,
    prisma.$queryRaw<MonthlyRow[]>`
      SELECT EXTRACT(MONTH FROM created_at)::int AS "month",
             city, gender, COUNT(*) AS "count"
      FROM volunteers
      WHERE organization_id = ${organizationId} AND EXTRACT(YEAR FROM created_at) = ${year}
        AND (${province}::int IS NULL OR province_id = ${province})
      GROUP BY 1, 2, 3`,
    prisma.$queryRaw<Array<{ name: string; count: bigint; target: number }>>`
      SELECT e.name, COUNT(ep.id) AS "count", e.target
      FROM events e
      LEFT JOIN event_participants ep ON ep.event_id = e.id
      WHERE e.organization_id = ${organizationId} AND EXTRACT(YEAR FROM e.date) = ${year}
        AND (${province}::int IS NULL OR e.province_id = ${province})
      GROUP BY e.id
      ORDER BY e.date`,
    prisma.$queryRaw<DemographicRow[]>`
      SELECT CASE
               WHEN age BETWEEN 17 AND 25 THEN '17-25'
               WHEN age BETWEEN 26 AND 35 THEN '25-35'
               WHEN age BETWEEN 36 AND 45 THEN '35-45'
               ELSE '45+'
             END AS "ageGroup",
             city, gender,
             COUNT(*) FILTER (WHERE active = true) AS "activeCount",
             COUNT(*) AS "totalCount"
      FROM volunteers
      WHERE organization_id = ${organizationId}
        AND (${province}::int IS NULL OR province_id = ${province})
      GROUP BY 1, 2, 3`,
    prisma.volunteer.findMany({
      where: { organizationId, ...(provinceId ? { provinceId } : {}) }, orderBy: { id: 'desc' },
      take: 10,
      select: { name: true, city: true, gender: true, age: true, createdAt: true },
    }),
    prisma.volunteer.count({ where: { organizationId, ...(provinceId ? { provinceId } : {}) } }),
  ]);

  const totalActive = toNumber(activeRows[0]?.totalActive);
  const lowParticipation = toNumber(activeRows[0]?.lowParticipation);
  const totalEvents = toNumber(eventRows[0]?.totalEvents);
  const completedEvents = toNumber(eventRows[0]?.completedEvents);
  const previousCompleted = toNumber(previousRows[0]?.count);
  const cities = [...new Set([...defaultCities, ...monthlyRows.map((row: MonthlyRow) => row.city)])];

  const monthlyData = monthNames.map((month: string, index: number) => {
    const selected = monthlyRows.filter((row: MonthlyRow) => row.month === index + 1);
    const bölge = Object.fromEntries(cities.map(city => [city, 0])) as Record<string, number>;
    const cinsiyet: Record<string, number> = { Erkek: 0, Kadın: 0 };
    let genel = 0;
    for (const row of selected) {
      const count = toNumber(row.count);
      genel += count;
      bölge[row.city] = (bölge[row.city] ?? 0) + count;
      cinsiyet[row.gender] = (cinsiyet[row.gender] ?? 0) + count;
    }
    return { month, genel, bölge, cinsiyet };
  });

  const latestMonthIndex = monthlyData.reduce((last: number, item, index) => item.genel > 0 ? index : last, -1);
  const latestTotal = latestMonthIndex >= 0 ? monthlyData[latestMonthIndex].genel : 0;
  const previousTotal = latestMonthIndex > 0 ? monthlyData[latestMonthIndex - 1].genel : 0;
  const monthlyIncrease = previousTotal > 0
    ? Math.round((latestTotal - previousTotal) / previousTotal * 100)
    : latestTotal > 0 ? 100 : 0;

  const demographicData = ['17-25', '25-35', '35-45', '45+'].map((ageGroup: string) => {
    const rows = demographicRows.filter((row: DemographicRow) => row.ageGroup === ageGroup);
    const cinsiyet: Record<string, number> = { Erkek: 0, Kadın: 0 };
    for (const row of rows) cinsiyet[row.gender] = (cinsiyet[row.gender] ?? 0) + toNumber(row.totalCount);
    return {
      ageGroup,
      bölge: new Set(rows.map((row: DemographicRow) => row.city)).size,
      cinsiyet,
      aktif: rows.reduce((sum: number, row: DemographicRow) => sum + toNumber(row.activeCount), 0),
    };
  });

  return {
    activeVolunteers: { total: totalActive, regular: totalActive - lowParticipation, lowParticipation, monthlyIncrease },
    completedEvents: {
      total: completedEvents,
      target: totalEvents,
      rate: totalEvents ? Math.round(completedEvents / totalEvents * 100) : 0,
      yearlyIncrease: completedEvents - previousCompleted,
    },
    monthlyVolunteers: { year, data: monthlyData },
    eventParticipation: participationRows.map(row => ({ ...row, count: toNumber(row.count) })),
    demographicData,
    volunteers: latest.map(item => ({
      name: item.name,
      city: item.city,
      gender: item.gender,
      age: item.age,
      date: item.createdAt.toISOString().slice(0, 10),
    })),
    pagination: { total: totalVolunteers, page: 1, limit: 10, totalPages: Math.ceil(totalVolunteers / 10) },
  };
}

export async function getDashboardRange(startYear: number, endYear: number, organizationId: string, provinceId?: number | null) {
  const province = provinceId ?? null;
  type RangeRow = { year: number; city: string; gender: string; count: bigint };
  const rows = await prisma.$queryRaw<RangeRow[]>`
    SELECT EXTRACT(YEAR FROM created_at)::int AS "year",
           city, gender, COUNT(*) AS "count"
    FROM volunteers
    WHERE organization_id = ${organizationId}
      AND EXTRACT(YEAR FROM created_at) BETWEEN ${startYear} AND ${endYear}
      AND (${province}::int IS NULL OR province_id = ${province})
    GROUP BY 1, 2, 3
    ORDER BY 1`;

  const byYear = new Map<number, RangeRow[]>();
  for (const row of rows) {
    if (!byYear.has(row.year)) byYear.set(row.year, []);
    byYear.get(row.year)!.push(row);
  }

  return {
    startYear,
    endYear,
    data: Array.from({ length: endYear - startYear + 1 }, (_, index: number) => {
      const year = startYear + index;
      const gender: Record<string, number> = { Erkek: 0, Kadın: 0 };
      const region: Record<string, number> = {};
      let total = 0;
      for (const row of byYear.get(year) ?? []) {
        const count = toNumber(row.count);
        total += count;
        gender[row.gender] = (gender[row.gender] ?? 0) + count;
        region[row.city] = (region[row.city] ?? 0) + count;
      }
      return { year, total, gender: { ...gender }, region: { ...region } };
    }),
  };
}

export async function getProvinceDashboard(organizationId: string, provinceId: number, year: number) {
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const yearStart = new Date(Date.UTC(year, 0, 1));
  const nextYearStart = new Date(Date.UTC(year + 1, 0, 1));
  const eventScope = {
    organizationId,
    provinceId,
    status: { not: 'ARCHIVED' as const },
    date: { gte: yearStart, lt: nextYearStart },
  };

  const [
    province,
    activeRows,
    yearEvents,
    participationRows,
    monthlyRows,
    educationRows,
    genderRows,
    latest,
    priorVolunteers,
    newVolunteerRows,
  ] = await Promise.all([
    prisma.province.findUnique({ where: { id: provinceId }, select: { id: true, name: true } }),
    prisma.volunteer.groupBy({
      by: ['active'],
      where: { organizationId, provinceId },
      _count: { _all: true },
    }),
    prisma.event.findMany({
      where: eventScope,
      select: {
        id: true,
        name: true,
        date: true,
        startsAt: true,
        endsAt: true,
        time: true,
        endTime: true,
        address: true,
        capacity: true,
        status: true,
        completed: true,
        _count: { select: { participants: true } },
      },
      orderBy: [{ date: 'asc' }, { startsAt: 'asc' }, { id: 'asc' }],
    }),
    prisma.$queryRaw<Array<{
      registrations: number;
      volunteers: number;
      events: number;
      attended: number;
      attendedVolunteers: number;
      attendedEvents: number;
      totalAttendanceHours: number;
    }>>`
      SELECT COUNT(*)::int AS "registrations",
             COUNT(DISTINCT ep.volunteer_id)::int AS "volunteers",
             COUNT(DISTINCT ep.event_id)::int AS "events",
             COUNT(*) FILTER (WHERE ep.attended = true)::int AS "attended",
             COUNT(DISTINCT ep.volunteer_id) FILTER (WHERE ep.attended = true)::int AS "attendedVolunteers",
             COUNT(DISTINCT ep.event_id) FILTER (WHERE ep.attended = true)::int AS "attendedEvents",
             COALESCE(SUM(ep.attendance_hours), 0)::float AS "totalAttendanceHours"
      FROM event_participants ep
      JOIN events e ON e.id = ep.event_id
      JOIN volunteers v ON v.id = ep.volunteer_id
      WHERE e.organization_id = ${organizationId}
        AND e.province_id = ${provinceId}
        AND e.status::text <> 'ARCHIVED'
        AND e.date >= ${yearStart}
        AND e.date < ${nextYearStart}
        AND v.organization_id = ${organizationId}
        AND v.province_id = ${provinceId}`,
    prisma.$queryRaw<Array<{
      month: number;
      registrations: number;
      volunteers: number;
      attended: number;
      attendedVolunteers: number;
      totalAttendanceHours: number;
    }>>`
      SELECT EXTRACT(MONTH FROM e.date)::int AS "month",
             COUNT(*)::int AS "registrations",
             COUNT(DISTINCT ep.volunteer_id)::int AS "volunteers",
             COUNT(*) FILTER (WHERE ep.attended = true)::int AS "attended",
             COUNT(DISTINCT ep.volunteer_id) FILTER (WHERE ep.attended = true)::int AS "attendedVolunteers",
             COALESCE(SUM(ep.attendance_hours), 0)::float AS "totalAttendanceHours"
      FROM event_participants ep
      JOIN events e ON e.id = ep.event_id
      JOIN volunteers v ON v.id = ep.volunteer_id
      WHERE e.organization_id = ${organizationId}
        AND e.province_id = ${provinceId}
        AND e.status::text <> 'ARCHIVED'
        AND e.date >= ${yearStart}
        AND e.date < ${nextYearStart}
        AND v.organization_id = ${organizationId}
        AND v.province_id = ${provinceId}
      GROUP BY 1`,
    prisma.volunteer.groupBy({
      by: ['education'],
      where: { organizationId, provinceId },
      _count: { _all: true },
      orderBy: { _count: { education: 'desc' } },
    }),
    prisma.volunteer.groupBy({
      by: ['gender'],
      where: { organizationId, provinceId },
      _count: { _all: true },
      orderBy: { _count: { gender: 'desc' } },
    }),
    prisma.volunteer.findMany({
      where: { organizationId, provinceId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 8,
      select: { id: true, name: true, city: true, gender: true, age: true, education: true, active: true, createdAt: true },
    }),
    prisma.volunteer.count({ where: { organizationId, provinceId, createdAt: { lt: yearStart } } }),
    prisma.$queryRaw<Array<{ month: number; count: number }>>`
      SELECT EXTRACT(MONTH FROM created_at)::int AS "month", COUNT(*)::int AS "count"
      FROM volunteers
      WHERE organization_id = ${organizationId}
        AND province_id = ${provinceId}
        AND created_at >= ${yearStart}
        AND created_at < ${nextYearStart}
      GROUP BY 1`,
  ]);

  const totalVolunteers = activeRows.reduce((total, row) => total + row._count._all, 0);
  const activeVolunteers = activeRows.find((row) => row.active)?._count._all ?? 0;
  const passiveVolunteers = totalVolunteers - activeVolunteers;
  const statusDistribution = totalVolunteers > 0
    ? [
        ...(activeVolunteers > 0 ? [{ status: 'Aktif', count: activeVolunteers }] : []),
        ...(passiveVolunteers > 0 ? [{ status: 'Pasif', count: passiveVolunteers }] : []),
      ]
    : [];

  let cumulativeVolunteers = priorVolunteers;
  const volunteerGrowth = monthNames.map((month, index) => {
    const row = newVolunteerRows.find((item) => item.month === index + 1);
    const newVolunteers = toNumber(row?.count);
    cumulativeVolunteers += newVolunteers;
    return { month, newVolunteers, cumulative: cumulativeVolunteers };
  });

  const eventDto = (event: (typeof yearEvents)[number]) => ({
    id: event.id,
    name: event.name,
    date: event.date,
    startsAt: event.startsAt,
    endsAt: event.endsAt,
    time: event.time,
    endTime: event.endTime,
    address: event.address ?? null,
    capacity: event.capacity ?? null,
    status: event.status,
    completed: event.completed,
    participantCount: event._count.participants,
  });
  const eventsTotal = yearEvents.length;
  const completedEvents = yearEvents.filter(
    (event) => event.status !== 'CANCELLED' && (event.status === 'COMPLETED' || event.completed),
  ).length;
  const upcomingEventRows = yearEvents.filter(
    (event) => event.status === 'SCHEDULED' && !event.completed && event.date >= today,
  );
  const calendarEvents = yearEvents.map(eventDto);
  const upcomingEventsList = upcomingEventRows.map(eventDto);

  const participationRaw = participationRows[0] ?? {
    registrations: 0,
    volunteers: 0,
    events: 0,
    attended: 0,
    attendedVolunteers: 0,
    attendedEvents: 0,
    totalAttendanceHours: 0,
  };
  const registrations = toNumber(participationRaw.registrations);
  const attended = toNumber(participationRaw.attended);
  const totalAttendanceHours = Math.round(toNumber(participationRaw.totalAttendanceHours) * 100) / 100;
  const monthlyParticipation = monthNames.map((month, index) => {
    const row = monthlyRows.find((item) => item.month === index + 1);
    return {
      month,
      registrations: toNumber(row?.registrations),
      volunteers: toNumber(row?.volunteers),
      attended: toNumber(row?.attended),
      attendedVolunteers: toNumber(row?.attendedVolunteers),
      totalAttendanceHours: Math.round(toNumber(row?.totalAttendanceHours) * 100) / 100,
    };
  });

  return {
    province: province ? { id: province.id, name: province.name } : null,
    year,
    volunteers: {
      total: totalVolunteers,
      active: activeVolunteers,
      passive: passiveVolunteers,
    },
    statusDistribution,
    volunteerGrowth,
    events: {
      total: eventsTotal,
      completed: completedEvents,
      upcoming: upcomingEventsList.length,
      upcomingList: upcomingEventsList,
    },
    calendarEvents,
    participation: {
      registrations,
      volunteers: toNumber(participationRaw.volunteers),
      events: toNumber(participationRaw.events),
      attended,
      attendedVolunteers: toNumber(participationRaw.attendedVolunteers),
      attendedEvents: toNumber(participationRaw.attendedEvents),
      totalAttendanceHours,
      attendanceRate: registrations > 0 ? Math.round((attended / registrations) * 100) : null,
      averagePerEvent: eventsTotal ? Math.round((registrations / eventsTotal) * 10) / 10 : null,
    },
    monthlyParticipation,
    educationDistribution: educationRows.map((row) => ({ education: row.education, count: row._count._all })),
    genderDistribution: genderRows.map((row) => ({ gender: row.gender, count: row._count._all })),
    latestVolunteers: latest,
  };
}

export async function getDashboardYearBounds(organizationId: string, provinceId?: number | null) {
  const province = provinceId ?? null;
  const rows = await prisma.$queryRaw<Array<{ minYear: number | null; maxYear: number | null }>>`
    SELECT MIN(EXTRACT(YEAR FROM created_at))::int AS "minYear",
           MAX(EXTRACT(YEAR FROM created_at))::int AS "maxYear"
    FROM volunteers WHERE organization_id = ${organizationId}
      AND (${province}::int IS NULL OR province_id = ${province})`;
  const currentYear = new Date().getFullYear();
  return {
    minYear: rows[0]?.minYear ?? currentYear,
    maxYear: rows[0]?.maxYear ?? currentYear,
  };
}
