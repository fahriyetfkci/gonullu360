import { Role } from "@prisma/client";
import { config } from "../config";
import prisma from "./prisma";
import { hashPassword, isStrongPassword } from "../security/password";

async function seed(): Promise<void> {
  const password = process.env.PROVINCIAL_DEMO_PASSWORD;
  if (config.appMode !== "demo" || config.nodeEnv === "production" || !password || !isStrongPassword(password)) {
    throw new Error("Demo modu ve güçlü bir PROVINCIAL_DEMO_PASSWORD gereklidir.");
  }
  const slug = "gonullu360";
  const email = "il-baskani@example.test";
  const province = "Sivas";
  const organization = await prisma.organization.upsert({
    where: { slug }, create: { slug, name: "Gönüllü360 Demo" }, update: {},
  });
  const organizationId = organization.id;
  const user = await prisma.user.upsert({
    where: { organizationId_email: { organizationId, email } },
    create: { organizationId, role: Role.PROVINCIAL, name: "İl Başkanı Demo", email, province,
      password: await hashPassword(password), isVerified: true },
    update: {},
  });
  if (user.role !== Role.PROVINCIAL || user.province !== province) throw new Error("Demo e-posta adresi başka bir hesaba bağlı.");

  await prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM "organizations" WHERE id = ${organizationId} FOR UPDATE`;
    const people = [
      ["Ceren Özbek", "Kadın", 31, "Mezun / Çalışan"], ["Deniz Aydın", "Kadın", 24, "Üniversite"],
      ["Mert Yalın", "Erkek", 28, "Üniversite"], ["Bora Kaya", "Erkek", 36, "Lise"],
    ] as const;
    const volunteers = [];
    for (const [index, [name, gender, age, education]] of people.entries()) {
      const volunteerCode = "ILB-DEMO-" + (index + 1);
      const existing = await tx.volunteerProfile.findUnique({
        where: { volunteerCode }, select: { volunteer: { select: { id: true, organizationId: true, city: true } } },
      });
      if (existing) {
        if (existing.volunteer.organizationId !== organizationId || existing.volunteer.city !== province) {
          throw new Error("Demo gönüllü kodu kullanımda.");
        }
        volunteers.push(existing.volunteer);
      } else {
        const createdAt = new Date(Date.now() - index * 34 * 86400000);
        volunteers.push(await tx.volunteer.create({ data: {
          organizationId, city: province, name, gender, age, education, createdAt, kvkkConsent: index % 2 === 0,
          profile: { create: {
            volunteerCode, district: index ? "Merkez" : "Şarkışla", source: "Demo", sourceCreatedBy: user.name,
            groups: [index % 2 ? "Çalışan Gençlik" : "Medya Ekibi"],
          } },
          interests: { create: { interest: index % 2 ? "Eğitim" : "Fotoğrafçılık" } },
        } }));
      }
    }
    for (const [index, name] of ["Demo · Medya Eğitimi", "Demo · Gönüllü Buluşması", "Demo · Kış Dayanışması"].entries()) {
      const existing = await tx.event.findFirst({ where: { organizationId, city: province, name }, select: { id: true } });
      if (existing) continue;
      const completed = index < 2;
      await tx.event.create({ data: {
        organizationId, city: province, name, completed, status: completed ? "COMPLETED" : "SCHEDULED",
        date: new Date(Date.now() + (completed ? -25 - index * 40 : 12) * 86400000),
        ...(completed ? {
          participants: { create: volunteers.map((volunteer, member) => ({
            volunteerId: volunteer.id, attended: member !== index + 1, hours: member !== index + 1 ? 3 + index : 0,
          })) },
          extras: { create: { kind: "expenses", data: { description: "Demo gideri", amount: 100 } } },
        } : {}),
      } });
    }
  });
  console.log("Demo İl Başkanı hesabı hazır: " + email);
}

seed().catch(error => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
