import { NextFunction, Request, Response, Router } from 'express';
import multer from 'multer';
import path from 'path';
import crypto from 'crypto';
import { mkdir, readFile, unlink, writeFile } from 'fs/promises';
import { z } from 'zod';
import prisma from '../db/prisma';
import { config } from '../config';
import { AuthRequest, authMiddleware, requireManager } from '../middleware/auth';

// Etkinlik ekleri: fotoğraflar, görevliler, harcamalar ve bağlı formlar.
const router = Router();
router.use(authMiddleware, requireManager);

const KINDS = ['photos', 'staff', 'expenses', 'forms'] as const;
type Kind = typeof KINDS[number];
const IMAGE_TYPES: Record<string, { extension: string; signature: number[] }> = {
  'image/jpeg': { extension: '.jpg', signature: [0xff, 0xd8, 0xff] },
  'image/png': { extension: '.png', signature: [0x89, 0x50, 0x4e, 0x47] },
  'image/webp': { extension: '.webp', signature: [0x52, 0x49, 0x46, 0x46] },
};

const photoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => callback(null, Boolean(IMAGE_TYPES[file.mimetype])),
});
const singlePhoto = (req: Request, res: Response, next: NextFunction) => photoUpload.single('photo')(req, res, error => {
  if (error) return res.status(400).json({ error: error.code === 'LIMIT_FILE_SIZE' ? 'Fotoğraf en fazla 8 MB olabilir' : 'Fotoğraf yüklenemedi' });
  next();
});

const photoDirectory = () => path.resolve(process.cwd(), config.eventPhotoDir);
const parseId = (value: unknown) => { const id = Number(value); return Number.isInteger(id) && id > 0 ? id : null; };

const schemas = {
  staff: z.object({
    name: z.string().trim().min(2).max(120),
    role: z.string().trim().min(1).max(80),
    phone: z.string().trim().max(40).optional().default(''),
  }),
  expenses: z.object({
    description: z.string().trim().min(1).max(200),
    category: z.string().trim().min(1).max(80),
    amount: z.coerce.number().positive().max(100_000_000),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  }),
  forms: z.object({
    formId: z.coerce.number().int().positive(),
    title: z.string().trim().max(200).optional(),
  }),
};

async function ownedEventId(req: AuthRequest) {
  const eventId = parseId(req.params.eventId);
  if (!eventId) return null;
  const count = await prisma.event.count({ where: { id: eventId, organizationId: req.user!.organizationId } });
  return count ? eventId : null;
}

const serialize = (item: { id: number; data: unknown; createdAt: Date; eventId: number; kind: string }) => ({
  ...(item.data as Record<string, unknown>),
  id: item.id,
  createdAt: item.createdAt,
  ...(item.kind === 'photos' ? { fileUrl: `/event-extras/${item.eventId}/photos/${item.id}/file` } : {}),
});

router.get('/:eventId/:kind', async (req: AuthRequest, res: Response) => {
  const kind = String(req.params.kind) as Kind;
  if (!KINDS.includes(kind)) return res.status(404).json({ error: 'Geçersiz ek türü' });
  const eventId = await ownedEventId(req);
  if (!eventId) return res.status(404).json({ error: 'Etkinlik bulunamadı' });
  const items = await prisma.eventExtra.findMany({ where: { eventId, kind }, orderBy: { createdAt: 'asc' } });
  return res.json({ items: items.map(serialize) });
});

router.get('/:eventId/photos/:id/file', async (req: AuthRequest, res: Response) => {
  const eventId = await ownedEventId(req);
  const id = parseId(req.params.id);
  const photo = eventId && id ? await prisma.eventExtra.findFirst({ where: { id, eventId, kind: 'photos' } }) : null;
  if (!photo?.storageKey) return res.status(404).json({ error: 'Fotoğraf bulunamadı' });
  const directory = photoDirectory();
  const filePath = path.resolve(directory, photo.storageKey);
  if (!filePath.startsWith(`${directory}${path.sep}`)) return res.status(400).json({ error: 'Geçersiz dosya yolu' });
  try {
    const buffer = await readFile(filePath);
    const mimeType = (photo.data as { mimeType?: string })?.mimeType || 'image/jpeg';
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Cache-Control', 'private, max-age=86400');
    return res.send(buffer);
  } catch {
    return res.status(404).json({ error: 'Fotoğraf dosyası bulunamadı' });
  }
});

router.post('/:eventId/photos', singlePhoto, async (req: AuthRequest, res: Response) => {
  const eventId = await ownedEventId(req);
  if (!eventId) return res.status(404).json({ error: 'Etkinlik bulunamadı' });
  if (!req.file) return res.status(400).json({ error: 'Yalnızca JPEG, PNG veya WEBP fotoğraf yüklenebilir' });
  const type = IMAGE_TYPES[req.file.mimetype];
  if (!type.signature.every((byte, index) => req.file!.buffer[index] === byte)) {
    return res.status(400).json({ error: 'Dosya geçerli bir görsel değil' });
  }
  const storageKey = `${req.user!.organizationId}-${eventId}-${crypto.randomUUID()}${type.extension}`;
  const directory = photoDirectory();
  await mkdir(directory, { recursive: true });
  await writeFile(path.resolve(directory, storageKey), req.file.buffer, { flag: 'wx' });
  const item = await prisma.eventExtra.create({
    data: { eventId, kind: 'photos', storageKey, data: { name: req.file.originalname.slice(0, 200), mimeType: req.file.mimetype, size: req.file.size } },
  });
  return res.status(201).json(serialize(item));
});

router.post('/:eventId/:kind', async (req: AuthRequest, res: Response) => {
  const kind = String(req.params.kind);
  if (kind !== 'staff' && kind !== 'expenses' && kind !== 'forms') return res.status(404).json({ error: 'Geçersiz ek türü' });
  const eventId = await ownedEventId(req);
  if (!eventId) return res.status(404).json({ error: 'Etkinlik bulunamadı' });
  const data = schemas[kind].parse(req.body) as Record<string, unknown>;

  if (kind === 'forms') {
    const form = await prisma.form.findFirst({ where: { id: Number(data.formId), organizationId: req.user!.organizationId }, select: { id: true, title: true } });
    if (!form) return res.status(404).json({ error: 'Form bulunamadı' });
    const exists = await prisma.eventExtra.findFirst({ where: { eventId, kind, data: { path: ['formId'], equals: form.id } } });
    if (exists) return res.status(409).json({ error: 'Bu form etkinliğe zaten bağlı' });
    data.title = form.title;
  }

  const item = await prisma.eventExtra.create({ data: { eventId, kind, data: data as object } });
  return res.status(201).json(serialize(item));
});

router.delete('/:eventId/:kind/:id', async (req: AuthRequest, res: Response) => {
  const eventId = await ownedEventId(req);
  const id = parseId(req.params.id);
  const item = eventId && id ? await prisma.eventExtra.findFirst({ where: { id, eventId, kind: String(req.params.kind) } }) : null;
  if (!item) return res.status(404).json({ error: 'Kayıt bulunamadı' });
  await prisma.eventExtra.delete({ where: { id: item.id } });
  // Destek modu kopyası gerçek STK'nın dosyasını gösterir; yalnızca bu kurumun yüklediği dosya diskten silinir.
  if (item.storageKey?.startsWith(`${req.user!.organizationId}-`)) {
    const directory = photoDirectory();
    const filePath = path.resolve(directory, item.storageKey);
    if (filePath.startsWith(`${directory}${path.sep}`)) await unlink(filePath).catch(() => undefined);
  }
  return res.json({ message: 'Kayıt silindi' });
});

export default router;
