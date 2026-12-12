import { Router } from "express";
import { Prisma } from "@prisma/client";
import prisma from "../../db/prisma";
import { ValidationError } from "../../shared/errors";
import { sendSuccess } from "../../shared/response";
import { localDate } from "./dashboard";
import { ProvincialScope } from "./scope";
import { writeAudit } from "../../services/audit";
import { withProvince } from "./with-province";

export const reportsRouter = Router();
const tabs = ["general", "events", "volunteers"] as const;
type Tab = typeof tabs[number];
type ReportRange = { from: string; to: string; tab: Tab; periodLabel: string };
type CountGroup = { label: string; count: number };
const titles = {
  general: ["Genel Rapor", "genel-rapor"],
  events: ["Etkinlik Raporu", "etkinlik-raporu"],
  volunteers: ["Gönüllü Takip Raporu", "gonullu-takip-raporu"],
} as const;
const monthNames = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];
const dateLabel = (value: string): string => value.split("-").reverse().join(".");
const periodOptions = [
  ["30", "Son 30 gün"], ["90", "Son 90 gün"], ["365", "Son 12 ay"], ["ytd", "Bu yıl"], ["all", "Tüm zamanlar"],
] as const;

function periodLabel(period: unknown, from: string, to: string, today: string): string {
  const option = periodOptions.find(([value]) => value === period);
  if (option && to === today) {
    const [value, label] = option;
    const start = value === "all" ? "1900-01-01" : value === "ytd" ? today.slice(0, 4) + "-01-01" :
      new Date(new Date(today).getTime() - (Number(value) - 1) * 86400000).toISOString().slice(0, 10);
    if (start === from) return label;
  }
  return dateLabel(from) + " – " + dateLabel(to);
}

export interface ProvincialReport extends ReportRange {
  province: string;
  organization: string;
  title: string;
  fileStem: string;
  generatedAt: Date;
  totals: {
    volunteers: number; newVolunteers: number; active: number; activeRate: number;
    events: number; registered: number; attended: number; rate: number; hours: number; inactiveRisk: number;
  };
  monthly: { name: string; volunteers: number; events: number; attended: number }[];
  gender: CountGroup[];
  education: CountGroup[];
  events: { id: number; name: string; date: string; attended: number; registered: number; expenses: number | null }[];
  volunteers: { id: number; name: string; code: string | null; active: boolean; attended: number; hours: number }[];
  mostActive: { id: number; name: string; attended: number; hours: number }[];
  atRisk: { id: number; name: string; lastEvent: string | null }[];
}

function reportRange(query: Record<string, unknown>): ReportRange {
  const today = localDate();
  const { from, to, tab = "general", period } = query;
  const validDate = (value: unknown): value is string => {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value < "1900-01-01" || value > "9999-12-30") return false;
    const date = new Date(value);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  };
  if (!validDate(from) || !validDate(to) || from > to || to > today || !tabs.includes(tab as Tab)) {
    throw new ValidationError("Geçerli bir rapor dönemi seçin.");
  }
  return { from, to, tab: tab as Tab, periodLabel: periodLabel(period, from, to, today) };
}

