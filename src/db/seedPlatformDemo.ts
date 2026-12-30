import { randomBytes } from 'crypto';
import { Role, SubscriptionStatus, SupportTicketStatus } from '@prisma/client';
import { config } from '../config';
import { hashPassword } from '../security/password';
import prisma from './prisma';

// Süper admin panelinin tüm ekranlarını örnek veriyle doldurur (yalnızca deneme veritabanı için).
// Kullanım: npm run build && node dist/db/seedPlatformDemo.js
// Önce seedPlatform çalıştırılmış olmalıdır (paketler ve süper admin).
// Tekrar çalıştırmak güvenlidir: "demo-" ile başlayan STK'lar varsa hiçbir şey eklenmez.
// Var olan demo STK'lara eksik kişileri eklemek için: node dist/db/seedPlatformDemo.js --ekip
// Silmek için: node dist/db/seedPlatformDemo.js --sil

const DAY = 24 * 60 * 60 * 1000;
const daysFromNow = (days: number) => new Date(Date.now() + days * DAY);
const SUPPORT_TEAM = 'Gönüllü360 Destek Ekibi';

const maleNames = ['Ahmet', 'Mehmet', 'Mustafa', 'Emre', 'Burak', 'Can', 'Kerem', 'Murat', 'Oğuz', 'Serkan', 'Yusuf', 'Hakan'];
const femaleNames = ['Ayşe', 'Fatma', 'Zeynep', 'Elif', 'Merve', 'Selin', 'Büşra', 'Derya', 'Gizem', 'Esra', 'Nur', 'Ece'];
const surnames = ['Yılmaz', 'Kaya', 'Demir', 'Şahin', 'Çelik', 'Yıldız', 'Aydın', 'Öztürk', 'Arslan', 'Doğan', 'Kılıç', 'Aslan', 'Koç', 'Kurt'];
const educationLevels = ['Lise', 'Ön Lisans', 'Lisans', 'Yüksek Lisans'];

// Basit, tekrarlanabilir rastgele sayı üreteci: her çalıştırmada aynı veri oluşur.
let seed = 360;
const random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const pick = <T>(list: T[]) => list[Math.floor(random() * list.length)];

type DemoOrg = {
  slug: string; name: string; type: string; city: string; plan: string; status: SubscriptionStatus;
  endsInDays: number; startedDaysAgo: number; volunteers: number; smsUsed: number; suspended?: boolean;
  president: string; team: { name: string; jobTitle: string; role?: Role; inactive?: boolean }[];
};

const levelTeam = ([regional, provincial, officer]: string[], region: string, city: string) => [
  { name: regional, jobTitle: `${region} Bölge Başkanı` }, { name: provincial, jobTitle: `${city} İl Başkanı` }, { name: officer, jobTitle: `${city} İl Gönüllü Sorumlusu` },
];

