const { test, expect } = require('@playwright/test');
const { randomUUID } = require('node:crypto');
const path = require('node:path');
require('../../backend/node_modules/dotenv').config({ path: path.resolve(__dirname, '../../backend/.env') });
const { PrismaClient } = require('../../backend/node_modules/@prisma/client');
const argon2 = require('../../backend/node_modules/argon2');
const prisma = new PrismaClient();
const password = `Browser!${randomUUID()}`;
let organization;

test.beforeAll(async () => {
  organization = await prisma.organization.create({ data: { name: 'Tarayıcı testi', slug: process.env.E2E_ORGANIZATION_SLUG } });
  await prisma.user.create({ data: { orgId: organization.id, email: 'browser@example.com', name: 'Test Yönetici', role: 'ADMIN', isVerified: true, passwordHash: await argon2.hash(password) } });
  await prisma.user.create({ data: { orgId: organization.id, email: 'coordinator@example.com', name: 'Test Koordinatör', role: 'COORDINATOR', isVerified: true, passwordHash: await argon2.hash(password) } });
  await prisma.eventGroup.create({ data: { orgId: organization.id, name: 'Genel', color: '#665cf6' } });
});
test.afterAll(async () => {
  if (organization) {
    await prisma.notification.deleteMany({ where: { organizationId: organization.id } });
    await prisma.application.deleteMany({ where: { organizationId: organization.id } });
    await prisma.volunteer.deleteMany({ where: { organizationId: organization.id } });
    await prisma.organization.delete({ where: { id: organization.id } });
  }
  await prisma.$disconnect();
});

