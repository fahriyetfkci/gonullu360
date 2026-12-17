import { z } from 'zod';
import { person } from '../community/community.schema';

const id = z.string().min(1).max(128);
const optionalDate = z.string().date().or(z.literal('')).optional();

export const reportQuery = z.object({ startDate: optionalDate, endDate: optionalDate })
  .refine(query => !query.startDate || !query.endDate || query.startDate <= query.endDate, 'Başlangıç tarihi bitişten sonra olamaz');

export const groupInput = z.object({ name: z.string().trim().min(2).max(80), color: z.string().regex(/^#[0-9a-fA-F]{6}$/) });
export const memberInput = z.object({ volunteerIds: z.array(z.number().int().positive()).min(1).max(500) });

export const audienceInput = z.discriminatedUnion('type', [
  z.object({ type: z.literal('ALL') }),
  z.object({ type: z.literal('GROUP'), value: id }),
  z.object({ type: z.literal('CITY'), value: z.string().trim().min(1).max(200) }),
  z.object({ type: z.literal('EVENT'), value: id }),
]);
export type Audience = z.infer<typeof audienceInput>;
export const messageInput = z.object({
  audience: audienceInput,
  subject: z.string().trim().min(2).max(160).regex(/^[^\r\n]*$/),
  body: z.string().trim().min(2).max(5000),
});

export const roleInput = z.object({ role: z.enum(['ADMIN', 'PRESIDENT', 'COORDINATOR', 'VOLUNTEER']) });

export const importRow = person.extend({
  phone: z.string().trim().max(40).optional().transform(value => value || null),
  email: z.string().trim().toLowerCase().email().or(z.literal('')).optional().transform(value => value || null),
});
export const importInput = z.object({ rows: z.array(z.unknown()).min(1).max(500) });
