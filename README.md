# Gönüllü 360

Gönüllü 360; PostgreSQL tabanlı bir backend ve Vite ile çalışan React frontend uygulamasından oluşur.

## Son güncelleme (5 Aralık 2026) — mutlaka okuyun

Revize listesindeki maddeler ve arayüz düzeltmeleri **`reyhan-backend`** dalına gönderildi.
Bu değişiklikler henüz **`main` dalına birleştirilmedi**. Görmek ve denemek için `reyhan-backend` dalına geçin.

**Projeyi ilk kez indiriyorsanız:**

```bash
git clone https://github.com/fahriyetfkci/gonullu360.git
cd gonullu360
git switch reyhan-backend
```

**Projeyi daha önce indirdiyseniz:**

```bash
git fetch origin
git switch reyhan-backend
git pull
```

### Veritabanını güncelleyin (zorunlu)

Bu güncellemeyle iki yeni veritabanı değişikliği (migration) geldi:

- `20261127160000_operations_workspace`: veri girişi, rapor görevleri, mesajlar ve etkinlik ekleri (fotoğraf, görevli, harcama, form) için tablolar
- `20261127170000_form_public_id`: formlar için herkese açık bağlantı kimliği

Kodu çektikten sonra proje kök klasöründe şu komutları çalıştırın:

```bash
npm install
npx prisma migrate deploy
npx prisma generate
```

Bu adım yapılmazsa backend açılsa bile Veri Girişi, Bildirim ve İletişim ve etkinlik ekleri gibi yeni ekranlar hata verir.
Backend çalışıyorsa kapatıp `npm run dev` ile yeniden başlatın. Frontend klasöründe de `npm install` çalıştırın.

### Bu güncellemede neler var?

- Menü başlıklar altında gruplandı (GENEL, GÖNÜLLÜLER, OPERASYON, İLETİŞİM, YÖNETİM)
- Gönüllü Listesi ve Gönüllü Haritası menüde ayrı sayfalar oldu; sayfanın üstündeki liste/harita geçiş sekmeleri kaldırıldı
- Bildirim ve İletişim sayfası (SMS / e-posta gönderimi ve gönderim geçmişi)
- Veri Girişi altında Veri Yükle ve Verileri Görüntüle; rapor görevleri ve onay akışı
- Gönüllü Gruplama'da Düzenle, Etkinlik Geçmişi ve Mesaj Gönder
- Etkinlik detayında Fotoğraflar, Görevliler, Harcamalar ve Formlar
- Form Analizi'nde üç kutucuktan açılan grafikli detaylar
- Anasayfa'ya Bekleyen İşler kartı, menüye Başvurular sayfası
- Başvurularda sunucu tarafında durum filtresi (`GET /api/applications?status=İşlem Bekliyor`)

Henüz yapılmayan: **Raporlar** sayfası (menüde görünür ama içeriği hazırlanmadı).

SMS göndermek için `.env` dosyasındaki `SMS_PROVIDER_URL`, `SMS_API_KEY` ve `SMS_SENDER` alanları doldurulmalıdır.
E-posta göndermek için de `SMTP_*` alanları doldurulmalıdır. Bu alanlar boş kalırsa gönderimler yalnızca kayıt altına alınır, kimseye iletilmez.

## Özellikler

- Gönüllü ve başvuru listeleme, filtreleme, sıralama ve sayfalama
- Türkiye haritası üzerinden il bazlı gönüllü ve eğitim verileri
- Etkinlik oluşturma, düzenleme, gruplama, filtreleme, arşivleme ve poster yönetimi
- Form oluşturma, önceki formları yönetme, yanıt ve dosya toplama, istatistiksel form analizi
- Profil, bildirim tercihleri ve kullanıcı yönetimi ekranları
- Excel şablonu indirme, dosya seçme ve istemci tarafında dosya doğrulama
- Demo verilerini taşımak için güvenli snapshot içe aktarma mekanizması

## Gereksinimler

- Node.js 20.19 veya üzeri ya da Node.js 22.12 veya üzeri
- npm
- PostgreSQL

