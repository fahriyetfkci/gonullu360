import { Response, Router } from 'express';
import { Prisma, Role } from '@prisma/client';
import { z } from 'zod';
import prisma from '../db/prisma';
import { AuthRequest, authMiddleware, requireManager, requireProvinceStaff } from '../middleware/auth';
import { provinceScope } from '../middleware/provinceScope';
import { writeAudit } from '../services/audit';

// Gönüllü grupları: listeleme/üye görüntüleme il kapsamlı personel içindir;
// grup oluşturma/silme ve üyelik değişiklikleri yalnızca ADMIN yetkisindedir.
const router = Router();
router.use(authMiddleware, provinceScope, requireProvinceStaff);

const isProvinceScoped = (req: AuthRequest) => req.user!.role === Role.IL_SORUMLUSU;
const orgId = (req: AuthRequest) => req.user!.organizationId;
const groupSchema = z.object({
  name: z.string().trim().min(2, 'Grup adı en az 2 karakter olmalıdır').max(80, 'Grup adı en fazla 80 karakter olabilir'),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Geçerli bir renk seçin').optional(),
  provinceId: z.number().int().positive().nullable().optional(),
});
const memberSchema = z.object({ volunteerIds: z.array(z.number().int().positive()).min(1).max(200) }).strict();
const numericId = (value: unknown) => {
  const id = Number(Array.isArray(value) ? value[0] : value);
  return Number.isInteger(id) && id > 0 ? id : null;
};
const stringId = (value: unknown) => {
  const raw = Array.isArray(value) ? value[0] : value;
  return typeof raw === 'string' && raw.trim() ? raw.trim() : null;
};
const scopedGroupWhere = (req: AuthRequest) => ({
  organizationId: orgId(req),
  ...(isProvinceScoped(req) ? { provinceId: req.provinceId ?? -1 } : {}),
});

async function findGroup(req: AuthRequest, rawId: unknown) {
  const id = stringId(rawId);
  if (!id) return null;
  return prisma.volunteerGroup.findFirst({
    where: { id, ...scopedGroupWhere(req) },
    select: { id: true, name: true, color: true, provinceId: true },
  });
}

router.get('/', async (req: AuthRequest, res: Response) => {
  const groups = await prisma.volunteerGroup.findMany({
    where: scopedGroupWhere(req),
    orderBy: [{ name: 'asc' }, { createdAt: 'asc' }],
    select: { id: true, name: true, color: true, provinceId: true, createdAt: true, _count: { select: { members: true } } },
  });
  return res.json({
    groups: groups.map(({ _count, ...group }) => ({ ...group, memberCount: _count.members })),
  });
});

