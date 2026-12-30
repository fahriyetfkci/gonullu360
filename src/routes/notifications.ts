import { Router } from 'express';
import { create, list, readAll, readOne, remove } from '../controllers/notificationController';
import { authMiddleware, requireManager, requireProvinceStaff } from '../middleware/auth';
import { provinceScope } from '../middleware/provinceScope';

const router = Router();
router.use(authMiddleware, provinceScope);
router.put('/read-all', requireProvinceStaff, readAll);
router.get('/', requireProvinceStaff, list);
router.post('/', requireManager, create);
router.put('/:id/read', requireProvinceStaff, readOne);
router.delete('/:id', requireProvinceStaff, remove);
export default router;
