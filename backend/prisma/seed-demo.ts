/**
 * Yerel geliştirme için kurgusal örnek veri.
 *   npm run backend:seed:demo            örnek veriyi (yeniden) oluşturur
 *   npm run backend:seed:demo -- --clear yalnızca örnek veriyi siler
 * Demo kayıtları @demo.example.com adresi veya "demo-" ön ekiyle işaretlidir; diğer kayıtlara dokunulmaz.
 */
import "dotenv/config";
import { randomBytes } from "node:crypto";
import argon2 from "argon2";
import { Prisma, PrismaClient, Role } from "@prisma/client";
import { syncGroupCounts } from "../src/modules/coordination/group.service";

const prisma = new PrismaClient();
const DOMAIN = "@demo.example.com";
const PREFIX = "demo-";
const DAY = 86_400_000;
const now = new Date();
const daysFromNow = (days: number): Date => new Date(now.getTime() + days * DAY);

// Sabit tohum: her çalıştırmada aynı kişiler oluşur.
let seed = 360;
function random(): number {
  seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
  return seed / 2_147_483_648;
}
const pick = <T>(items: readonly T[]): T => items[Math.floor(random() * items.length)];
const between = (min: number, max: number): number => min + Math.floor(random() * (max - min + 1));
const ascii = (text: string): string => text.toLocaleLowerCase("tr-TR").replace(/ı/g, "i").replace(/ş/g, "s").replace(/ğ/g, "g").replace(/ü/g, "u").replace(/ö/g, "o").replace(/ç/g, "c").replace(/[^a-z0-9]+/g, ".");

const women = ["Merve", "Zeynep", "Elif", "Hatice", "Büşra", "Esra", "Kübra", "Ayşe", "Fatma", "Ceren", "Defne", "Asya"];
const men = ["Yusuf", "Onur", "Furkan", "Yasin", "Berk", "Ahmet", "Kerem", "İbrahim", "Enes", "Talha", "Eymen", "Selim"];
const surnames = ["Aksoy", "Güneş", "Bayram", "Doğan", "Çelik", "Öztürk", "Kaya", "Tekin", "Kılıç", "Aydın", "Yıldız", "Şahin", "Demir", "Koç", "Polat", "Arslan"];
const cities = ["İstanbul", "İstanbul", "İstanbul", "İstanbul", "Ankara", "Ankara", "İzmir", "İzmir", "Bursa", "Konya", "Kocaeli", "Gaziantep", "Trabzon", "Sivas", "Antalya", "Samsun", "Kayseri", "Diyarbakır", "Van", "Eskişehir", "Erzurum"];
const interests = ["Eğitim", "Afet yardımı", "Çevre", "Çocuk", "Yaşlı ziyareti", "Medya", "Fotoğrafçılık", "Lojistik", "İlk yardım"];
const departments = ["Bilgisayar Mühendisliği", "Psikoloji", "Hukuk", "Tıp", "İşletme", "Sosyal Hizmet", "Öğretmenlik"];

interface Person { name: string; city: string; gender: string; age: number; education: string; phone: string; email: string }
function createPerson(kind: string, index: number): Person {
  const gender = random() < 0.54 ? "Kadın" : "Erkek";
  const age = random() < 0.65 ? between(17, 28) : between(29, 58);
  const name = `${pick(gender === "Kadın" ? women : men)} ${pick(surnames)}`;
  const education = age <= 18 ? "Lise" : age <= 24 ? "Üniversite" : pick(["Üniversite", "Mezun / Çalışan", "Mezun / Çalışan", "Yüksek Lisans"]);
  // 0500 bloğu ve example.com gerçek kişilere ait değildir.
  return { name, city: pick(cities), gender, age, education, phone: `0500 000 ${kind === "v" ? 1 : 2}${String(index).padStart(3, "0")}`, email: `${ascii(name)}.${kind}${index}${DOMAIN}` };
}

const demoProfile = { phone: "0500 000 0000", jobTitle: "Gönüllü Koordinatörü", about: "Gönüllü kayıt, etkinlik ve iletişim süreçlerini yürütüyor.", address: "İstanbul" };

