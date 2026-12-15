import { Prisma } from '@prisma/client';

/** EventGroup.memberCount etkinlik ekranlarında okunur; üyelik değişince aynı işlemde güncellenir. */
export async function syncGroupCounts(tx: Prisma.TransactionClient, orgId: string): Promise<void> {
  await tx.$executeRaw`
    UPDATE "EventGroup" g
    SET "memberCount" = (SELECT COUNT(*) FROM volunteer_group_members m WHERE m.group_id = g.id)
    WHERE g."orgId" = ${orgId}`;
}