router.post('/', requireManager, async (req: AuthRequest, res: Response) => {
  const input = groupSchema.parse(req.body ?? {});
  const provinceId = isProvinceScoped(req) ? req.provinceId ?? null : input.provinceId ?? null;
  if (isProvinceScoped(req) && !provinceId) {
    return res.status(403).json({ error: 'İl kapsamı doğrulanmadan işlem yapılamaz' });
  }
  if (!isProvinceScoped(req) && provinceId) {
    const province = await prisma.province.findUnique({ where: { id: provinceId }, select: { id: true } });
    if (!province) return res.status(422).json({ error: 'Geçersiz il seçimi' });
  }
  try {
    const group = await prisma.volunteerGroup.create({
      data: {
        organizationId: orgId(req),
        provinceId,
        name: input.name,
        ...(input.color ? { color: input.color } : {}),
      },
      select: { id: true, name: true, color: true, provinceId: true, createdAt: true },
    });
    await writeAudit(req, 'GROUP_CREATE', req.user!.id, orgId(req), { name: group.name });
    return res.status(201).json({ ...group, memberCount: 0 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return res.status(409).json({ error: 'Bu isimde bir grup zaten var' });
    }
    throw error;
  }
});

router.delete('/:id', requireManager, async (req: AuthRequest, res: Response) => {
  const group = await findGroup(req, req.params.id);
  if (!group) return res.status(404).json({ error: 'Grup bulunamadı' });
  await prisma.volunteerGroup.delete({ where: { id: group.id } });
  await writeAudit(req, 'GROUP_DELETE', req.user!.id, orgId(req), { name: group.name });
  return res.json({ id: group.id });
});

router.get('/:id/members', async (req: AuthRequest, res: Response) => {
  const group = await findGroup(req, req.params.id);
  if (!group) return res.status(404).json({ error: 'Grup bulunamadı' });
  const members = await prisma.volunteerGroupMember.findMany({
    where: {
      groupId: group.id,
      ...(isProvinceScoped(req) ? { volunteer: { provinceId: req.provinceId ?? -1 } } : {}),
    },
    orderBy: { volunteer: { name: 'asc' } },
    select: {
      addedAt: true,
      volunteer: {
        select: {
          id: true, name: true, city: true, education: true, age: true, active: true,
          provinceId: true,
          profile: { select: { volunteerCode: true, phone: true, email: true } },
        },
      },
    },
  });
  return res.json({
    members: members.map(({ volunteer, addedAt }) => ({
      id: volunteer.id,
      name: volunteer.name,
      city: volunteer.city,
      education: volunteer.education,
      age: volunteer.age,
      active: volunteer.active,
      volunteerCode: volunteer.profile?.volunteerCode || `#${String(volunteer.id).padStart(5, '0')}`,
      phone: volunteer.profile?.phone ?? null,
      email: volunteer.profile?.email ?? null,
      addedAt,
    })),
  });
});

router.post('/:id/members', requireManager, async (req: AuthRequest, res: Response) => {
  const group = await findGroup(req, req.params.id);
  if (!group) return res.status(404).json({ error: 'Grup bulunamadı' });
  const { volunteerIds } = memberSchema.parse(req.body ?? {});
  const ids = [...new Set(volunteerIds)];
  const validCount = await prisma.volunteer.count({
    where: {
      id: { in: ids },
      organizationId: orgId(req),
      ...(isProvinceScoped(req) ? { provinceId: req.provinceId ?? -1 } : {}),
    },
  });
  if (validCount !== ids.length) return res.status(404).json({ error: 'Gönüllü bulunamadı' });
  const added = await prisma.volunteerGroupMember.createMany({
    data: ids.map(volunteerId => ({ groupId: group.id, volunteerId })),
    skipDuplicates: true,
  });
  await writeAudit(req, 'GROUP_MEMBERS_ADD', req.user!.id, orgId(req), { name: group.name, count: added.count });
  return res.status(201).json({ added: added.count });
});

router.delete('/:id/members/:volunteerId', requireManager, async (req: AuthRequest, res: Response) => {
  const group = await findGroup(req, req.params.id);
  if (!group) return res.status(404).json({ error: 'Grup bulunamadı' });
  const volunteerId = numericId(req.params.volunteerId);
  if (!volunteerId) return res.status(400).json({ error: 'Geçersiz gönüllü numarası' });
  const volunteer = await prisma.volunteer.findFirst({
    where: {
      id: volunteerId,
      organizationId: orgId(req),
      ...(isProvinceScoped(req) ? { provinceId: req.provinceId ?? -1 } : {}),
    },
    select: { id: true },
  });
  if (!volunteer) return res.status(404).json({ error: 'Gönüllü bulunamadı' });
  const removed = await prisma.volunteerGroupMember.deleteMany({ where: { groupId: group.id, volunteerId } });
  if (!removed.count) return res.status(404).json({ error: 'Gönüllü bu grupta değil' });
  await writeAudit(req, 'GROUP_MEMBER_REMOVE', req.user!.id, orgId(req), { name: group.name, volunteerId });
  return res.json({ volunteerId });
});

export default router;
