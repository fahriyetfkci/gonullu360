import { Router } from "express";
import { prisma } from "../../database/prisma";
import { ValidationError } from "../../shared/errors";
import { sendSuccess } from "../../shared/response";
import { withProvince } from "./with-province";

export const volunteerSearchRouter = Router();

interface SearchResult {
  id: number;
  name: string;
  code: string | null;
  district: string | null;
  active: boolean;
}

const normalize = (value: string): string => value.toLocaleLowerCase("tr").normalize("NFD")
  .replace(/\p{Diacritic}/gu, "").replace(/ı/g, "i");

volunteerSearchRouter.get("/search", withProvince(async ({ records }, req, res) => {
  const { q } = req.query;
  if (q !== undefined && (typeof q !== "string" || q.length > 120)) {
    throw new ValidationError("Arama metni en fazla 120 karakter olabilir.");
  }
  const query = (q ?? "").trim();
  if (query.length < 2) {
    const [stats, active, groups] = await prisma.$transaction([
      prisma.volunteer.aggregate({ where: records, _avg: { age: true }, _count: true }),
      prisma.volunteer.count({ where: { ...records, active: true } }),
      prisma.$queryRaw<{ group_name: string }[]>`
        SELECT group_name
        FROM volunteers v
        JOIN volunteer_profiles p ON p.volunteer_id = v.id
        CROSS JOIN LATERAL unnest(p.groups) AS member_group(group_name)
        WHERE v.organization_id = ${records.organizationId} AND v.city = ${records.city}
        GROUP BY group_name
        ORDER BY COUNT(DISTINCT v.id) DESC, group_name ASC
        LIMIT 1
      `,
    ]);
    sendSuccess(res, {
      stats: { active, total: stats._count, averageAge: stats._avg.age, province: records.city, largestGroup: groups[0]?.group_name ?? null },
      results: [],
    });
    return;
  }

  const match = "%" + normalize(query).replace(/[!%_]/g, character => "!" + character) + "%";
  const digits = query.replace(/\D/g, "");
  const phoneMatch = /^[\d+(). -]+$/.test(query) && digits.length >= 2 ? "%" + digits + "%" : null;
  const results = await prisma.$queryRaw<SearchResult[]>`
    SELECT v.id, v.name, p.volunteer_code AS code, p.district, v.active
    FROM volunteers v LEFT JOIN volunteer_profiles p ON p.volunteer_id = v.id
    WHERE v.organization_id = ${records.organizationId} AND v.city = ${records.city}
      AND (
        lower(translate(concat_ws(' ', v.name, p.volunteer_code, p.email, v.city, p.district), 'ÇĞİIÖŞÜçğıöşü', 'CGIIOSUcgiosu'))
          LIKE ${match} ESCAPE '!'
        OR CAST(v.id AS TEXT) LIKE ${match} ESCAPE '!'
        OR regexp_replace(p.phone, '[^0-9]', '', 'g') LIKE ${phoneMatch}
      )
    ORDER BY v.name, v.id
    LIMIT 40
  `;
  sendSuccess(res, { results });
}));
