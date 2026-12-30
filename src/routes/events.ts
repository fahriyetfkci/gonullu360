import { Router } from 'express';
import multer from 'multer';
import { addParticipant, create, createGroup, createTask, deleteTask, detail, getReport, latest, list, options, overview, remove, removeParticipant, saveReport, update, updateNotes, updateParticipantAttendance, updateParticipantHours, updateParticipantsAttendance, updateTask, updateTaskDetails, uploadPoster } from '../controllers/eventController';
import { authMiddleware, requireManager, requireProvinceStaff } from '../middleware/auth';
import { provinceScope } from '../middleware/provinceScope';

const router = Router();
router.use(authMiddleware);
router.use(provinceScope);

const posterUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => callback(null, ['image/png', 'image/jpeg'].includes(file.mimetype)),
});
router.get('/', requireProvinceStaff, list);
router.get('/options', requireManager, options);
router.get('/overview', requireProvinceStaff, overview);
router.post('/groups', requireManager, createGroup);
router.post('/', requireProvinceStaff, create);
router.post('/poster', requireManager, posterUpload.single('poster'), uploadPoster);
router.get('/latest', requireProvinceStaff, latest);
router.get('/:id', requireProvinceStaff, detail);
router.put('/:id', requireProvinceStaff, update);
router.delete('/:id', requireManager, remove);
router.get('/:id/report', requireManager, getReport);
router.put('/:id/report', requireManager, saveReport);
router.put('/:id/notes', requireProvinceStaff, updateNotes);
router.post('/:id/tasks', requireManager, createTask);
router.put('/:id/tasks/:taskId', requireManager, updateTaskDetails);
router.patch('/:id/tasks/:taskId', requireManager, updateTask);
router.delete('/:id/tasks/:taskId', requireManager, deleteTask);
router.post('/:id/participants', requireProvinceStaff, addParticipant);
router.delete('/:id/participants/:participantId', requireProvinceStaff, removeParticipant);
router.patch('/:id/participants/attendance', requireProvinceStaff, updateParticipantsAttendance);
router.patch('/:id/participants/:participantId/attendance', requireProvinceStaff, updateParticipantAttendance);
router.patch('/:id/participants/:participantId/hours', requireProvinceStaff, updateParticipantHours);
export default router;
