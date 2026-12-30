import { ipKeyGenerator } from 'express-rate-limit';
import { Router } from 'express';
import { authMiddleware } from '../middleware/auth';
import { createRateLimiter } from '../middleware/operations';
import { requireSuperAdmin, requireSupportSession } from '../middleware/superAdmin';
import * as controller from '../controllers/platformController';

// /api/platform: Gönüllü360 platform yöneticisi (süper admin) paneli.
const router = Router();
router.use(authMiddleware);

// Her oturum açmış kullanıcı sorabilir: platform yöneticisi miyim, destek modunda mıyım?
router.get('/access', controller.access);

// Destek modundaki token ile çağrılır (oturumu yenile / bitir).
router.post('/support-session/renew', requireSupportSession, controller.renewSupportSession);
router.post('/support-session/end', requireSupportSession, controller.endSupportSession);

// Aşağıdakiler yalnızca süper adminin kendi oturumu içindir.
router.use(requireSuperAdmin);

router.get('/overview', controller.overview);
router.get('/notifications', controller.notifications);

router.get('/organizations', controller.listOrganizations);
router.post('/organizations', controller.createOrganization);
router.patch('/organizations/:id', controller.updateOrganization);
router.delete('/organizations/:id', controller.deleteOrganization);
router.post('/organizations/:id/users', controller.addOrganizationUser);
router.get('/organizations/:id/support-accounts', controller.listSupportAccounts);
router.post(
  '/organizations/:id/support-session',
  createRateLimiter(15 * 60 * 1000, 30, req => `support:${(req as { user?: { id: string } }).user?.id || ipKeyGenerator(req.ip || 'unknown')}`, 'rl:support:'),
  controller.startSupportSession,
);
router.get('/support-sessions', controller.listSupportSessions);

router.get('/users', controller.listUsers);
router.patch('/users/:id', controller.updateUser);

router.get('/plans', controller.listPlans);
router.post('/plans', controller.createPlan);
router.put('/plans/:id', controller.updatePlan);
router.delete('/plans/:id', controller.deletePlan);
router.get('/subscriptions', controller.listSubscriptions);

router.get('/tickets', controller.listTickets);
router.post('/tickets/:id/replies', controller.replyToTicket);
router.patch('/tickets/:id', controller.updateTicketStatus);

export default router;