const organizations: DemoOrg[] = [
  { slug: 'demo-mavi-umut', name: 'Mavi Umut Derneği', type: 'Dernek', city: 'İstanbul', plan: 'Profesyonel', status: SubscriptionStatus.ACTIVE,
    endsInDays: 210, startedDaysAgo: 155, volunteers: 340, smsUsed: 8200, president: 'Selin Aydın',
    team: [{ name: 'Kerem Doğan', jobTitle: 'Genel Sekreter' }, { name: 'Elif Koç', jobTitle: 'Gönüllü Koordinatörü' }, { name: 'Murat Kurt', jobTitle: 'Saha Sorumlusu', role: Role.VOLUNTEER }, ...levelTeam(['Kazım Aslan', 'Onur Demir', 'Esra Kılıç'], 'Marmara', 'İstanbul')] },
  { slug: 'demo-anadolu-gida', name: 'Anadolu Gıda Bankası Vakfı', type: 'Vakıf', city: 'Ankara', plan: 'Tam Yönetim Paketi', status: SubscriptionStatus.ACTIVE,
    endsInDays: 38, startedDaysAgo: 327, volunteers: 620, smsUsed: 41000, president: 'Mehmet Arslan',
    team: [{ name: 'Zeynep Çelik', jobTitle: 'Genel Müdür' }, { name: 'Oğuz Şahin', jobTitle: 'Lojistik Sorumlusu' }, { name: 'Derya Yıldız', jobTitle: 'İletişim Uzmanı' }, { name: 'Can Öztürk', jobTitle: 'Muhasebe', inactive: true }, { name: 'Hakan Kaya', jobTitle: 'Gönüllü Koordinatörü' }, ...levelTeam(['Hatice Yılmaz', 'Yusuf Koç', 'Nur Aydın'], 'İç Anadolu', 'Ankara')] },
  { slug: 'demo-ege-doga', name: 'Ege Doğa Gönüllüleri', type: 'Platform / İnisiyatif', city: 'İzmir', plan: 'Başlangıç', status: SubscriptionStatus.TRIAL,
    endsInDays: 9, startedDaysAgo: 5, volunteers: 45, smsUsed: 120, president: 'Ece Kılıç', team: [] },
  { slug: 'demo-karadeniz-egitim', name: 'Karadeniz Eğitim Derneği', type: 'Dernek', city: 'Trabzon', plan: 'Başlangıç', status: SubscriptionStatus.ACTIVE,
    endsInDays: 11, startedDaysAgo: 354, volunteers: 462, smsUsed: 4700, president: 'Hakan Yılmaz',
    team: [{ name: 'Gizem Demir', jobTitle: 'Eğitim Koordinatörü' }, { name: 'Yusuf Aslan', jobTitle: 'Gönüllü Sorumlusu' }, { name: 'Emre Kaya', jobTitle: 'Gönüllü Koordinatörü' }, ...levelTeam(['Burak Şahin', 'Merve Koç', 'Ahmet Kurt'], 'Karadeniz', 'Trabzon')] },
  { slug: 'demo-gundogan-kadin', name: 'Gündoğan Kadın Kooperatifi', type: 'Kooperatif', city: 'Diyarbakır', plan: 'Profesyonel', status: SubscriptionStatus.ACTIVE,
    endsInDays: 300, startedDaysAgo: 65, volunteers: 210, smsUsed: 2300, president: 'Fatma Doğan',
    team: [{ name: 'Nur Kaya', jobTitle: 'Proje Sorumlusu' }] },
  { slug: 'demo-cukurova-afet', name: 'Çukurova Afet Gönüllüleri', type: 'Dernek', city: 'Adana', plan: 'Profesyonel', status: SubscriptionStatus.ACTIVE,
    endsInDays: 95, startedDaysAgo: 270, volunteers: 80, smsUsed: 900, suspended: true, president: 'Serkan Koç',
    team: [{ name: 'Büşra Şahin', jobTitle: 'Afet Koordinatörü' }] },
  { slug: 'demo-patili-dostlar', name: 'Patili Dostlar Derneği', type: 'Dernek', city: 'Bursa', plan: 'Başlangıç', status: SubscriptionStatus.TRIAL,
    endsInDays: 3, startedDaysAgo: 11, volunteers: 18, smsUsed: 0, president: 'Merve Öztürk', team: [] },
  { slug: 'demo-toros-genclik', name: 'Toros Gençlik Vakfı', type: 'Vakıf', city: 'Mersin', plan: 'Tam Yönetim Paketi', status: SubscriptionStatus.ACTIVE,
    endsInDays: 150, startedDaysAgo: 215, volunteers: 410, smsUsed: 15800, president: 'Emre Yıldız',
    team: [{ name: 'Esra Aydın', jobTitle: 'Genel Sekreter' }, { name: 'Burak Çelik', jobTitle: 'Gençlik Programları' }, { name: 'Ayşe Kurt', jobTitle: 'Gönüllü', role: Role.VOLUNTEER }, { name: 'Selin Arslan', jobTitle: 'Gönüllü Koordinatörü' }, ...levelTeam(['Mustafa Doğan', 'Derya Kaya', 'Can Yılmaz'], 'Akdeniz', 'Mersin')] },
];

