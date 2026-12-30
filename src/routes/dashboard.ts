import { Router } from 'express';
import { provinceStats, range, stats } from '../controllers/dashboardController';
import { authMiddleware, requireProvinceStaff } from '../middleware/auth';
import { organizationContext } from '../middleware/organization';
import { provinceScope } from '../middleware/provinceScope';

const router = Router();
// Dashboard yönetim verileri oturum ister; demo organizasyon fallback'i auth öncesinde devreye girmez.
router.use(authMiddleware);
router.use(organizationContext);
router.use(provinceScope);
router.get('/range', requireProvinceStaff, range);
router.get('/stats', requireProvinceStaff, stats);
// Rol kontrolü provinceStats içinde IL_SORUMLUSU olarak ayrıca doğrulanır; ADMIN 403 alır.
router.get('/province', provinceStats);
export default router;
