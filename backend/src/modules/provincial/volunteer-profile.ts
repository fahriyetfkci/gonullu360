import { Prisma } from "@prisma/client";
import { Request, Router } from "express";
import { z } from "zod";
import { prisma } from "../../database/prisma";
import { NotFoundError, ValidationError } from "../../shared/errors";
import { sendSuccess } from "../../shared/response";
import { withProvince } from "./with-province";

export const volunteerProfileRouter = Router();

function volunteerId(req: Request): number {
  const id = req.params.id;
  if (typeof id !== "string" || !/^[1-9]\d{0,9}$/.test(id) || Number(id) > 2147483647) {
    throw new NotFoundError("Gönüllü bulunamadı.");
  }
  return Number(id);
}

volunteerProfileRouter.get("/volunteers/:id", withProvince(async ({ records, events: eventScope }, req, res) => {
  const volunteer = await prisma.volunteer.findFirst({
    where: { ...records, id: volunteerId(req) },
    select: {
      id: true, name: true, city: true, gender: true, age: true, education: true, active: true, createdAt: true, kvkkConsent: true,
      profile: { select: {
        volunteerCode: true, district: true, phone: true, email: true, birthDate: true, department: true, profession: true,
        source: true, sourceCreatedBy: true, groups: true, consentAt: true, guardianConsent: true,
        managerNote: true, managerNoteUpdatedAt: true,
        managerNoteAuthor: { select: { name: true, orgId: true } },
      } },
      interests: { orderBy: { interest: "asc" }, select: { interest: true } },
      educations: { orderBy: [{ current: "desc" }, { id: "desc" }], take: 1, select: { school: true, department: true } },
      profileNotes: { orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: { id: true, author: true, text: true, createdAt: true } },
      participants: {
        where: { event: { ...eventScope, status: { not: "CANCELLED" } } },
        orderBy: [{ event: { startsAt: "desc" } }, { eventId: "desc" }],
        select: { attended: true, hours: true, event: { select: { id: true, name: true, startsAt: true, status: true } } },
      },
    },
  });
  if (!volunteer) throw new NotFoundError("Gönüllü bulunamadı.");
  const { participants, profile, profileNotes, interests, educations, ...person } = volunteer;
  const attendance = participants.map(({ event, attended, hours }) => ({
    id: event.id, name: event.name, status: event.status, date: event.startsAt,
    attended: event.status === "COMPLETED" && attended, hours,
  }));
  const completed = attendance.filter(event => event.status === "COMPLETED");
  const attended = completed.filter(event => event.attended);
  const hours = attended.reduce((total, event) => total + event.hours, 0);
  const last = attended[0] ?? null;
  const rate = completed.length ? attended.length * 100 / completed.length : 0;
  const daysSince = last ? (Date.now() - last.date.getTime()) / 86400000 : Infinity;
  const recency = daysSince < 30 ? 25 : daysSince < 90 ? 15 : daysSince < 180 ? 8 : 2;
  const score = completed.length ? Math.round(Math.min(100, rate * .45 + Math.min(30, hours * 1.2) + recency)) : person.active ? 20 : 5;
  const inheritedNote = profile?.managerNote ? [{
    id: 0, text: profile.managerNote, createdAt: profile.managerNoteUpdatedAt ?? person.createdAt,
    author: profile.managerNoteAuthor?.orgId === records.organizationId ? profile.managerNoteAuthor.name : "Yönetici",
  }] : [];
  sendSuccess(res, {
    ...person, code: profile?.volunteerCode, phone: profile?.phone, email: profile?.email, district: profile?.district,
    profile: {
      birthDate: profile?.birthDate, university: educations[0]?.school, department: profile?.department || educations[0]?.department,
      profession: profile?.profession, source: profile?.source, createdBy: profile?.sourceCreatedBy,
      groups: profile?.groups ?? [], interests: interests.map(row => row.interest),
      consentAt: profile?.consentAt, guardianConsent: profile?.guardianConsent,
    },
    profileNotes: [...profileNotes, ...inheritedNote].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()),
    attendance, stats: { attended: attended.length, hours, last, rate: Math.round(rate), score },
  });
}));

const optionalText = (limit: number) => z.string().trim().max(limit).nullable().optional();
const editBody = z.object({
  name: z.string().trim().min(1).max(150).optional(), phone: optionalText(40),
  email: z.string().trim().max(254).email().nullable().optional(), gender: optionalText(50), education: optionalText(120),
  active: z.boolean().optional(),
}).strict().refine(value => Object.keys(value).length > 0);

volunteerProfileRouter.patch("/volunteers/:id", withProvince(async ({ records }, req, res) => {
  const parsed = editBody.safeParse(req.body);
  if (!parsed.success) throw new ValidationError("Gönüllü bilgilerini kontrol edin.");
  const id = volunteerId(req);
  const { phone, email, gender, education, ...data } = parsed.data;
  try {
    await prisma.volunteer.update({
      where: { id, ...records },
      data: {
        ...data,
        ...(gender !== undefined ? { gender: gender ?? "" } : {}),
        ...(education !== undefined ? { education: education ?? "" } : {}),
        ...(phone !== undefined || email !== undefined ? {
          profile: { upsert: { create: { phone, email }, update: { phone, email } } },
        } : {}),
      },
      select: { id: true },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") throw new NotFoundError("Gönüllü bulunamadı.");
    throw error;
  }
  sendSuccess(res, { updated: true });
}));

const noteBody = z.object({ text: z.string().trim().min(1).max(2000) }).strict();

volunteerProfileRouter.post("/volunteers/:id/notes", withProvince(async ({ records, user }, req, res) => {
  const parsed = noteBody.safeParse(req.body);
  if (!parsed.success) throw new ValidationError("Not en fazla 2000 karakter olabilir.");
  try {
    await prisma.volunteer.update({
      where: { ...records, id: volunteerId(req) },
      data: { profileNotes: { create: { text: parsed.data.text, author: user.name } } },
      select: { id: true },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") throw new NotFoundError("Gönüllü bulunamadı.");
    throw error;
  }
  sendSuccess(res, { added: true }, 201);
}));
