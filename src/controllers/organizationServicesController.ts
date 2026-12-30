import { Response } from 'express';
import { z } from 'zod';
import { AuthRequest } from '../middleware/auth';
import { writeAudit } from '../services/audit';
import { getOrganizationBilling, requestPlanChange } from '../services/billingService';
import { createOrganizationTicket, listOrganizationTickets } from '../services/platformService';

// STK yöneticisinin Gönüllü360 ile ilişkisi: abonelik bilgisi ve destek talepleri.
// Kurum her zaman token'dan alınır; istemciden gelen kurum kimliğine güvenilmez.

const planChangeSchema = z.object({ planId: z.string().min(1) }).strict();
const ticketSchema = z.object({ subject: z.string().trim().min(3).max(200), body: z.string().trim().min(3).max(5000) }).strict();

export async function billing(req: AuthRequest, res: Response) {
  return res.json(await getOrganizationBilling(req.user!.organizationId));
}

export async function createPlanChangeRequest(req: AuthRequest, res: Response) {
  const { planId } = planChangeSchema.parse(req.body);
  const ticket = await requestPlanChange(req.user!.organizationId, req.user!.id, planId);
  await writeAudit(req, 'PLAN_CHANGE_REQUESTED', req.user!.id, req.user!.organizationId, { planId, ticketId: ticket.id });
  return res.status(201).json({ ticket });
}

export async function listTickets(req: AuthRequest, res: Response) {
  return res.json({ tickets: await listOrganizationTickets(req.user!.organizationId) });
}

export async function createTicket(req: AuthRequest, res: Response) {
  const { subject, body } = ticketSchema.parse(req.body);
  const ticket = await createOrganizationTicket(req.user!.organizationId, req.user!.id, subject, body);
  await writeAudit(req, 'SUPPORT_TICKET_CREATED', req.user!.id, req.user!.organizationId, { ticketId: ticket.id });
  return res.status(201).json({ ticket });
}
