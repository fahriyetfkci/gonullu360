import { NextFunction, Request, Response, Router } from 'express';
import multer from 'multer';
import * as XLSX from 'xlsx';
import { z } from 'zod';
import { Role } from '@prisma/client';
import prisma from '../db/prisma';
import { AuthRequest, authMiddleware, requireManager, requireProvinceStaff } from '../middleware/auth';
import { provinceScope } from '../middleware/provinceScope';

// Veri Girişi: toplu gönüllü listesi yüklemeleri ve dönemsel rapor görevleri.
const router = Router();
router.use(authMiddleware, provinceScope);

const MAX_ROWS = 5000;
const ALLOWED_EXTENSIONS = ['csv', 'xlsx', 'xls'];
const fileUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => callback(null, ALLOWED_EXTENSIONS.includes(file.originalname.split('.').pop()?.toLowerCase() || '')),
});
const singleFile = (req: Request, res: Response, next: NextFunction) => fileUpload.single('file')(req, res, error => {
  if (error) return res.status(400).json({ error: error.code === 'LIMIT_FILE_SIZE' ? 'Dosya en fazla 10 MB olabilir' : 'Dosya yüklenemedi' });
  next();
});

const orgId = (req: AuthRequest) => req.user!.organizationId;
const isProvinceManager = (req: AuthRequest) => req.user!.role === Role.IL_SORUMLUSU;
const taskScopeWhere = (req: AuthRequest) => ({
  organizationId: orgId(req),
  ...(isProvinceManager(req) ? { provinceId: req.provinceId ?? -1 } : {}),
});
const parseId = (value: unknown) => { const id = Number(value); return Number.isInteger(id) && id > 0 ? id : null; };
const serializeUpload = <T extends { createdAt: Date }>(item: T) => ({ ...item, createdAt: item.createdAt.toISOString() });

function parseSpreadsheet(buffer: Buffer, fileName: string) {
  const isCsv = fileName.toLowerCase().endsWith('.csv');
  const workbook = isCsv
    ? XLSX.read(buffer.toString('utf8').replace(/^﻿/, ''), { type: 'string', raw: true })
    : XLSX.read(buffer, { type: 'buffer', cellDates: true });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!sheet) return { columns: [] as string[], rows: [] as string[][], rowCount: 0 };
  const table = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: false, defval: '', blankrows: false })
    .map(row => row.map(cell => String(cell ?? '').trim()))
    .filter(row => row.some(cell => cell !== ''));
  const [header = [], ...body] = table;
  const width = Math.max(header.length, ...body.slice(0, MAX_ROWS).map(row => row.length), 0);
  const columns = Array.from({ length: width }, (_, index) => header[index] || `Sütun ${index + 1}`);
  const rows = body.slice(0, MAX_ROWS).map(row => Array.from({ length: width }, (_, index) => row[index] ?? ''));
  return { columns, rows, rowCount: body.length };
}

/* ---------------- Yüklemeler (yalnızca ADMIN) ---------------- */
router.get('/uploads', requireManager, async (req: AuthRequest, res: Response) => {
  const uploads = await prisma.dataUpload.findMany({
    where: { organizationId: orgId(req) },
    orderBy: { createdAt: 'desc' },
    select: { id: true, fileName: true, size: true, status: true, rowCount: true, note: true, reviewedAt: true, createdAt: true, uploadedById: true, provinceId: true },
  });
  return res.json({ uploads: uploads.map(serializeUpload) });
});

router.get('/uploads/:id', requireManager, async (req: AuthRequest, res: Response) => {
  const id = parseId(req.params.id);
  const upload = id ? await prisma.dataUpload.findFirst({ where: { id, organizationId: orgId(req) } }) : null;
  if (!upload) return res.status(404).json({ error: 'Yükleme bulunamadı' });
  return res.json(serializeUpload(upload));
});

router.post('/uploads', requireManager, singleFile, async (req: AuthRequest, res: Response) => {
  if (!req.file) return res.status(400).json({ error: 'Lütfen CSV veya Excel dosyası seçin' });
  let parsed;
  try {
    parsed = parseSpreadsheet(req.file.buffer, req.file.originalname);
  } catch {
    return res.status(400).json({ error: 'Dosya içeriği okunamadı. Geçerli bir CSV veya Excel dosyası yükleyin.' });
  }
  const upload = await prisma.dataUpload.create({
    data: {
      organizationId: orgId(req),
      uploadedById: req.user!.id,
      fileName: req.file.originalname.slice(0, 255),
      size: req.file.size,
      columns: parsed.columns,
      rows: parsed.rows,
      rowCount: parsed.rowCount,
      note: parsed.rowCount > MAX_ROWS ? `İlk ${MAX_ROWS} satır saklandı.` : null,
    },
    select: { id: true, fileName: true, size: true, status: true, rowCount: true, note: true, reviewedAt: true, createdAt: true, uploadedById: true, provinceId: true },
  });
  return res.status(201).json(serializeUpload(upload));
});

router.patch('/uploads/:id', requireManager, async (req: AuthRequest, res: Response) => {
  const id = parseId(req.params.id);
  const { status } = z.object({ status: z.enum(['pending', 'approved', 'rejected']) }).parse(req.body);
  const result = id ? await prisma.dataUpload.updateMany({
    where: { id, organizationId: orgId(req) },
    data: { status, reviewedAt: status === 'pending' ? null : new Date() },
  }) : { count: 0 };
  if (!result.count) return res.status(404).json({ error: 'Yükleme bulunamadı' });
  return res.json({ id, status });
});