Varsayılan geliştirme portları:

- Frontend: `http://localhost:3000`
- Backend API: `http://localhost:3001/api`
- PostgreSQL: `localhost:5432`

## 1. Projeyi indirme

```bash
git clone https://github.com/fahriyetfkci/gonullu360.git
cd gonullu360
git switch reyhan-backend
```

## 2. PostgreSQL veritabanını hazırlama

PostgreSQL üzerinde `gonullu360` isimli boş bir veritabanı oluşturun.

Örnek bağlantı biçimi:

```text
postgresql://postgres:PAROLANIZ@localhost:5432/gonullu360
```

Parolada `@`, `$`, `:` veya `/` gibi özel karakterler varsa URL kodlaması kullanılmalıdır. Örneğin `@` karakteri `%40`, `$` karakteri `%24` olarak yazılır.

## 3. Backend ayarları

Proje kökündeki `.env.example` dosyasını kopyalayıp `.env` adıyla kaydedin:

```powershell
Copy-Item .env.example .env
```

macOS/Linux:

```bash
cp .env.example .env
```

En azından aşağıdaki alanları gerçek değerlerle düzenleyin:

```dotenv
NODE_ENV=development
PORT=3001
DATABASE_URL=postgresql://postgres:PAROLANIZ@localhost:5432/gonullu360
JWT_SECRET=en-az-32-karakterlik-rastgele-bir-deger
COOKIE_SECRET=en-az-32-karakterlik-farkli-rastgele-bir-deger
CSRF_SECRET=en-az-32-karakterlik-baska-rastgele-bir-deger
APP_MODE=demo
SEED_USER_PASSWORD=guclu-bir-demo-parolasi
TEST_MANAGER_EMAIL=enes@gonullu360.com
TEST_MANAGER_PASSWORD=guclu-bir-demo-parolasi
EDUCATION_SYNC_ENABLED=true
EDUCATION_SYNC_INTERVAL_HOURS=336
```

Gerçek `.env` dosyasını GitHub'a göndermeyin.

`EDUCATION_SYNC_ENABLED=true` olduğunda MEB ve YÖK eğitim istatistikleri backend açıldıktan sonra ve ardından iki haftada bir otomatik kontrol edilir. `336` saat 14 günlük kontrol aralığı anlamına gelir. Senkronizasyon MEB'in resmî yayın listesindeki en yeni dönemi ve o yayına ait il bazlı Excel tablolarını otomatik keşfeder; YÖK'te aynı dönem hazır olduğunda 81 ilin verisi birlikte güncellenir. Böylece yeni öğretim yılı için dosya adresi veya dönem elle değiştirilmez. Haritadaki toplam öğrenci sayısı, aynı öğretim yılına ait MEB okul öncesi/ilkokul/ortaokul/lise öğrencileri ile YÖK birinci ve ikinci öğretim yükseköğretim öğrencilerinin toplamıdır. Şehirle güvenilir biçimde ilişkilendirilemeyen açık ve uzaktan öğretim kayıtları YÖK toplamına katılmaz. Kaynaklardan biri henüz yeni dönemi yayımlamadıysa veya geçici olarak erişilemiyorsa veritabanındaki son başarılı ortak dönem korunur. Harita yeni döneme geçtiğinde kullanıcıya ilgili dönem bildirimi aynı tarayıcıda yalnızca bir kez gösterilir.

## 4. Backend kurulumu

Proje kökünde:

```bash
npm install
npx prisma generate
npx prisma migrate deploy
npm run seed
npm run demo:import
npm run dev
```

`npx prisma migrate deploy`, mevcut veritabanına hesap ayarları, eğitim düzeyi ve
etkinlik yönetimi için gereken tüm yeni şema değişikliklerini sırasıyla uygular.
Yeni bir kurulumda migrasyon dosyalarını tek tek çalıştırmanız gerekmez.