async function report({ records, user }: ProvincialScope, range: ReportRange): Promise<ProvincialReport> {
  const { from, to, tab } = range;
  const generatedAt = new Date();
  const endDate = new Date(to);
  const start = new Date(from + "T00:00:00+03:00");
  const until = new Date(new Date(to + "T00:00:00+03:00").getTime() + 86400000);
  const [volunteers, events] = await prisma.$transaction([
    prisma.volunteer.findMany({
      where: { ...records, createdAt: { lt: until } },
      orderBy: [{ name: "asc" }, { id: "asc" }],
      select: { id: true, name: true, profile: { select: { volunteerCode: true } }, gender: true, education: true, active: true, createdAt: true,
        participants: {
          where: { attended: true, event: { ...records, status: "COMPLETED", date: { lte: endDate } } },
          orderBy: { event: { date: "desc" } }, take: 1, select: { event: { select: { date: true } } },
        },
      },
    }),
    prisma.event.findMany({
      where: { ...records, status: { not: "CANCELLED" }, date: { gte: new Date(from), lte: endDate } },
      orderBy: [{ date: "desc" }, { id: "desc" }],
      select: { id: true, name: true, date: true, status: true, extras: { where: { kind: "expenses" }, select: { data: true } }, participants: {
        where: { volunteer: records }, select: { volunteerId: true, attended: true, hours: true },
      } },
    }),
  ], { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });

  const attendance = new Map<number, { attended: number; hours: number }>();
  let registered = 0;
  let attended = 0;
  let hours = 0;
  const eventRows = events.filter(event => event.status === "COMPLETED").map(event => {
    const participants = event.participants.filter(person => person.attended);
    registered += event.participants.length;
    attended += participants.length;
    for (const person of participants) {
      hours += person.hours;
      const entry = attendance.get(person.volunteerId) ?? { attended: 0, hours: 0 };
      attendance.set(person.volunteerId, { attended: entry.attended + 1, hours: entry.hours + person.hours });
    }
    const expenses = event.extras.flatMap(({ data }) => {
      if (data && typeof data === "object" && !Array.isArray(data) && typeof data.amount === "number") return [data.amount];
      return [];
    });
    return {
      id: event.id, name: event.name, date: event.date.toISOString().slice(0, 10),
      attended: participants.length, registered: event.participants.length,
      expenses: expenses.length ? expenses.reduce((sum, value) => sum + value, 0) : null,
    };
  });

  const newVolunteers = volunteers.filter(volunteer => volunteer.createdAt >= start);
  const monthly = Array.from({ length: 12 }, (_, index) => {
    const day = new Date(Date.UTC(endDate.getUTCFullYear(), endDate.getUTCMonth() - 11 + index));
    const key = day.toISOString().slice(0, 7);
    const matching = eventRows.filter(event => event.date.startsWith(key));
    return {
      name: monthNames[day.getUTCMonth()], volunteers: newVolunteers.filter(volunteer => localDate(volunteer.createdAt).startsWith(key)).length,
      events: events.filter(event => event.date.toISOString().startsWith(key)).length,
      attended: matching.reduce((sum, event) => sum + event.attended, 0),
    };
  });

  const groups = (key: "gender" | "education"): CountGroup[] => {
    const labels = key === "gender" ? ["Kadın", "Erkek"] : ["Ortaokul", "Lise", "Üniversite", "Mezun / Çalışan"];
    const counts = new Map(labels.map(label => [label, 0]));
    for (const volunteer of volunteers) {
      const value = volunteer[key];
      const label = key === "education" && value && ["Lisans", "Ön Lisans", "Yüksek Lisans", "Doktora"].includes(value)
        ? "Üniversite" : value || "Belirtilmemiş";
      counts.set(label, (counts.get(label) ?? 0) + 1);
    }
    return [...counts].map(([label, count]) => ({ label, count }));
  };
  const active = volunteers.filter(volunteer => volunteer.active).length;
  const atRisk = volunteers.filter(volunteer => volunteer.active).flatMap(volunteer => {
    const last = volunteer.participants[0]?.event.date;
    if (last && endDate.getTime() - last.getTime() <= 120 * 86400000) return [];
    return [{ id: volunteer.id, name: volunteer.name, lastEvent: last?.toISOString().slice(0, 10) ?? null }];
  });
  const mostActive = volunteers.flatMap(volunteer => {
    const count = attendance.get(volunteer.id);
    return count ? [{ id: volunteer.id, name: volunteer.name, ...count }] : [];
  }).sort((a, b) => b.hours - a.hours || b.attended - a.attended || a.name.localeCompare(b.name, "tr")).slice(0, 10);
  const [title, filePrefix] = titles[tab];
  return {
    ...range, province: records.city, organization: user.organization.name, title, generatedAt,
    fileStem: filePrefix + "-" + localDate(generatedAt),
    totals: {
      volunteers: volunteers.length, newVolunteers: newVolunteers.length, active,
      activeRate: volunteers.length ? Math.round(active * 100 / volunteers.length) : 0,
      events: eventRows.length, registered, attended, rate: registered ? Math.round(attended * 100 / registered) : 0,
      hours, inactiveRisk: atRisk.length,
    },
    monthly, gender: groups("gender"), education: groups("education"),
    events: eventRows,
    volunteers: volunteers.map(({ id, name, profile, active }) => ({
      id, name, code: profile?.volunteerCode ?? null, active, ...(attendance.get(id) ?? { attended: 0, hours: 0 }),
    })),
    mostActive, atRisk: atRisk.slice(0, 12),
  };
}

reportsRouter.get("/reports", withProvince(async (scope, req, res) => {
  const data = await report(scope, reportRange(req.query));
  sendSuccess(res, {
    ...data, events: data.tab === "events" ? data.events : [],
    volunteers: data.tab === "volunteers" ? data.volunteers : [],
    mostActive: data.tab === "volunteers" ? data.mostActive : [], atRisk: data.tab === "volunteers" ? data.atRisk : [],
  });
}));

reportsRouter.get("/reports/export/:format", withProvince(async (scope, req, res) => {
  const format = req.params.format;
  if (format !== "xlsx" && format !== "pdf") throw new ValidationError("PDF veya Excel biçimi seçin.");
  const data = await report(scope, reportRange(req.query));
  const { exportPdf, exportWorkbook } = await import("./report-export");
  const file = format === "xlsx" ? await exportWorkbook(data) : await exportPdf(data);
  await writeAudit(req, "Rapor indirdi", scope.user.id, scope.records.organizationId, {
    target: data.title + (format === "xlsx" ? " (Excel)" : " (PDF)"),
  });
  res.attachment(data.fileStem + "." + format).send(file);
}));
