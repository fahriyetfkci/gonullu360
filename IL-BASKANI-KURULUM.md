# İl Başkanı paneli

Ekip uygulamasının mevcut giriş sayfasında oturum açılır. `PROVINCIAL` rolü ve atanmış bir `province` değeri olan hesap, İl Başkanı dashboard’una yönlenir. Yönetici ve gönüllü rolleri mevcut giriş kurallarını kullanır.

```sh
npm ci
npx prisma migrate deploy
npm run db:generate
npm run dev
```

Frontend kurulumu ve API adresi için [proje kurulumuna](README.md) bakın. Yerel demoda `APP_MODE=demo` ve güçlü bir `PROVINCIAL_DEMO_PASSWORD` belirleyip `npm run seed:provincial-demo` çalıştırın. Mevcut giriş ekranında `il-baskani@example.test` adresini ve belirlediğiniz parolayı kullanın.

Yeni migration mevcut tablolara il, profil ve katılım alanları ekler. Var olan gönüllü kodları, eğitim kayıtları, ilgi alanları, yönetici notları ve etkinlik giderleri aynı tablolardan okunur. Panel yeni notları ayrıca saklar. İl atamasının kesin olması için eski etkinliklere il tahmini uygulanmaz. Ekip yöneticisi etkinliğe il atadığında etkinlik ilgili İl Başkanı’nın kapsamına girer.

Dashboard, Gönüllü Ara ve Gönüllü Detayı, Raporlar ve Güvenlik ve Yedekleme ekranları bu çalışmanın kapsamıdır. Diğer il başkanı menü bağlantıları ilgili ortak modülün il bazlı uyarlaması hazır olduğunda kullanılabilir.
