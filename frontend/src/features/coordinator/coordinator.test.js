import { toCsv, volunteersFromCsv } from './csv';
import { groupByProvince, groupByRegion } from './turkey';

test('CSV çıktısı formülleri etkisizleştirir ve ayraçları korur', () => {
  expect(toCsv([['=1+1', -5, 'a;b', 'x"y', null]])).toBe(`﻿'=1+1;-5;"a;b";"x""y";`);
});

test('CSV yükleme Türkçe başlıkları, tırnakları ve boş hücreleri okur', () => {
  expect(volunteersFromCsv('﻿Ad Soyad;İL;Cinsiyet;Yaş;E-posta\r\n"Ayşe; Yılmaz";İzmir;Kadın;24;\r\n\r\n')).toEqual([{ name: 'Ayşe; Yılmaz', city: 'İzmir', gender: 'Kadın', age: 24 }]);
  expect(volunteersFromCsv('isim,şehir,cinsiyet,yaş\nAli Can,Ankara,Erkek,30')).toHaveLength(1);
  expect(() => volunteersFromCsv('isim;yaş\nAli;20')).toThrow('Başlık');
});

test('şehir yazımları aynı ile birleşir, tanınmayanlar kaybolmaz', () => {
  const places = groupByProvince(['istanbul', 'Istanbul', 'İSTANBUL', 'Berlin'].map(city => ({ city, total: 1, active: 1, participations: 0 })));
  expect(places.map(place => [place.name, place.total])).toEqual([['İstanbul', 3], ['Berlin', 1]]);
  const regions = groupByRegion(places);
  expect(regions.find(region => region.name === 'Marmara').total).toBe(3);
  expect(regions.reduce((sum, region) => sum + region.total, 0)).toBe(4);
});

test('harita kısa il adlarını ortak il listesiyle eşler', () => {
  const places = groupByProvince(['Urfa', 'Şanlıurfa', 'Antep'].map(city => ({ city, total: 1, active: 1, participations: 0 })));
  expect(places.map(place => [place.name, place.total, place.region])).toEqual([['Şanlıurfa', 2, 'Güneydoğu Anadolu'], ['Gaziantep', 1, 'Güneydoğu Anadolu']]);
});