async function clear(tx: Prisma.TransactionClient, orgId: string): Promise<void> {
  const byId = { startsWith: PREFIX };
  await tx.message.deleteMany({ where: { organizationId: orgId, id: byId } });
  await tx.notification.deleteMany({ where: { organizationId: orgId, message: { startsWith: "Örnek: " } } });
  await tx.event.deleteMany({ where: { orgId, id: byId } });
  await tx.form.deleteMany({ where: { orgId, id: byId } });
  await tx.application.deleteMany({ where: { organizationId: orgId, email: { endsWith: DOMAIN } } });
  await tx.volunteer.deleteMany({ where: { organizationId: orgId, profile: { email: { endsWith: DOMAIN } } } });
  // Gerçek bir etkinlikte kullanılmaya başlanan demo grubu korunur.
  await tx.eventGroup.deleteMany({ where: { orgId, id: byId, events: { none: {} } } });
  await tx.user.deleteMany({ where: { orgId, email: { endsWith: DOMAIN } } });
  await tx.user.updateMany({ where: { orgId, role: "COORDINATOR", ...demoProfile }, data: { phone: null, jobTitle: null, about: null, address: null } });
  await syncGroupCounts(tx, orgId);
}

const field = (id: string, type: string, label: string, required: boolean, extra: object = {}): object => ({ id: `${PREFIX}${id}`, type, label, required, ...extra });
const forms = [
  { key: "genel-basvuru", title: "Genel Gönüllü Başvuru Formu", description: "Gönüllü olmak isteyenler için kısa başvuru formu.", responses: 14, published: true,
    fields: [field("g-ad", "full_name", "Ad Soyad", true), field("g-email", "email", "E-posta", true), field("g-alan", "multiple_choice", "Hangi alanda gönüllü olmak istersiniz?", true, { options: ["Eğitim", "Saha", "Medya"] }), field("g-neden", "long_text", "Neden gönüllü olmak istiyorsunuz?", false)] },
  { key: "kamp-kayit", title: "Gençlik Kampı Kayıt Formu", description: "Kış kampı katılım kaydı.", responses: 9, published: true,
    fields: [field("k-ad", "full_name", "Ad Soyad", true), field("k-tel", "phone", "Telefon", true), field("k-beden", "multiple_choice", "Tişört bedeni", true, { options: ["S", "M", "L", "XL"] })] },
  { key: "memnuniyet", title: "Gönüllü Memnuniyet Anketi (Taslak)", description: "Yıl sonu değerlendirmesi.", responses: 0, published: false,
    fields: [field("m-puan", "multiple_choice", "Genel memnuniyetiniz", true, { options: ["Çok iyi", "İyi", "Orta", "Zayıf"] }), field("m-oneri", "long_text", "Önerileriniz", false)] },
];

// [ad, gün farkı, süre (saat), yer (null: online), kontenjan, katılımcı, durum]
type EventRow = [string, number, number, string | null, number, number, "COMPLETED" | "SCHEDULED" | "CANCELLED"];
const events: EventRow[] = [
  ["Yılbaşı Öncesi Kırtasiye Desteği", -330, 4, "Ankara, Altındağ", 30, 12, "COMPLETED"],
  ["Psikososyal Destek Eğitimi", -290, 6, null, 120, 18, "COMPLETED"],
  ["Ramazan Kolisi Hazırlığı", -255, 5, "İstanbul, Fatih", 60, 24, "COMPLETED"],
  ["Fidan Dikimi", -220, 4, "Bursa, Osmangazi", 50, 21, "COMPLETED"],
  ["Huzurevi Ziyareti", -185, 3, "Kocaeli, İzmit", 25, 14, "COMPLETED"],
  ["Yaz Okulu Gönüllüleri", -150, 6, "Konya, Selçuklu", 40, 27, "COMPLETED"],
  ["Sahil Temizliği", -110, 3, "Trabzon, Ortahisar", 80, 35, "COMPLETED"],
  ["Okula Dönüş Kitap Kampanyası", -80, 5, "İzmir, Konak", 60, 31, "COMPLETED"],
  ["İlk Yardım Eğitimi", -45, 6, "Ankara, Çankaya", 45, 38, "COMPLETED"],
  ["Kışlık Giysi Tasnifi", -18, 4, "Sivas, Merkez", 40, 29, "COMPLETED"],
  ["Açık Hava Film Gecesi", -60, 3, "Antalya, Muratpaşa", 100, 0, "CANCELLED"],
  ["Mahalle İftarı Değerlendirme Toplantısı", -4, 2, null, 30, 11, "SCHEDULED"],
  ["Kampüs Temsilcileri Toplantısı", 3, 2, "İstanbul, Üsküdar", 40, 17, "SCHEDULED"],
  ["Genç Gönüllü Buluşması", 8, 3, "İzmir, Bornova", 120, 22, "SCHEDULED"],
  ["Afet Farkındalık Webinarı", 13, 2, null, 500, 41, "SCHEDULED"],
  ["Kış Yardımı Koli Hazırlığı", 19, 5, "Sivas, Merkez", 60, 13, "SCHEDULED"],
  ["Gençlik Kış Kampı", 34, 48, "Bursa, Uludağ", 80, 19, "SCHEDULED"],
];