`npm run seed` demo organizasyonunu ve giriş yapılacak yönetici hesabını oluşturur.
Ardından `npm run demo:import`, `prisma/demo-snapshot.json` içindeki mevcut demo
gönüllülerini, başvuruları, etkinlikleri, katılımcıları, bildirimleri ve 81 ilin
harita/eğitim verilerini yükler. Bu komut yalnızca demo/geliştirme ortamında
çalışır; production veritabanında çalıştırılamaz.

Başarılı olduğunda terminalde aşağıdakine benzer bir kayıt görülür:

```text
server.started port: 3001 database: postgresql
```

Backend terminalini açık bırakın. Sağlık kontrolü:

```text
http://localhost:3001/api/health
```

## 5. Frontend ayarları

Yeni bir terminal açın ve frontend klasörüne geçin:

```bash
cd gonullu360-frontend
```

`.env.example` dosyasını `.env` olarak kopyalayın:

```powershell
Copy-Item .env.example .env
```

macOS/Linux:

```bash
cp .env.example .env
```

Frontend ayarları şu şekilde olmalıdır:

```dotenv
VITE_API_URL=http://localhost:3001/api
VITE_ORGANIZATION_SLUG=gonullu360
```

Ardından:

```bash
npm install
npm start
```

Backend ve frontend iki ayrı terminalde açık tutulmalıdır.

Tarayıcı otomatik açılmazsa şu adresi ziyaret edin:

```text
http://localhost:3000
```

## Veri Girişi ekranı

Veri Girişi sayfasından örnek Excel dosyası indirilebilir ve uygun uzantıdaki bir
dosya seçilebilir. Mevcut sürüm dosyayı istemci tarafında seçip doğrular; Excel
içeriğini backend'de işleyerek gönüllü kayıtlarına otomatik aktarma işlemi henüz
uygulanmamıştır. Bu nedenle dosya seçilmesi veritabanında kayıt oluşturmaz.

## Form araçları ve analizi

`#forms` adresindeki Form Araçları ekranı üç ana giriş sunar: **Form Oluştur**,
**Önceki Formlar** ve **Form Analizi**. Analiz ekranı sabit örnek değerler
kullanmaz; `GET /api/forms/analytics` üzerinden organizasyona ait güncel verileri
getirir. Özet kartlarında toplam/yayımlanmış/taslak form sayıları, toplam yanıt,
son 30 gündeki yanıt ve yayımlanmış form başına ortalama yanıt gösterilir. Grafikler
son 12 aylık yanıt eğilimini, formlarda kullanılan alan türlerinin dağılımını ve
yanıt sayısına göre en aktif formları gösterir. İstatistikler yalnızca oturum açan
yöneticinin organizasyonundaki form ve yanıtlardan hesaplanır.

## Etkinlik özeti

`#events` adresi etkinlik yönetiminin varsayılan giriş ekranıdır. Bu panel;
toplam etkinlik, aktif gönüllü ve aktif gönüllü katılım oranını gösterir. Katılım
oranı bölümü, `GET /api/events/overview` üzerinden gelen aylık benzersiz gönüllü
katılım verilerine dayanır:

- **Geçen aya göre:** İçinde bulunulan ay ile önceki aydaki benzersiz katılımcı
  sayılarının yüzdesel değişimi.
- **Devam eden:** Her iki ayda da en az bir etkinliğe katılan benzersiz
  gönüllülerin, önceki ay katılımcılarına oranı.
- **Devam etmeyen:** Önceki ay katılıp içinde bulunulan ayda katılmayan benzersiz
  gönüllülerin, önceki ay katılımcılarına oranı.

Yaklaşan ve geçmiş etkinliklerdeki grup etiketi ve renkleri backend'deki etkinlik
grubundan gelir. Kullanılan gruplar: Ortaokul Erkek, Ortaokul Kadın, Lise Kadın,
Lise Erkek, Üniversite Kadın, Üniversite Erkek ve Genel. Geçmiş Etkinlikler
tablosu performans ve okunabilirlik için sayfa başına dört kayıt gösterir.

## Dosya yükleme ve güvenlik kuralları