// [STK, konu, mesaj, durum, kaç gün önce, yanıtlar]
const tickets: [string, string, string, SupportTicketStatus, number, [string, string][]][] = [
  ['demo-ege-doga', 'Paket değişikliği talebi: Profesyonel', 'Deneme süremiz bitmeden Profesyonel pakete geçmek istiyoruz. Fatura bilgilerimizi nereye iletelim?', SupportTicketStatus.OPEN, 1, []],
  ['demo-karadeniz-egitim', 'Gönüllü limitine yaklaştık', 'Başlangıç paketinde 500 gönüllü sınırına yaklaştık. Limit dolunca yeni kayıtlar ne olacak?', SupportTicketStatus.OPEN, 2, []],
  ['demo-patili-dostlar', 'Excel ile toplu gönüllü aktarımı', 'Eski tablomuzdaki gönüllüleri sisteme aktarmak istiyoruz. Hazır bir şablon var mı?', SupportTicketStatus.OPEN, 0, []],
  ['demo-anadolu-gida', 'Abonelik yenileme ve fatura', 'Aboneliğimiz önümüzdeki ay bitiyor. Yenileme faturasının vakıf adına kesilmesini rica ederiz.', SupportTicketStatus.OPEN, 3, []],
  ['demo-mavi-umut', 'SMS gönderici başlığı onayı', 'SMS’lerde "MAVIUMUT" başlığını kullanmak istiyoruz. Onay süreci nasıl işliyor?', SupportTicketStatus.ANSWERED, 6,
    [[SUPPORT_TEAM, 'Merhaba, başlık başvurusu için dernek tüzüğünüz ve imza sirküleriniz gerekiyor. Belgeleri bu talebe yanıt olarak iletebilirsiniz; onay genelde 3 iş günü sürüyor.']]],
  ['demo-toros-genclik', 'Etkinlik raporunu PDF alma', 'Etkinlik katılım raporunu PDF olarak indirebiliyor muyuz?', SupportTicketStatus.ANSWERED, 9,
    [[SUPPORT_TEAM, 'Evet. Etkinlik detay sayfasında sağ üstteki "Rapor" düğmesinden PDF veya Excel olarak indirebilirsiniz.'], ['Emre Yıldız', 'Teşekkürler, buldum.']]],
  ['demo-gundogan-kadin', 'Yeni kullanıcı ekleyemiyoruz', 'Panelde yeni kullanıcı eklerken "e-posta zaten kayıtlı" hatası alıyoruz.', SupportTicketStatus.ANSWERED, 4,
    [[SUPPORT_TEAM, 'Bu e-posta kurumunuzda pasif bir kullanıcıya ait. Kullanıcılar sayfasından pasif kullanıcıyı yeniden etkinleştirebilirsiniz.']]],
  ['demo-cukurova-afet', 'Hesabımız neden askıda?', 'Panele giriş yapamıyoruz, hesabımızın askıya alındığı yazıyor.', SupportTicketStatus.ANSWERED, 2,
    [[SUPPORT_TEAM, 'Ödeme bilgilerinizdeki eksiklik nedeniyle hesabınız geçici olarak askıya alındı. Ödeme tamamlandığında hemen açılacaktır.']]],
  ['demo-mavi-umut', 'Harita görünümünde il dağılımı', 'Gönüllü haritasında ilçe bazında da görünüm mümkün mü?', SupportTicketStatus.CLOSED, 24,
    [[SUPPORT_TEAM, 'Şu an il bazında gösteriliyor; ilçe görünümü yol haritamızda. Talebinizi ürün ekibine ilettik.'], ['Selin Aydın', 'Anlaşıldı, teşekkürler.']]],
  ['demo-anadolu-gida', 'İki aşamalı doğrulama', 'Tüm yöneticiler için iki aşamalı doğrulamayı zorunlu yapabilir miyiz?', SupportTicketStatus.CLOSED, 40,
    [[SUPPORT_TEAM, 'Her kullanıcı Güvenlik sayfasından kendi hesabı için açabiliyor. Kurum çapında zorunlu tutma seçeneği yakında eklenecek.']]],
  ['demo-toros-genclik', 'Form bağlantısı paylaşımı', 'Başvuru formunu sosyal medyada paylaşmak için kısa bağlantı alabilir miyiz?', SupportTicketStatus.CLOSED, 18,
    [[SUPPORT_TEAM, 'Form oluşturucuda "Paylaş" düğmesi size kısa bağlantı ve QR kod verir.']]],
];