test('yönetici gerçek arayüzden başvuru, form ve etkinlik oluşturur', async ({ page, context }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.getByLabel('E-posta adresi').fill('browser@example.com');
  await page.getByLabel('Şifre', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Giriş Yap', exact: true }).click();
  await expect(page.getByRole('button', { name: /Veri Girişi/ })).toBeVisible();
  await page.getByRole('button', { name: /Veri Girişi/ }).click();
  await page.getByLabel('Ad Soyad').fill('Tarayıcı Gönüllüsü');
  await page.getByLabel('Şehir').fill('İstanbul');
  await page.getByRole('radio', { name: 'Kadın' }).check();
  await page.getByLabel('Yaş', { exact: true }).fill('24');
  await page.getByLabel('Eğitim Düzeyi').selectOption('Üniversite');
  await page.getByRole('button', { name: 'Başvuruyu Kaydet' }).click();
  await expect(page.getByRole('heading', { name: 'Başvuru Detayı' })).toBeVisible();
  await page.getByRole('button', { name: 'Kabul Et', exact: true }).click();
  await expect(page).toHaveURL(/#profile\/\d+$/);
  await expect(page.getByRole('heading', { name: 'Tarayıcı Gönüllüsü' })).toBeVisible();
  const volunteerId = Number(page.url().split('/').at(-1));
  await page.getByRole('button', { name: 'Düzenle', exact: true }).click();
  await page.getByPlaceholder('Yönetici notunu yazın...').fill('Tarayıcıdan kaydedilen not');
  await page.getByRole('button', { name: 'Kaydet', exact: true }).click();
  await page.reload();
  await expect(page.getByText('Tarayıcıdan kaydedilen not', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /Form Yönetimi/ }).click();
  await page.getByRole('button', { name: /^Boş form/ }).click();
  await page.getByLabel('Form adı', { exact: true }).fill('Tarayıcı Katılım Formu');
  await page.getByRole('button', { name: 'Ad Soyad', exact: true }).click();
  await page.getByRole('button', { name: 'Açık Uçlu Soru', exact: true }).click();
  await expect(page.getByLabel('Soru', { exact: true })).toBeFocused();
  await page.getByRole('button', { name: 'Soruyu sil' }).click();
  await page.getByRole('button', { name: 'Geri al' }).click();
  await page.getByRole('button', { name: 'Açık Uçlu Soru sorusunu düzenle' }).click();
  await page.getByLabel('Soru', { exact: true }).fill('');
  await page.getByLabel('Soru', { exact: true }).fill('Notunuz');
  await page.getByRole('button', { name: 'Yukarı taşı' }).click();
  await expect(page.getByText('Kaydedildi', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: /sorusunu düzenle$/ }).first()).toHaveAccessibleName('Notunuz sorusunu düzenle');
  await page.getByRole('button', { name: 'Yayınla', exact: true }).click();
  await expect(page.getByText('Formunuz yayında')).toBeVisible();
  await page.getByRole('button', { name: 'Paylaşım ve cevaplar' }).click();
  const href = await page.getByRole('link', { name: 'Formu aç' }).getAttribute('href');
  const publicPage = await context.newPage();
  await publicPage.goto(`http://localhost:3000/${href}`);
  await publicPage.getByLabel('Ad Soyad', { exact: true }).fill('Form Katılımcısı');
  await publicPage.getByRole('button', { name: 'Formu Gönder' }).click();
  await expect(publicPage.getByRole('alert')).toContainText('Formunuz kaydedildi');
  await publicPage.close();
  const form = await prisma.form.findFirstOrThrow({ where: { orgId: organization.id } });
  expect(await prisma.formSubmission.count({ where: { formId: form.id } })).toBe(1);
  await page.getByRole('button', { name: /Etkinlik Yönetimi/ }).click();
  await page.getByRole('button', { name: 'Yeni etkinlik', exact: true }).click();
  await page.getByLabel('Etkinlik Adı *', { exact: true }).fill('Tarayıcı Etkinliği');
  await page.getByLabel('Etkinlik Adresi *').fill('İstanbul');
  await page.getByRole('button', { name: 'Kaydet', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('başarıyla kaydedildi');
  await page.getByLabel('Tarayıcı Etkinliği durumu').selectOption('COMPLETED');
  await page.getByRole('cell').getByRole('button', { name: 'Tarayıcı Etkinliği' }).click();
  await page.getByLabel('Eklenecek gönüllü').fill('Tarayıcı Gön');
  await page.getByRole('button', { name: /Tarayıcı Gönüllüsü.*Ekle/ }).click();
  await expect.poll(() => prisma.eventParticipant.count({ where: { volunteerId } })).toBe(1);
  await expect(page.getByRole('dialog').getByRole('link', { name: 'Tarayıcı Gönüllüsü' })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Tarayıcı Etkinliği durumu')).toHaveValue('COMPLETED');
  await page.screenshot({ path: 'test-results/integrated-events.png', fullPage: true });
  await page.getByRole('button', { name: /Form Yönetimi/ }).click();
  await page.getByRole('button', { name: 'Tarayıcı Katılım Formu formunu sil' }).click();
  await expect(page.getByRole('dialog')).toContainText('1 cevap');
  await page.getByRole('button', { name: 'Vazgeç' }).click();
  expect(await prisma.form.count({ where: { id: form.id } })).toBe(1);
  await page.getByRole('button', { name: 'Tarayıcı Katılım Formu formunu sil' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Formu sil', exact: true }).click();
  await expect(page.getByText('“Tarayıcı Katılım Formu” silindi.')).toBeVisible();
  expect(await prisma.form.count({ where: { id: form.id } })).toBe(0);
  await page.getByRole('button', { name: /Çıkış$/, exact: false }).click();
  await expect(page.getByRole('button', { name: 'Giriş Yap', exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('gönüllü koordinatörü menüdeki sayfaları açar; yükleme, gruplama ve başvuru onayı yapar', async ({ page }) => {
  test.setTimeout(90000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => { if (response.status() >= 400 && !response.url().endsWith('/auth/refresh')) errors.push(`${response.status()} ${response.url()}`); });
  page.on('dialog', dialog => dialog.accept());
  const cities = ['İstanbul', 'İstanbul', 'İstanbul', 'istanbul', 'Ankara', 'Ankara', 'İzmir', 'Trabzon', 'Van', 'Gaziantep'];
  const csv = ['Ad Soyad;İl;Cinsiyet;Yaş;Eğitim;Telefon;E-posta', ...cities.map((city, index) => `Gönüllü ${'ABCDEFGHIJ'[index]};${city};${index % 2 ? 'Erkek' : 'Kadın'};${18 + index * 3};${index % 3 ? 'Üniversite' : 'Lise'};05320000${100 + index};${index ? '' : 'gonullu-a@example.com'}`)].join('\n');
  for (const name of ['Aday Bir', 'Aday İki']) await prisma.application.create({ data: { organizationId: organization.id, name, city: 'Bursa', gender: 'Kadın', age: 22 } });
  await prisma.event.create({ data: { orgId: organization.id, name: 'Yaklaşan Buluşma', slug: 'yaklasan-bulusma', type: 'ONLINE', startsAt: new Date(Date.now() + 86400000), endsAt: new Date(Date.now() + 90000000) } });

  await page.goto('/');
  await page.getByLabel('E-posta adresi').fill('coordinator@example.com');
  await page.getByLabel('Şifre', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Giriş Yap', exact: true }).click();
  const menu = page.getByRole('navigation');
  const open = label => menu.getByRole('button', { name: new RegExp(`${label}$`) }).click();
  await expect(page.getByRole('heading', { name: 'Bekleyen İşler' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Yaklaşan Buluşma/ })).toBeVisible();

  await open('Veri Girişi');
  await page.getByRole('button', { name: 'Toplu yükleme' }).click();
  await page.getByLabel('CSV dosyası').setInputFiles({ name: 'liste.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await page.getByRole('button', { name: 'Gönüllü olarak ekle' }).click();
  await expect(page.getByText('10 gönüllü eklendi')).toBeVisible();

  await open('Başvurular');
  await page.getByRole('button', { name: 'Aday Bir onayla' }).click();
  await expect(page.getByText('Aday Bir gönüllü listesine eklendi.')).toBeVisible();

  await open('Gönüllü Gruplama');
  await page.getByLabel('Gruba eklenecek gönüllü').fill('Aday Bir');
  await page.getByRole('button', { name: /Aday Bir.*Ekle/ }).click();
  await expect(page.getByRole('button', { name: 'Aday Bir gruptan çıkar' })).toBeVisible();

  await open('Bildirim ve İletişim');
  await page.getByRole('button', { name: 'Teşekkür', exact: true }).click();
  await expect(page.getByText('1 kişiye ulaşılacak')).toBeVisible();
  await page.getByRole('button', { name: 'Gönder', exact: true }).click();
  await expect(page.getByRole('cell', { name: 'Gönderildi', exact: true })).toBeVisible();

  for (const [label, heading] of [
    ['Anasayfa', 'Bekleyen İşler'], ['Raporlar', 'Raporlar'], ['Gönüllü Listesi', 'Gönüllü Listesi'], ['Gönüllü Ara', 'Gönüllü Ara'], ['Gönüllü Gruplama', 'Gönüllü Gruplama'], ['Gönüllü Haritası', 'Gönüllü Haritası'],
    ['Etkinlik Yönetimi', 'Kayıtlı Etkinlikler'], ['Başvurular', 'Başvurular'], ['Form Yönetimi', 'Form Oluştur'], ['Veri Girişi', 'Veri Girişi'], ['Bildirim ve İletişim', 'Bildirim ve İletişim'],
    ['Kullanıcılar ve Yetkiler', 'Kullanıcılar ve Yetkiler'], ['Güvenlik ve Yedekleme', 'Güvenlik ve Yedekleme'], ['Ayarlar', 'Genel Ayarlar'],
  ]) {
    await open(label);
    await expect(page.getByRole('heading', { name: heading, exact: true }).first()).toBeVisible();
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: `test-results/coordinator-${label.replace(/[^A-Za-z]/g, '')}.png`, fullPage: true });
  }
  await open('Kullanıcılar ve Yetkiler');
  await expect(page.getByText('coordinator@example.com')).toBeVisible();
  await expect(page.getByRole('combobox')).toHaveCount(0);
  await open('Güvenlik ve Yedekleme');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Gönüllüler kayıtlarını indir' }).click();
  expect((await download).suggestedFilename()).toMatch(/^gonulluler-.*\.csv$/);
  await page.getByRole('button', { name: 'Tüm cihazlardan çık' }).click();
  await expect(page.getByRole('button', { name: 'Giriş Yap', exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('telefonda menü açılır ve hiçbir sayfa yana taşmaz', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/');
  await page.getByLabel('E-posta adresi').fill('browser@example.com');
  await page.getByLabel('Şifre', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Giriş Yap', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Menüyü aç' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Veri Girişi', exact: true })).toBeHidden();
  for (const [name, heading] of [['Gönüllü Gruplama', 'Gönüllü Listesi'], ['Veri Girişi', 'Veri Girişi'], ['Etkinlik Yönetimi', 'Etkinlik Yönetimi'], ['Form Yönetimi', 'Form Oluştur'], ['Kullanıcılar ve Yetkiler', 'Kullanıcılar ve Yetkiler'], ['Ayarlar', 'Ayarlar']]) {
    await page.getByRole('button', { name: 'Menüyü aç' }).click();
    await page.getByRole('complementary', { name: 'Ana menü' }).getByRole('button', { name, exact: true }).click();
    await expect(page.getByRole('heading', { name: heading, exact: true }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Menüyü kapat' })).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), name).toBeLessThanOrEqual(0);
  }
});