- Etkinlik posterlerinde yalnızca içeriği gerçekten PNG veya JPEG olan dosyalar kabul edilir.
- Poster dosyalarının azami boyutu 5 MB'dir; yalnızca dosya uzantısına veya tarayıcının bildirdiği MIME türüne güvenilmez.
- Profil fotoğrafı PNG/JPEG biçiminde doğrulanmış bir base64 veri adresi olmalı ve 1 MB'ı geçmemelidir.
- Profildeki web sitesi adresi yalnızca geçerli `http` veya `https` adresi olabilir.
- Form yanıtı dosyaları `UPLOAD_DIR` altında, etkinlik posterleri ise `storage/event-posters` altında saklanır.
- `storage/` Git deposuna eklenmez. Üretimde bu dizin kalıcı, erişimi sınırlandırılmış ve yedeklenen bir depolama alanına bağlanmalıdır.

## Kimlik yapısı

Etkinlik ve form kayıtlarında mevcut verilerle ve ilişkilerle uyumu korumak için
sayısal birincil anahtarlar kullanılmaktadır. Kaynaklara erişim yalnızca kimliğin
tahmin edilemez olmasına bırakılmaz; organizasyon kapsamı, oturum ve yetki
kontrolleri backend tarafından uygulanır.

## Demo yönetici hesabı

Seed işlemi aşağıdaki yönetici hesabını oluşturur:

```text
E-posta: enes@gonullu360.com
Şifre: Backend .env dosyasındaki SEED_USER_PASSWORD değeri
```

`TEST_MANAGER_PASSWORD` ile `SEED_USER_PASSWORD` geliştirme ve test ortamında aynı olmalıdır.

`.env.example` dosyasında hazır bir parola bulunmaz. Dosyayı `.env` adıyla kopyalayan kişi kendi güçlü başlangıç parolasını `SEED_USER_PASSWORD` alanına yazmalıdır. `npm run seed` çalıştırıldığında `enes@gonullu360.com` hesabının parolası bu değere göre oluşturulur veya güncellenir.

Kullanıcı daha sonra “Parolamı unuttum/Şifreyi yenile” işlemiyle parolasını değiştirirse yeni parola PostgreSQL veritabanında güvenli bir hash olarak saklanır; `.env` dosyasındaki `SEED_USER_PASSWORD` değeri otomatik olarak değişmez. `npm run seed` yeniden çalıştırılırsa yönetici parolası tekrar `.env` içindeki `SEED_USER_PASSWORD` değerine döner. Bu nedenle gerçek verilerin bulunduğu production ortamında seed komutu kontrolsüz şekilde yeniden çalıştırılmamalıdır.

## Kontrol komutları

Backend:

```bash
npm run lint
npm run build
npm test
```

Frontend:

```bash
cd gonullu360-frontend
npm run lint
npm run build
npm test
```

## Üretim ortamı

Production modunda aşağıdaki alanlar zorunludur:

- `NODE_ENV=production`
- `APP_MODE=production`
- Güçlü `JWT_SECRET`, `COOKIE_SECRET` ve `CSRF_SECRET`
- `REDIS_URL`
- SMTP sunucu bilgileri
- Gerçek frontend ve CORS adresleri
- `storage/form-uploads` ve `storage/event-posters` için kalıcı ve yedeklenen dosya depolama alanı

Üretimde demo şifreleri veya `.env.example` içindeki örnek değerler kullanılmamalıdır.

## Sık karşılaşılan sorunlar

### 3001 portu kullanımda

Başka bir backend süreci çalışıyor olabilir. Önce eski terminalde `Ctrl+C` kullanın. Windows üzerinde portu kontrol etmek için:

```powershell
netstat -ano | Select-String ':3001'
```

### Frontend açılmıyor

Backend ve frontend farklı terminallerde çalışmalıdır. Frontend komutunu `gonullu360-frontend` klasöründe çalıştırdığınızdan emin olun.

### PostgreSQL bağlantı hatası

- PostgreSQL servisinin çalıştığını kontrol edin.
- `.env` içindeki kullanıcı, parola, port ve veritabanı adını kontrol edin.
- Özel karakter içeren parolalarda URL kodlaması kullanın.