const interests = ['Eğitim', 'Çevre', 'Afet', 'Hayvan hakları', 'Sağlık', 'Gıda yardımı', 'Gençlik', 'Kültür ve sanat'];
const pastEventNames = ['Mahalle Temizlik Günü', 'Kitap Bağış Kampanyası', 'Gönüllü Tanışma Buluşması', 'İlk Yardım Eğitimi', 'Fidan Dikim Etkinliği', 'Yardım Kolisi Hazırlama'];
const upcomingEventNames = ['Yılbaşı Dayanışma Pazarı', 'Kış Giysisi Toplama', 'Gönüllü Oryantasyon Günü'];

// STK paneli (destek modunda görünen) için etkinlik, başvuru, gönüllü profili ve bildirim örnekleri.
async function addOrganizationActivity(organizationId: string, managerId: string, city: string, index: number) {
  const volunteers = await prisma.volunteer.findMany({ where: { organizationId }, select: { id: true, name: true, city: true }, orderBy: { id: 'asc' } });
  await prisma.volunteerProfile.createMany({
    data: volunteers.map(volunteer => ({
      volunteerId: volunteer.id, volunteerCode: `#D${String(volunteer.id).padStart(6, '0')}`,
      phone: `05${String(500000000 + volunteer.id).padStart(9, '0')}`, email: `gonullu.${volunteer.id}@demo.gonullu360.local`,
      address: `${volunteer.city} Merkez`, department: pick(['Saha', 'Eğitim', 'İletişim', 'Lojistik']),
      coverLetter: 'Topluma fayda sağlayan çalışmalarda yer almak istiyorum.',
    })),
    skipDuplicates: true,
  });
  await prisma.volunteerInterest.createMany({
    data: volunteers.flatMap(volunteer => [pick(interests), pick(interests)].map(interest => ({ volunteerId: volunteer.id, interest }))),
    skipDuplicates: true,
  });

  const group = await prisma.eventGroup.create({ data: { organizationId, name: 'Genel', color: '#0f9f8a', memberCount: volunteers.length } });
  const events = [
    ...pastEventNames.slice(0, 4 + (index % 3)).map((name, n) => ({ name, daysAgo: 20 + n * 35, status: n === 2 && index % 2 ? 'CANCELLED' : 'COMPLETED' })),
    ...upcomingEventNames.slice(0, 2 + (index % 2)).map((name, n) => ({ name, daysAgo: -(6 + n * 12), status: 'SCHEDULED' })),
  ];
  for (const [n, item] of events.entries()) {
    const startsAt = daysFromNow(-item.daysAgo);
    startsAt.setHours(10 + (n % 4), 0, 0, 0);
    const capacity = 20 + Math.floor(random() * 60);
    const event = await prisma.event.create({
      data: {
        organizationId, createdById: managerId, name: item.name, slug: `${item.name.toLocaleLowerCase('tr-TR').replace(/[^a-z0-9]+/g, '-')}-${n}`,
        date: startsAt, startsAt, endsAt: new Date(startsAt.getTime() + 3 * 60 * 60 * 1000), time: `${String(startsAt.getHours()).padStart(2, '0')}:00`,
        address: `${city} Merkez`, capacity, target: capacity, status: item.status as 'COMPLETED' | 'CANCELLED' | 'SCHEDULED',
        completed: item.status === 'COMPLETED', description: `${item.name} için gönüllülerimizi bekliyoruz.`,
        groups: { create: { groupId: group.id } },
      },
    });
    if (item.status !== 'CANCELLED' && volunteers.length) {
      const count = Math.min(volunteers.length, Math.floor(capacity * (0.5 + random() * 0.5)));
      const start = Math.floor(random() * Math.max(1, volunteers.length - count));
      await prisma.eventParticipant.createMany({
        data: volunteers.slice(start, start + count).map(volunteer => ({ volunteerId: volunteer.id, eventId: event.id })),
        skipDuplicates: true,
      });
    }
  }

  await prisma.application.createMany({
    data: Array.from({ length: 4 + (index % 4) * 2 }, (_, n) => {
      const gender = random() < 0.5 ? 'Kadın' : 'Erkek';
      return {
        organizationId, name: `${pick(gender === 'Erkek' ? maleNames : femaleNames)} ${pick(surnames)}`, city, gender,
        age: 18 + Math.floor(random() * 25), education: pick(educationLevels), status: n % 4 === 3 ? 'Reddedildi' : 'İşlem Bekliyor',
        phone: `05${String(600000000 + index * 100 + n).padStart(9, '0')}`, email: `basvuru.${index}.${n}@demo.gonullu360.local`, address: `${city} Merkez`,
        interests: JSON.stringify([pick(interests), pick(interests)]), coverLetter: 'Gönüllü olarak derneğinize katkı sağlamak istiyorum.',
        createdAt: daysFromNow(-Math.floor(random() * 25)),
      };
    }),
  });

  await prisma.notification.createMany({
    data: ['Yeni gönüllü başvurusu alındı.', 'Etkinlik katılım oranı güncellendi.', 'Gönüllü profili güncellendi.', 'Etkinlik tamamlandı.'].map((message, n) => ({
      organizationId, userId: managerId, message, read: n > 1, createdAt: daysFromNow(-n - random()),
    })),
  });
}

