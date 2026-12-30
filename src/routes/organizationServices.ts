import { ipKeyGenerator } from 'express-rate-limit';
import { Router } from 'express';
import { authMiddleware, requireManager } from '../middleware/auth';
import { createRateLimiter } from '../middleware/operations';
import * as controller from '../controllers/organizationServicesController';

// STK yöneticisi tarafı: /api/billing (abonelik ve ödeme) ve /api/support (Gönüllü360 destek talepleri).
const ticketLimiter = createRateLimiter(60 * 60 * 1000, 20, req => `ticket:${(req as { user?: { id: string } }).user?.id || ipKeyGenerator(req.ip || 'unknown')}`, 'rl:ticket:');

export const billingRoutes = Router();
billingRoutes.use(authMiddleware, requireManager);
billingRoutes.get('/', controller.billing);
billingRoutes.post('/change-requests', ticketLimiter, controller.createPlanChangeRequest);

export const supportRoutes = Router();
supportRoutes.use(authMiddleware, requireManager);
supportRoutes.get('/tickets', controller.listTickets);
supportRoutes.post('/tickets', ticketLimiter, controller.createTicket);
