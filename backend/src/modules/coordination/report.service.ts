import { prisma } from '../../database/prisma';

interface Count { label: string; count: number }
interface CityRow { city: string; total: number; active: number; participations: number }
interface MonthRow { month: string; volunteers: number; participations: number }
export interface Report {
  startDate: string; endDate: string;
  totals: { volunteers: number; active: number; newVolunteers: number; completedEvents: number; participations: number; hours: number };
  monthly: MonthRow[];
  cities: CityRow[];
  genders: Count[]; educations: Count[];
  events: Array<{ id: string; name: string; startsAt: Date; status: string; capacity: number | null; participants: number }>;
}

// Gün ve ay sınırları Türkiye saatine (UTC+3) göredir.
const TURKEY_OFFSET = 3 * 3600000;
const turkeyMonth = (date: Date): string => new Date(date.getTime() + TURKEY_OFFSET).toISOString().slice(0, 7);

export async function getReport(orgId: string, range: { startDate?: string; endDate?: string }): Promise<Report> {
  const end = range.endDate ? new Date(`${range.endDate}T23:59:59.999+03:00`) : new Date();
  const defaultStart = new Date(end);
  defaultStart.setUTCFullYear(defaultStart.getUTCFullYear() - 1);
  const start = range.startDate ? new Date(`${range.startDate}T00:00:00+03:00`) : defaultStart;
  const where = { organizationId: orgId };
  const period = { gte: start, lte: end };

  const [genders, educations, cityRows, joined, events, participations] = await Promise.all([
    prisma.volunteer.groupBy({ by: ['gender'], where, _count: { _all: true } }),
    prisma.volunteer.groupBy({ by: ['education'], where, _count: { _all: true } }),
    prisma.volunteer.groupBy({ by: ['city', 'active'], where, _count: { _all: true } }),
    prisma.volunteer.findMany({ where: { ...where, createdAt: period }, select: { createdAt: true } }),
    prisma.event.findMany({
      where: { orgId, status: { not: 'ARCHIVED' }, startsAt: period }, orderBy: { startsAt: 'desc' },
      select: { id: true, name: true, startsAt: true, endsAt: true, status: true, capacity: true, _count: { select: { participants: true } } },
    }),
    prisma.eventParticipant.findMany({
      where: { event: { orgId, status: 'COMPLETED', startsAt: period } },
      select: { volunteer: { select: { city: true } } },
    }),
  ]);

  const completed = events.filter(event => event.status === 'COMPLETED');
  const months = new Map<string, MonthRow>();
  const cursor = new Date(`${turkeyMonth(start)}-01T00:00:00Z`);
  while (cursor.toISOString().slice(0, 7) <= turkeyMonth(end) && months.size < 240) {
    const month = cursor.toISOString().slice(0, 7);
    months.set(month, { month, volunteers: 0, participations: 0 });
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  for (const { createdAt } of joined) { const row = months.get(turkeyMonth(createdAt)); if (row) row.volunteers += 1; }
  for (const event of completed) { const row = months.get(turkeyMonth(event.startsAt)); if (row) row.participations += event._count.participants; }

  const cities = new Map<string, CityRow>();
  for (const row of cityRows) {
    const item = cities.get(row.city) ?? { city: row.city, total: 0, active: 0, participations: 0 };
    item.total += row._count._all;
    if (row.active) item.active += row._count._all;
    cities.set(row.city, item);
  }
  for (const { volunteer } of participations) { const item = cities.get(volunteer.city); if (item) item.participations += 1; }
  const cityList = [...cities.values()].sort((a, b) => b.total - a.total);

  return {
    startDate: start.toISOString(), endDate: end.toISOString(),
    totals: {
      volunteers: cityList.reduce((sum, city) => sum + city.total, 0),
      active: cityList.reduce((sum, city) => sum + city.active, 0),
      newVolunteers: joined.length,
      completedEvents: completed.length,
      participations: participations.length,
      hours: Math.round(completed.reduce((sum, event) => sum + event._count.participants * (event.endsAt.getTime() - event.startsAt.getTime()) / 3600000, 0)),
    },
    monthly: [...months.values()],
    cities: cityList,
    genders: genders.map(row => ({ label: row.gender, count: row._count._all })),
    educations: educations.map(row => ({ label: row.education, count: row._count._all })),
    events: events.map(event => ({ id: event.id, name: event.name, startsAt: event.startsAt, status: event.status, capacity: event.capacity, participants: event._count.participants })),
  };
}