async function removeDemo() {
  const orgs = await prisma.organization.findMany({ where: { slug: { startsWith: 'demo-' } }, select: { id: true } });
  const ids = orgs.map(org => org.id);
  if (!ids.length) { console.log('Silinecek demo verisi yok.'); return; }
  await prisma.$transaction([
    prisma.notification.deleteMany({ where: { organizationId: { in: ids } } }),
    prisma.application.deleteMany({ where: { organizationId: { in: ids } } }),
    prisma.event.deleteMany({ where: { organizationId: { in: ids } } }),
    prisma.eventGroup.deleteMany({ where: { organizationId: { in: ids } } }),
    prisma.supportTicket.deleteMany({ where: { organizationId: { in: ids } } }),
    prisma.supportSession.deleteMany({ where: { organizationId: { in: ids } } }),
    prisma.invoice.deleteMany({ where: { organizationId: { in: ids } } }),
    prisma.organizationSubscription.deleteMany({ where: { organizationId: { in: ids } } }),
    prisma.sentMessage.deleteMany({ where: { organizationId: { in: ids } } }),
    prisma.volunteer.deleteMany({ where: { organizationId: { in: ids } } }),
    prisma.refreshSession.deleteMany({ where: { user: { organizationId: { in: ids } } } }),
    prisma.auditLog.deleteMany({ where: { organizationId: { in: ids } } }),
    prisma.user.deleteMany({ where: { organizationId: { in: ids } } }),
    prisma.organization.deleteMany({ where: { id: { in: ids } } }),
  ]);
  console.log(`${ids.length} demo STK ve bağlı verileri silindi.`);
}