router.delete('/uploads/:id', requireManager, async (req: AuthRequest, res: Response) => {
  const id = parseId(req.params.id);
  const result = id ? await prisma.dataUpload.deleteMany({ where: { id, organizationId: orgId(req) } }) : { count: 0 };
  if (!result.count) return res.status(404).json({ error: 'Yükleme bulunamadı' });
  return res.json({ message: 'Yükleme silindi' });
});

/* ---------------- İl listesi (ADMIN görev ataması için) ---------------- */
router.get('/provinces', requireManager, async (_req: AuthRequest, res: Response) => {
  const provinces = await prisma.province.findMany({
    where: { isActive: true },
    select: { id: true, name: true },
    orderBy: { plateCode: 'asc' },
  });
  return res.json({ provinces });
});

/* ---------------- Rapor görevleri ---------------- */
const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Tarih YYYY-AA-GG biçiminde olmalı');
const optionalText = z.string().trim().max(200).optional().nullable();
const provinceIdField = z.number().int().positive().nullable().optional();
const taskInput = z.object({
  title: z.string().trim().min(2).max(160),
  region: optionalText,
  period: optionalText,
  responsible: optionalText,
  dueDate: dateString,
  provinceId: provinceIdField,
});
const taskPatch = z.object({
  status: z.enum(['todo', 'pending', 'approved']).optional(),
  summary: z.string().trim().max(5000).optional().nullable(),
  provinceId: provinceIdField,
});
const provinceTaskSubmit = z.object({
  status: z.literal('pending'),
  summary: z.string().trim().min(1).max(5000),
}).strict();

const serializeTask = (task: { dueDate: Date | null; createdAt: Date; updatedAt: Date; submittedAt: Date | null; approvedAt: Date | null }) => ({
  ...task,
  dueDate: task.dueDate ? task.dueDate.toISOString().slice(0, 10) : null,
});

async function validateProvinceId(provinceId: number | null | undefined) {
  if (provinceId === undefined || provinceId === null) return true;
  const province = await prisma.province.findUnique({ where: { id: provinceId }, select: { id: true } });
  return Boolean(province);
}

router.get('/report-tasks', requireProvinceStaff, async (req: AuthRequest, res: Response) => {
  const tasks = await prisma.reportTask.findMany({
    where: taskScopeWhere(req),
    orderBy: [{ dueDate: 'asc' }, { id: 'asc' }],
  });
  return res.json({ tasks: tasks.map(serializeTask) });
});

router.post('/report-tasks', requireManager, async (req: AuthRequest, res: Response) => {
  const input = taskInput.parse(req.body);
  if (!await validateProvinceId(input.provinceId)) {
    return res.status(422).json({ error: 'Geçersiz il seçimi' });
  }
  const task = await prisma.reportTask.create({
    data: {
      ...input,
      organizationId: orgId(req),
      provinceId: input.provinceId ?? null,
      dueDate: new Date(`${input.dueDate}T00:00:00.000Z`),
    },
  });
  return res.status(201).json(serializeTask(task));
});

router.patch('/report-tasks/:id', requireProvinceStaff, async (req: AuthRequest, res: Response) => {
  const id = parseId(req.params.id);

  if (isProvinceManager(req)) {
    const input = provinceTaskSubmit.parse(req.body);
    const result = id ? await prisma.reportTask.updateMany({
      where: {
        id,
        organizationId: orgId(req),
        provinceId: req.provinceId ?? -1,
        status: 'todo',
      },
      data: {
        summary: input.summary,
        status: 'pending',
        submittedAt: new Date(),
        approvedAt: null,
      },
    }) : { count: 0 };
    if (!result.count) {
      const current = id ? await prisma.reportTask.findFirst({
        where: { id, organizationId: orgId(req), provinceId: req.provinceId ?? -1 },
        select: { id: true },
      }) : null;
      if (!current) return res.status(404).json({ error: 'Rapor görevi bulunamadı' });
      return res.status(409).json({ error: 'Rapor görevinin durumu değişti; yalnızca girilecek durumdaki raporlar onaya gönderilebilir' });
    }
    const task = await prisma.reportTask.findUnique({ where: { id: id! } });
    if (!task) return res.status(404).json({ error: 'Rapor görevi bulunamadı' });
    return res.json(serializeTask(task));
  }

  const input = taskPatch.parse(req.body);
  const existing = id ? await prisma.reportTask.findFirst({ where: { id, organizationId: orgId(req) } }) : null;
  if (!existing) return res.status(404).json({ error: 'Rapor görevi bulunamadı' });
  if (!await validateProvinceId(input.provinceId)) {
    return res.status(422).json({ error: 'Geçersiz il seçimi' });
  }
  const task = await prisma.reportTask.update({
    where: { id: existing.id },
    data: {
      ...(input.summary !== undefined ? { summary: input.summary } : {}),
      ...(input.status ? { status: input.status } : {}),
      ...(input.provinceId !== undefined ? { provinceId: input.provinceId } : {}),
      ...(input.status === 'pending' ? { submittedAt: new Date() } : {}),
      ...(input.status === 'approved' ? { approvedAt: new Date() } : {}),
      ...(input.status === 'todo' ? { approvedAt: null } : {}),
    },
  });
  return res.json(serializeTask(task));
});

router.delete('/report-tasks/:id', requireManager, async (req: AuthRequest, res: Response) => {
  const id = parseId(req.params.id);
  const result = id ? await prisma.reportTask.deleteMany({ where: { id, organizationId: orgId(req) } }) : { count: 0 };
  if (!result.count) return res.status(404).json({ error: 'Rapor görevi bulunamadı' });
  return res.json({ message: 'Rapor görevi silindi' });
});

export default router;
