import type { EventStatus, Volunteer } from "@prisma/client";
import { prisma } from "../../database/prisma";
import { ProvincialScope } from "./scope";

const istanbulDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul", year: "numeric", month: "2-digit", day: "2-digit" });
export const monthLabel = new Intl.DateTimeFormat("tr-TR", { timeZone: "UTC", month: "short" });
export const localDate = (date = new Date()): string => istanbulDate.format(date);

interface Dashboard {
  today: string;
  year: number;
  active: number;
  total: number;
  regular: number;
  planned: number;
  completed: number;
  monthly: { labels: string[]; total: number[]; women: number[]; men: number[] };
  recent: Pick<Volunteer, "id" | "name" | "age" | "gender" | "createdAt">[];
  demographic: Pick<Volunteer, "age" | "gender" | "education" | "active">[];
  attendance: { id: string; name: string; date: string; count: number }[];
  pending: number;
  calendar: { id: string; name: string; date: string; status: EventStatus }[];
}

export async function provincialDashboard({ records, events: eventScope }: ProvincialScope): Promise<Dashboard> {
  const today = localDate();
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  const months = Array.from({ length: 12 }, (_, index) => {
    const start = new Date(Date.UTC(year, month - 12 + index));
    const end = new Date(Date.UTC(year, month - 11 + index));
    return { label: monthLabel.format(start), end };
  });
  const [volunteers, events, regular, pending, calendar] = await prisma.$transaction([
    prisma.volunteer.findMany({
      where: records,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { id: true, name: true, age: true, gender: true, education: true, active: true, createdAt: true },
    }),
    prisma.event.findMany({
      where: {
        ...eventScope,
        status: { not: "CANCELLED" },
        OR: [{ startsAt: { gte: new Date(year + "-01-01T00:00:00+03:00"), lt: new Date((year + 1) + "-01-01T00:00:00+03:00") } }, { status: "COMPLETED" }],
      },
      orderBy: [{ startsAt: "desc" }, { id: "desc" }],
      select: {
        id: true, name: true, status: true, startsAt: true,
        _count: { select: { participants: { where: { attended: true, volunteer: records } } } },
      },
    }),
    prisma.eventParticipant.groupBy({
      by: ["volunteerId"],
      orderBy: { volunteerId: "asc" },
      where: { attended: true, volunteer: { ...records, active: true }, event: { ...eventScope, status: "COMPLETED" } },
      having: { volunteerId: { _count: { gte: 2 } } },
    }),
    prisma.application.count({ where: { ...records, status: { in: ["İşlem Bekliyor", "İnceleniyor"] } } }),
    prisma.event.findMany({
      where: { ...eventScope, status: { not: "CANCELLED" } },
      orderBy: [{ startsAt: "asc" }, { id: "asc" }],
      select: { id: true, name: true, startsAt: true, status: true },
    }),
  ], { isolationLevel: "RepeatableRead" });

  const active = volunteers.filter(volunteer => volunteer.active).length;
  const yearEvents = events.filter(event => localDate(event.startsAt).startsWith(String(year)));
  const cumulative = (gender?: string): number[] => months.map(({ end }) =>
    volunteers.filter(volunteer => volunteer.createdAt < end && (!gender || volunteer.gender === gender)).length
  );
  return {
    today, year, active, total: volunteers.length, regular: regular.length,
    planned: yearEvents.length, completed: yearEvents.filter(event => event.status === "COMPLETED").length,
    monthly: { labels: months.map(({ label }) => label), total: cumulative(), women: cumulative("Kadın"), men: cumulative("Erkek") },
    recent: volunteers.slice(0, 6).map(({ id, name, age, gender, createdAt }) => ({ id, name, age, gender, createdAt })),
    demographic: volunteers.map(({ age, gender, education, active }) => ({ age, gender, education, active })),
    attendance: events.filter(event => event.status === "COMPLETED").slice(0, 6).reverse().map(event => ({
      id: event.id, name: event.name, date: localDate(event.startsAt), count: event._count.participants,
    })),
    pending,
    calendar: calendar.map(({ startsAt, ...event }) => ({ ...event, date: localDate(startsAt) })),
  };
}