const memberEmail = (name: string, slug: string) => `${name.toLocaleLowerCase('tr-TR').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's').replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ç/g, 'c').replace(/\s+/g, '.')}@${slug.replace('demo-', '')}.org.tr`;

async function addMissingTeam() {
  const password = await hashPassword(`${randomBytes(18).toString('base64url')}Aa1!`);
  for (const org of organizations) {
    const record = await prisma.organization.findUnique({ where: { slug: org.slug }, select: { id: true } });
    if (!record) continue;
    const result = await prisma.user.createMany({
      skipDuplicates: true,
      data: org.team.map(member => ({ organizationId: record.id, name: member.name, email: memberEmail(member.name, org.slug), jobTitle: member.jobTitle, role: member.role ?? Role.ADMIN, isActive: !member.inactive, password })),
    });
    if (result.count) console.log(`${org.name}: ${result.count} kişi eklendi`);
  }
}

async function main() {
  if (config.appMode === 'production') throw new Error('Demo verisi canlı ortamda oluşturulamaz.');
  if (process.argv.includes('--sil')) return removeDemo();

  if (process.argv.includes('--ekip')) return addMissingTeam();

  if (await prisma.organization.count({ where: { slug: { startsWith: 'demo-' } } })) {
    console.log('Demo verisi zaten var. Yeniden oluşturmak için önce --sil ile silin.');
    return;
  }
  const plans = Object.fromEntries((await prisma.plan.findMany()).map(plan => [plan.name, plan]));
  if (!plans['Başlangıç']) throw new Error('Önce seedPlatform çalıştırılmalı (paketler bulunamadı).');
  const superAdmin = await prisma.user.findFirst({ where: { isSuperAdmin: true } });

  // Demo kullanıcıları giriş yapmayacağı için herkese aynı, kimsenin bilmediği rastgele parola verilir.
  const password = await hashPassword(`${randomBytes(18).toString('base64url')}Aa1!`);
  const year = new Date().getFullYear();
  let invoiceNo = 1;
  const created: Record<string, { id: string; users: { id: string; name: string }[] }> = {};

  for (const org of organizations) {
    const plan = plans[org.plan];
    const startsAt = daysFromNow(-org.startedDaysAgo);
    const record = await prisma.organization.create({
      data: {
        name: org.name, slug: org.slug, type: org.type, city: org.city, isActive: !org.suspended,
        contactEmail: `iletisim@${org.slug.replace('demo-', '')}.org.tr`, createdAt: startsAt,
        subscription: { create: { planId: plan.id, status: org.status, startsAt, endsAt: daysFromNow(org.endsInDays), price: org.status === SubscriptionStatus.TRIAL ? 0 : plan.price, period: plan.period } },
      },
    });

    const members = [{ name: org.president, jobTitle: 'Genel Başkan', role: Role.ADMIN, inactive: false }, ...org.team.map(member => ({ role: Role.ADMIN, inactive: false, ...member }))];
    const users: { id: string; name: string }[] = [];
    for (const [index, member] of members.entries()) {
      users.push(await prisma.user.create({
        data: {
          organizationId: record.id, name: member.name, email: memberEmail(member.name, org.slug), password, role: member.role,
          jobTitle: member.jobTitle, isActive: !member.inactive, createdAt: new Date(startsAt.getTime() + index * 3 * DAY),
          lastLoginAt: member.inactive ? null : daysFromNow(-Math.floor(random() * 20)),
        },
        select: { id: true, name: true },
      }));
    }
    created[org.slug] = { id: record.id, users };

    await prisma.volunteer.createMany({
      data: Array.from({ length: org.volunteers }, () => {
        const gender = random() < 0.55 ? 'Kadın' : 'Erkek';
        return {
          organizationId: record.id, name: `${pick(gender === 'Erkek' ? maleNames : femaleNames)} ${pick(surnames)}`,
          city: random() < 0.7 ? org.city : pick(['İstanbul', 'Ankara', 'İzmir', 'Bursa', 'Antalya', 'Konya']),
          gender, age: 18 + Math.floor(random() * 45), education: pick(educationLevels), active: random() > 0.12,
          createdAt: new Date(startsAt.getTime() + random() * (Date.now() - startsAt.getTime())),
        };
      }),
    });

    // SMS kullanımı (Abonelik ve ödeme panelindeki SMS çubuğu için), bu yılın içinde 1–3 gönderim.
    if (org.smsUsed) {
      const parts = org.smsUsed > 5000 ? 3 : 1;
      await prisma.sentMessage.createMany({
        data: Array.from({ length: parts }, (_, index) => ({
          organizationId: record.id, createdById: users[0].id, channel: 'SMS', recipientType: 'ALL', recipientLabel: 'Tüm gönüllüler',
          recipientCount: org.volunteers, message: ['Etkinlik hatırlatması', 'Bağış kampanyası duyurusu', 'Genel kurul daveti'][index],
          smsCount: Math.round(org.smsUsed / parts), status: 'SENT', sentAt: new Date(year, index * 3 + 1, 12), createdAt: new Date(year, index * 3 + 1, 12),
          deliveredCount: org.volunteers,
        })),
      });
    }

    // Faturalar: deneme sürecindekiler hariç, abonelik başlangıcında ve (varsa) bir önceki yıl.
    if (org.status === SubscriptionStatus.ACTIVE) {
      const invoices = [{ issuedAt: startsAt, amount: plan.price }];
      if (org.startedDaysAgo > 300) invoices.push({ issuedAt: new Date(startsAt.getTime() - 365 * DAY), amount: Math.round(plan.price * 0.9) });
      for (const invoice of invoices) {
        await prisma.invoice.create({
          data: { organizationId: record.id, number: `G360-${invoice.issuedAt.getFullYear()}-D${String(invoiceNo++).padStart(4, '0')}`, issuedAt: invoice.issuedAt, amount: invoice.amount, status: 'Ödendi' },
        });
      }
    }
    await addOrganizationActivity(record.id, users[0].id, org.city, organizations.indexOf(org));
    console.log(`${org.name}: ${users.length} kullanıcı, ${org.volunteers} gönüllü, etkinlik ve başvurular`);
  }

  for (const [slug, subject, body, status, daysAgo, replies] of tickets) {
    const org = created[slug];
    const createdAt = daysFromNow(-daysAgo - 0.2);
    await prisma.supportTicket.create({
      data: {
        organizationId: org.id, createdById: org.users[0].id, subject, body, status, createdAt, updatedAt: createdAt,
        replies: { create: replies.map(([authorName, text], index) => ({
          authorName, body: text, createdAt: new Date(createdAt.getTime() + (index + 1) * 0.15 * DAY),
          authorId: authorName === SUPPORT_TEAM ? superAdmin?.id : org.users.find(user => user.name === authorName)?.id,
        })) },
      },
    });
  }
  console.log(`${tickets.length} destek talebi eklendi.`);

  // Geçmiş destek modu oturumları (kayıt örneği).
  if (superAdmin) {
    for (const [slug, daysAgo, minutes] of [['demo-mavi-umut', 6, 25], ['demo-gundogan-kadin', 4, 12], ['demo-toros-genclik', 1, 40]] as const) {
      const startedAt = daysFromNow(-daysAgo);
      await prisma.supportSession.create({
        data: { userId: superAdmin.id, organizationId: created[slug].id, ipAddress: '127.0.0.1', userAgent: 'Demo verisi', startedAt,
          expiresAt: new Date(startedAt.getTime() + 4 * 60 * 60 * 1000), endedAt: new Date(startedAt.getTime() + minutes * 60 * 1000) },
      });
    }
    console.log('3 geçmiş destek oturumu eklendi.');
  }
  console.log('Demo verisi hazır.');
}

main()
  .catch(error => { console.error(error); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
