import { Role } from '@prisma/client';

// STK içindeki seviyeler. Projede ayrı bir seviye alanı yoktur; seviye kişinin unvanından çıkarılır.
// Yalnızca listeleme içindir, yetki vermez: yetki users.role alanındadır.
export const ACCOUNT_LEVELS = [
  { key: 'president', label: 'Genel Başkan' },
  { key: 'coordinator', label: 'Gönüllü Koordinatörü' },
  { key: 'regional', label: 'Bölge Başkanı' },
  { key: 'provincial', label: 'İl Başkanı' },
  { key: 'officer', label: 'İl Gönüllü Sorumlusu' },
  { key: 'other', label: 'Diğer yöneticiler' },
  { key: 'volunteer', label: 'Gönüllüler (normal kullanıcı)' },
] as const;
export type AccountLevel = typeof ACCOUNT_LEVELS[number]['key'];

// Destek modunda hesabına girilebilen seviyeler. Diğerleri listede görünür ama henüz açılmaz;
// rollerin yetkileri sisteme bağlandığında ilgili seviyeyi buraya eklemek yeterlidir.
export const ENTERABLE_LEVELS: AccountLevel[] = ['president'];

export function accountLevel(role: Role, jobTitle?: string | null): AccountLevel {
  if (role === Role.VOLUNTEER) return 'volunteer';
  const title = (jobTitle || '').trim().toLocaleLowerCase('tr-TR').replace(/\s+/g, ' ');
  if (/yardımcı/.test(title)) return 'other';
  if (/(^| )bölge (başkan|sorumlu|temsilci)/.test(title)) return 'regional';
  if (/(^| )il (başkan|temsilci)/.test(title)) return 'provincial';
  if (/(^| )(il )?gönüllü sorumlu/.test(title) || /(^| )il sorumlu/.test(title)) return 'officer';
  if (/gönüllü koordinat/.test(title)) return 'coordinator';
  if (/^başkan$/.test(title) || /(genel|dernek|vakıf|kooperatif|yönetim kurulu) başkan/.test(title)) return 'president';
  return 'other';
}
