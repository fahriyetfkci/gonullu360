import { SubscriptionStatus } from '@prisma/client';
import { config } from '../config';
import { hashPassword, isStrongPassword } from '../security/password';
import prisma from './prisma';

// Süper admin paneli için başlangıç verisi.
// Kullanım:
//   npx ts-node src/db/seedPlatform.ts                      -> paketleri oluşturur, aboneliği olmayan STK'lara paket atar
//   npx ts-node src/db/seedPlatform.ts ornek@eposta.com     -> ayrıca bu e-postalı yöneticiyi platform yöneticisi yapar
// .env içinde SUPER_ADMIN_EMAIL ve SUPER_ADMIN_PASSWORD varsa, STK başkanından ayrı bir süper admin hesabı açılır.
// Tekrar çalıştırmak güvenlidir: var olan paket, abonelik ve hesap parolaları değiştirilmez.

const DAY = 24 * 60 * 60 * 1000;

const defaultPlans = [
  { name: 'Başlangıç', price: 750, period: 'Yıllık', volunteerLimit: 500, userLimit: 5, smsQuota: 5000, sortOrder: 1,
    features: ['500 gönüllüye kadar', '5 panel kullanıcısı', 'Etkinlik ve form yönetimi', 'Yıllık 5.000 SMS'] },
  { name: 'Profesyonel', price: 1250, period: 'Yıllık', volunteerLimit: 5000, userLimit: 25, smsQuota: 25000, sortOrder: 2,
    features: ['5.000 gönüllüye kadar', '25 panel kullanıcısı', 'Bölge ve il yapısı', 'Gelişmiş raporlar', 'Yıllık 25.000 SMS'] },
  { name: 'Tam Yönetim Paketi', price: 2000, period: 'Yıllık', volunteerLimit: 0, userLimit: 0, smsQuota: 100000, sortOrder: 3,
    features: ['Sınırsız gönüllü', 'Sınırsız kullanıcı', 'Öncelikli destek', 'API erişimi', 'Yıllık 100.000 SMS'] },
];

// Giriş ekranı tek bir kurum kodu kullandığı için hesap Gönüllü 360 kurumuna bağlanır.
async function ensureSuperAdmin() {
  const email = (process.env.SUPER_ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.SUPER_ADMIN_PASSWORD || '';
  if (!email || !password) return;
  if (await prisma.user.findFirst({ where: { email } })) {
    console.log(`${email} hesabı zaten var, değiştirilmedi.`);
    return;
  }
  if (!isStrongPassword(password)) throw new Error('SUPER_ADMIN_PASSWORD en az 10 karakter olmalı; büyük harf, küçük harf, rakam ve özel karakter içermeli.');
  const organization = await prisma.organization.findUnique({ where: { slug: 'gonullu360' } });
  if (!organization) throw new Error('Önce seed çalıştırılmalı (kurum bulunamadı).');
  await prisma.user.create({
    data: { organizationId: organization.id, name: 'Süper Admin', email, password: await hashPassword(password), role: 'ADMIN', isSuperAdmin: true },
  });
  console.log(`${email} süper admin hesabı açıldı.`);
}

async function main() {
  for (const plan of defaultPlans) {
    await prisma.plan.upsert({ where: { name: plan.name }, create: plan, update: {} });
  }
  const plans = await prisma.plan.findMany({ orderBy: { sortOrder: 'asc' } });
  console.log(`Paketler hazır: ${plans.map(plan => plan.name).join(', ')}`);

  const withoutSubscription = await prisma.organization.findMany({ where: { subscription: null }, orderBy: { createdAt: 'asc' } });
  for (const [index, org] of withoutSubscription.entries()) {
    const plan = plans[index % plans.length];
    const startsAt = new Date();
    await prisma.organizationSubscription.create({
      data: { organizationId: org.id, planId: plan.id, status: SubscriptionStatus.ACTIVE, startsAt, endsAt: new Date(startsAt.getTime() + 365 * DAY), price: plan.price, period: plan.period },
    });
    console.log(`${org.name} -> ${plan.name}`);
  }

  await ensureSuperAdmin();

  const email = (process.argv[2] || '').trim().toLowerCase();
  if (email) {
    const result = await prisma.user.updateMany({ where: { email, role: 'ADMIN' }, data: { isSuperAdmin: true } });
    console.log(result.count ? `${email} artık platform yöneticisi.` : `${email} adresli bir yönetici bulunamadı.`);
  }

  // Örnek destek talepleri yalnızca demo modunda ve hiç talep yokken eklenir.
  if (config.appMode !== 'production' && await prisma.supportTicket.count() === 0) {
    const org = await prisma.organization.findFirst({ include: { users: { where: { role: 'ADMIN' }, take: 1 } } });
    if (org) {
      await prisma.supportTicket.createMany({ data: [
        { organizationId: org.id, createdById: org.users[0]?.id, subject: 'SMS başlığı onayı', body: 'SMS gönderici başlığımızın onay sürecini nasıl başlatabiliriz?' },
        { organizationId: org.id, createdById: org.users[0]?.id, subject: 'Toplu gönüllü aktarımı', body: 'Eski sistemimizdeki 2.000 kaydı Excel ile aktarmak istiyoruz, sütun şablonu var mı?' },
      ] });
      console.log('Örnek destek talepleri eklendi.');
    }
  }
}

main()
  .catch(error => { console.error(error); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