async function create(tx: Prisma.TransactionClient, orgId: string, passwordHash: string): Promise<void> {
  const coordinator = await tx.user.findFirst({ where: { orgId, role: "COORDINATOR" }, orderBy: { createdAt: "asc" } });
  const author = coordinator ?? await tx.user.findFirst({ where: { orgId, role: "ADMIN" }, orderBy: { createdAt: "asc" } });

  const people: Array<[string, Role, boolean, number | null]> = [["Hatice Demir", "COORDINATOR", true, 1], ["Onur Özbek", "VOLUNTEER", true, 3], ["Seda Kılıç", "VOLUNTEER", true, 12], ["Yusuf Bali", "VOLUNTEER", false, null]];
  for (const [name, role, isVerified, lastLogin] of people) {
    await tx.user.create({ data: { orgId, name, role, isVerified, email: `${ascii(name)}${DOMAIN}`, passwordHash, lastLoginAt: lastLogin === null ? null : daysFromNow(-lastLogin) } });
  }
  // Kullanıcının kendi doldurduğu profil ezilmez.
  if (coordinator && !coordinator.phone && !coordinator.jobTitle && !coordinator.about && !coordinator.address) {
    await tx.user.update({ where: { id: coordinator.id }, data: demoProfile });
  }

  const volunteers: Array<{ id: number; createdAt: Date; active: boolean; person: Person }> = [];
  for (let index = 0; index < 120; index += 1) {
    const person = createPerson("v", index);
    const { phone, email, ...fields } = person;
    const createdAt = daysFromNow(-Math.floor(430 * (1 - index / 120)) - 1);
    const active = random() < 0.85;
    const volunteer = await tx.volunteer.create({ data: { ...fields, active, createdAt, organizationId: orgId } });
    const student = person.education === "Üniversite" || person.education === "Yüksek Lisans";
    const department = student ? pick(departments) : null;
    const hasNote = index % 6 === 0 && author;
    await tx.volunteerProfile.create({ data: {
      volunteerId: volunteer.id, volunteerCode: `#${String(volunteer.id).padStart(5, "0")}`, phone, email, department,
      address: `${person.city} merkez`, birthDate: new Date(Date.UTC(now.getUTCFullYear() - person.age, 0, between(1, 28))),
      coverLetter: "Boş zamanlarımda topluma katkı sağlamak ve yeni insanlarla tanışmak istiyorum.",
      ...(hasNote ? { managerNote: pick(["Ekip çalışmasına yatkın, saha etkinliklerinde destek olabilir.", "Hafta sonları müsait.", "Etkinlik sorumluluğu almak istiyor."]), managerNoteAuthorId: author.id, managerNoteUpdatedAt: daysFromNow(-between(1, 60)) } : {}),
    } });
    await tx.volunteerInterest.createMany({ data: [...new Set([pick(interests), pick(interests), pick(interests)])].map(interest => ({ volunteerId: volunteer.id, interest })) });
    if (student) await tx.volunteerEducation.create({ data: { volunteerId: volunteer.id, level: person.education, school: `${person.city} Üniversitesi`, department, startYear: now.getFullYear() - between(1, 3), current: true } });
    volunteers.push({ id: volunteer.id, createdAt, active, person });
  }

  for (const [id, name, color] of [["medya", "Medya Ekibi", "#c94f7c"], ["arama-kurtarma", "Arama Kurtarma", "#e0901f"]]) {
    await tx.eventGroup.upsert({ where: { orgId_name: { orgId, name } }, create: { id: `${PREFIX}grup-${id}`, orgId, name, color }, update: {} });
  }
  const groups = await tx.eventGroup.findMany({ where: { orgId } });
  const groupId = (name: string): string | undefined => groups.find(group => group.name === name)?.id;
  const memberships = volunteers.flatMap(({ id, person }) => [
    person.education === "Lise" ? groupId("Lise") : person.education === "Mezun / Çalışan" ? groupId("Çalışan Gençlik") : groupId("Üniversite"),
    random() < 0.3 ? groupId("Genel") : undefined, random() < 0.15 ? groupId("Medya Ekibi") : undefined, random() < 0.12 ? groupId("Arama Kurtarma") : undefined,
  ].flatMap(group => group ? [{ volunteerId: id, groupId: group }] : []));
  await tx.volunteerGroupMember.createMany({ data: memberships, skipDuplicates: true });
  await syncGroupCounts(tx, orgId);

  let pendingApplications = 0;
  for (let index = 0; index < 26; index += 1) {
    const person = createPerson("b", index);
    if (index >= 12) pendingApplications += 1;
    await tx.application.create({ data: {
      ...person, organizationId: orgId, status: index < 5 ? "Reddedildi" : index < 12 ? "İncelemede" : "İşlem Bekliyor", address: `${person.city} merkez`,
      interests: JSON.stringify([...new Set([pick(interests), pick(interests)])]), coverLetter: "Derneğinizin çalışmalarını takip ediyorum ve gönüllü olarak destek vermek istiyorum.",
      evaluationNote: index < 5 ? "Bu dönem için uygun görev bulunamadı." : null, createdAt: daysFromNow(-(26 - index) * 1.3),
    } });
  }

  for (const [order, form] of forms.entries()) {
    const schema = { schemaVersion: 1, id: `${PREFIX}${form.key}`, title: form.title, description: form.description, sections: [{ id: `${PREFIX}${form.key}-bolum`, title: "", fields: form.fields }] } as Prisma.InputJsonObject;
    const publishedAt = form.published ? daysFromNow(-60) : null;
    const id = `${PREFIX}form-${form.key}`;
    await tx.form.create({ data: {
      id, orgId, clientFormId: `${PREFIX}${form.key}`, title: form.title, description: form.description, draftSchema: schema, createdById: author?.id,
      publishedVersion: form.published ? 1 : 0, publishedAt, createdAt: daysFromNow(-70 + order),
      ...(publishedAt ? { versions: { create: { version: 1, schema, publishedById: author?.id, publishedAt } } } : {}),
    } });
    for (let index = 0; index < form.responses; index += 1) {
      const person = createPerson("f", order * 100 + index);
      const answers: Record<string, string> = form.key === "genel-basvuru"
        ? { [`${PREFIX}g-ad`]: person.name, [`${PREFIX}g-email`]: person.email, [`${PREFIX}g-alan`]: pick(["Eğitim", "Saha", "Medya"]), [`${PREFIX}g-neden`]: "Topluma katkı sağlamak istiyorum." }
        : { [`${PREFIX}k-ad`]: person.name, [`${PREFIX}k-tel`]: person.phone, [`${PREFIX}k-beden`]: pick(["S", "M", "L", "XL"]) };
      await tx.formSubmission.create({ data: { formId: id, formVersion: 1, answers, submittedAt: daysFromNow(-index * 2 - 1) } });
    }
  }

  const participantsByEvent = new Map<string, number>();
  for (const [index, [name, offset, hours, address, capacity, participantCount, status]] of events.entries()) {
    const startsAt = daysFromNow(offset);
    startsAt.setUTCHours(7 + index % 6, 0, 0, 0); // Türkiye saatiyle 10:00-15:00
    const eligible = volunteers.filter(volunteer => volunteer.active && volunteer.createdAt < startsAt).map(volunteer => ({ volunteer, order: random() })).sort((a, b) => a.order - b.order).slice(0, participantCount);
    participantsByEvent.set(name, eligible.length);
    const eventGroups = [groupId(["Genel", "Üniversite", "Çalışan Gençlik"][index % 3])].filter((id): id is string => Boolean(id));
    await tx.event.create({ data: {
      id: `${PREFIX}etkinlik-${index + 1}`, orgId, createdById: author?.id, name, slug: `${PREFIX}${ascii(name).replace(/\./g, "-")}`.slice(0, 80).replace(/-+$/, ""),
      type: address ? "IN_PERSON" : "ONLINE", status, startsAt, endsAt: new Date(startsAt.getTime() + hours * 3_600_000), address, capacity,
      contactInfo: `etkinlik${DOMAIN}`, description: `${name} için gönüllü buluşması.`, registrationFormId: name === "Gençlik Kış Kampı" ? `${PREFIX}form-kamp-kayit` : null,
      groups: { create: eventGroups.map(id => ({ groupId: id })) }, participants: { create: eligible.map(({ volunteer }) => ({ volunteerId: volunteer.id })) },
    } });
  }

  // Yalnızca gönderim geçmişi kaydı; betik hiçbir e-posta göndermez.
  // Alıcı sayıları oluşturulan kayıtlardan hesaplanır; ekranlardaki sayılarla tutarlı kalır.
  const activeVolunteers = volunteers.filter(volunteer => volunteer.active);
  const universityId = groupId("Üniversite");
  const universityMembers = new Set(memberships.filter(member => member.groupId === universityId).map(member => member.volunteerId));
  const messages: Array<[string, string, string, number, number, number]> = [
    ["İlk Yardım Eğitimi hatırlatması", "Etkinlik: İlk Yardım Eğitimi", "SENT", participantsByEvent.get("İlk Yardım Eğitimi") ?? 0, 0, -47],
    ["Kış kampı kayıtları açıldı", "Grup: Üniversite", "PARTIAL", activeVolunteers.filter(volunteer => universityMembers.has(volunteer.id)).length, 3, -21],
    ["Emeğiniz için teşekkürler", "Etkinlik: Kışlık Giysi Tasnifi", "SENT", participantsByEvent.get("Kışlık Giysi Tasnifi") ?? 0, 0, -16],
    ["İstanbul gönüllü buluşması", "İl: İstanbul", "SENT", activeVolunteers.filter(volunteer => volunteer.person.city === "İstanbul").length, 0, -6],
    ["Aralık bülteni", "Tüm aktif gönüllüler", "SENT", activeVolunteers.length, 0, -2],
  ];
  await tx.message.createMany({ data: messages.map(([subject, audience, status, recipientCount, failedCount, offset], index) => ({ id: `${PREFIX}mesaj-${index + 1}`, organizationId: orgId, senderId: author?.id, subject, body: "Merhaba {ad},\n\nBu bir örnek gönderim kaydıdır.", audience, status, recipientCount, sentCount: recipientCount - failedCount, failedCount, createdAt: daysFromNow(offset) })) });

  const notificationTexts = [
    `Örnek: ${pendingApplications} yeni gönüllü başvurusu inceleme bekliyor.`,
    "Örnek: Kampüs Temsilcileri Toplantısı yaklaşıyor.",
    `Örnek: Kışlık Giysi Tasnifi tamamlandı, ${participantsByEvent.get("Kışlık Giysi Tasnifi") ?? 0} gönüllü katıldı.`,
  ];
  const staff = await tx.user.findMany({ where: { orgId, role: { in: ["ADMIN", "PRESIDENT", "COORDINATOR"] }, email: { not: { endsWith: DOMAIN } } }, select: { id: true } });
  await tx.notification.createMany({ data: staff.flatMap(({ id }) => notificationTexts.map((message, index) => ({ organizationId: orgId, userId: id, message, read: index === 2, createdAt: daysFromNow(-index - 0.1) }))) });
}

async function main(): Promise<void> {
  if (process.env.NODE_ENV === "production") throw new Error("Demo verisi üretim ortamında çalıştırılamaz");
  const organization = await prisma.organization.findUnique({ where: { slug: "ihh" } });
  if (!organization) throw new Error("Önce npm run backend:seed çalıştırın");
  const clearOnly = process.argv.includes("--clear");
  // Demo kullanıcılarının parolası rastgeledir ve saklanmaz; bu hesaplarla giriş yapılamaz.
  const passwordHash = await argon2.hash(randomBytes(32).toString("hex"), { type: argon2.argon2id });
  await prisma.$transaction(async tx => {
    await clear(tx, organization.id);
    if (!clearOnly) await create(tx, organization.id, passwordHash);
  }, { timeout: 120_000 });
  console.log(clearOnly ? "Demo verisi silindi." : `Demo verisi hazır: 120 gönüllü, 26 başvuru, ${events.length} etkinlik, ${forms.length} form.`);
}

main()
  .catch((error: unknown) => { console.error("Demo seed failed", error); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
