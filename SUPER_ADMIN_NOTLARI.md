# Süper Admin (Platform Yöneticisi) Paneli: birleştirme notları

Bu klasör, `Desktop\backend` projesinin 18.12.2026 tarihli kopyasıdır. Süper admin paneli **yalnızca burada** geliştirildi. Asıl proje değiştirilmedi.

## Sayfalar

### Süper admin paneli

Süper admin giriş yaptığında STK menüsü yerine aşağıdaki menü açılır.

| Menü | Adres | İçerik |
|---|---|---|
| Platform Özeti | `#platform` | Özet kutucukları, STK başına gönüllü grafiği, paket dağılımı, yenilemesi yaklaşanlar, son destek talepleri, yetki matrisi |
| STK Yönetimi | `#orgs` | STK listesi ve arama, **Destek modu** düğmesi, yeni STK (Genel Başkan için geçici parola üretilir), abonelik ve bilgi düzenleme, kullanıcı ekleme, askıya alma, silme |
| Paketler ve Abonelikler | `#plans` | Paket kartları (ekleme, düzenleme, silme), abonelik tablosu |
| Tüm Kullanıcılar | `#allusers` | Tüm STK'lardaki kullanıcılar, STK filtresi, düzenleme, parola sıfırlama, pasifleştirme |
| Destek Talepleri | `#tickets` | Açık / Yanıtlandı / Kapandı / Tümü sekmeleri, yanıtlama, kapatma |
| Ayarlar | `#settings` | STK panelindeki Ayarlar düzeni: Profil (`#settings/profile-edit`), Güvenlik (`#settings/security`, parola değiştirme), Bildirim Ayarları (`#settings/notifications`) |

Üst çubukta şunlar var:
- **Ctrl+K arama:** sayfalarda ve STK'larda arar.
- **Tema düğmesi:** açık ve koyu tema arasında geçiş yapar. Koyu tema yalnızca platform panelinde geçerlidir.
- **Bildirim zili:** açık destek talepleri ile deneme süresi veya aboneliği bitmek üzere olan STK'ları gösterir. "Tümünü okundu say" seçeneği vardır.
- **Kullanıcı menüsü:** STK panelindeki gibi Profilim, Ayarlar ve Çıkış Yap.
- **Mobil menü düğmesi.**

### Tasarım kuralı

Süper admin panelinin görünümü STK başkanının panelinden gelir: menü `Sidebar.jsx`, üst çubuk `Navbar.jsx`, sayfa başlığı ve kartlar `G360PageShell.jsx` / `G360Common.css`, Platform Özeti `Dashboard.jsx`, Ayarlar `features/settings/` ile aynı ölçü ve renkleri kullanır. Demo yalnızca STK panelinde karşılığı olmayan içerikler (süper admin sayfaları, arama, koyu tema) için kaynaktır.

### Destek modu

STK Yönetimi'ndeki "Destek modu" düğmesi STK'daki hesapları seviyelerine göre listeler. Seçilen hesap demo olarak açılır; altta "Demo: … hesabındasınız" şeridi ve "Süper admine dön" düğmesi durur. Yapılan değişiklikler gerçek STK'yı etkilemez (ayrıntı: Güvenlik tasarımı).

### STK yöneticisinin Ayarlar sayfasına eklenen iki panel

- **Abonelik ve ödeme:** mevcut paket, kullanım çubukları (gönüllü, kullanıcı, SMS), paket kartları ve faturalar. Paket kartlarında duruma göre "Yükseltme talep et", "Geçiş talep et" veya "Talep edildi" yazar. Paket doğrudan değişmez; talep Gönüllü360 ekibine destek talebi olarak gider.
- **Gönüllü360 destek:** yeni talep formu ve yanıtlarıyla birlikte "Taleplerim" listesi.

## Değişen dosyalar (birleştirirken bakılacak yerler)

**Mevcut dosyalara eklenenler:**
- `prisma/schema.prisma`:
  - `User` modeline `isSuperAdmin` ve `notificationPrefs` alanları ile üç ilişki eklendi.
  - `Organization` modeline `type`, `city` ve `contactEmail` alanları ile beş ilişki eklendi.
  - Dosyanın sonuna yeni modeller eklendi.
- `src/index.ts`: 3 import ve 4 `app.use` satırı eklendi (`/api/platform`, `/api/account`, `/api/billing`, `/api/support`).
- `gonullu360-frontend/src/App.jsx`: platform paneline yönlendirme ve destek modu için satırlar eklendi.
- `gonullu360-frontend/src/features/settings/settingsPanels.js`: 2 import ve 2 panel satırı eklendi.
- `gonullu360-frontend/src/features/settings/SettingsPage.jsx`: `ProfileCard` dışa açıldı; `SettingsShellContext` verilirse sayfalar o iskeletle gösterilir. STK panelinde davranış değişmez.
- `gonullu360-frontend/src/services/api.js`: **mantığı değişen tek mevcut dosya.**
  - `setSupportAccessToken` eklendi. Destek modunda istekler destek token'ıyla gider.
  - Destek token'ı 401 alırsa destek modu kapanır ve istek yöneticinin kendi oturumuyla yeniden denenir.
- `.env`: `DATABASE_URL` ayrı test veritabanına (`gonullu360_superadmin`) yönlendirildi. **Birleştirirken bu satırı almayın.**

**Yeni dosyalar (backend):**
- `prisma/migrations/20261218120000_platform_admin/migration.sql`
- `src/middleware/superAdmin.ts`: `requireSuperAdmin`, `rejectSupportToken`, `requireSupportSession`
- `src/services/platformService.ts`, `src/services/supportSessionService.ts`, `src/services/billingService.ts`
- `src/controllers/platformController.ts`, `src/controllers/organizationServicesController.ts`
- `src/routes/platform.ts`, `src/routes/organizationServices.ts`, `src/routes/accountExtras.ts`
- `src/db/seedPlatform.ts`
- `src/services/accountLevels.ts`, `src/services/supportSandboxService.ts`
- `prisma/migrations/20261226190000_support_sandbox`
- Destek modu için küçük değişiklik yapılan mevcut dosyalar: `src/index.ts`, `src/services/audit.ts`, `src/services/messagingService.ts`, `src/routes/eventExtras.ts`, `src/controllers/volunteerController.ts`; frontend'de `App.jsx`, `services/api.js`, `features/auth/AuthProvider.jsx`
- `tests/platform.test.js`: 10 uçtan uca test

**Yeni dosyalar (frontend):**
- `gonullu360-frontend/src/features/settings/settingsShellContext.js`
- `gonullu360-frontend/src/features/platform/` (klasörün tamamı: sayfalar, üst çubuk, destek modu)
- `gonullu360-frontend/src/features/organization-services/` (Abonelik ve ödeme paneli, Gönüllü360 destek paneli)

## API uç noktaları

| Uç nokta | Kim kullanır |
|---|---|
| `/api/platform/*` | Yalnızca süper admin. Destek token'ı bu uç noktalarda reddedilir; destek oturumunu yenileme ve sonlandırma uç noktaları hariç. |
| `GET /api/billing`, `POST /api/billing/change-requests` | STK yöneticisi (kendi kurumu) |
| `GET/POST /api/support/tickets` | STK yöneticisi (kendi kurumu) |
| `POST /api/account/password` | Herkes; destek modunda kullanılamaz |
| `GET/PUT /api/account/notification-preferences` | Herkes |

## Veritabanı

Migration yalnızca ekleme yapar; mevcut tablolardaki veriler değişmez.
- Yeni tablolar: `plans`, `organization_subscriptions`, `invoices`, `support_tickets`, `support_ticket_replies`, `support_sessions`
- `users` tablosuna `is_super_admin` (varsayılan değeri `false`) ve `notification_prefs` (boş bırakılabilir) sütunları
- `organizations` tablosuna `org_type`, `city` ve `contact_email` sütunları (boş bırakılabilir)

## Çalıştırma

```bash
npx prisma migrate deploy
npx prisma generate
npm run build
node dist/db/seedPlatform.js   # paketleri oluşturur, .env'deki SUPER_ADMIN_EMAIL / SUPER_ADMIN_PASSWORD ile süper admin hesabını açar
npm run dev
```

Süper admin ile STK başkanı ayrı hesaplardır. Test veritabanında süper admin `superadmin@gonullu360.com`, STK başkanı `enes@gonullu360.com` (Enes Acar). İkisinin parolası da `.env` dosyasındadır: `SUPER_ADMIN_PASSWORD` ve `TEST_MANAGER_PASSWORD`.

Ekranları örnek veriyle doldurmak için (yalnızca deneme veritabanında; canlı ortamda çalışmaz):

```bash
node dist/db/seedPlatformDemo.js        # 8 demo STK, kullanıcılar, gönüllüler, etkinlikler, başvurular, faturalar, destek talepleri
node dist/db/seedPlatformDemo.js --sil  # "demo-" ile başlayan STK'ları ve bağlı tüm verilerini siler
```

`src/db/seedPlatformDemo.ts` yalnızca deneme içindir; birleştirirken alınması gerekmez.

`ts-node` ile seed çalıştırmak, projede önceden var olan bir ayar sorunu yüzünden hata veriyor. Bu yüzden önce derleyip `dist` içinden çalıştırın.

## Güvenlik tasarımı

- **Süper admin yetkisi:** token'da taşınmaz. Her istekte veritabanından kontrol edilir, bu yüzden yetki geri alındığında hemen geçerli olur.
- **Destek modu:**
  - **Destek modu** düğmesi STK'daki hesapları seviyelerine göre listeler: Genel Başkan, Gönüllü Koordinatörü, Bölge Başkanı, İl Başkanı, İl Gönüllü Sorumlusu, diğer yöneticiler, gönüllüler. Seviye, kişinin unvanından çıkarılır (`accountLevels.ts`); yetki vermez.
  - Seçilen hesaba demo olarak girilir: STK'nın verisi geçici bir kuruma kopyalanır (`supportSandboxService.ts`, `organizations.sandbox_of_id`) ve token bu kopyaya verilir. Gerçek STK'ya hiçbir şey yazılmaz, kopyadan SMS veya e-posta gitmez. Oturum bitince kopya silinir; yarıda kalanları sunucu 15 dakikada bir temizler.
  - Kopyalar platform ekranlarında görünmez. Kurumları listeleyen ya da sayan yeni bir platform sorgusu yazarken `REAL_ORGANIZATION` koşulunu ekleyin. STK'ya bağlı yeni bir tablo eklenirse `createSandbox` içine de eklenmelidir.
  - Token 15 dakikalıktır, panel açık kaldıkça 10 dakikada bir yenilenir. Bir oturum en fazla 4 saat sürer.
  - Her oturum `support_sessions` tablosuna kaydedilir (kim, hangi STK, hangi hesap, IP, tarayıcı, başlangıç ve bitiş).
  - Destek token'ıyla platform ekranlarına girilemez ve parola değiştirilemez.
  - Şimdilik yalnızca Genel Başkan hesabına girilebilir; diğer seviyeler listede "Yakında" olarak görünür. Rollerin yetkileri bağlanınca ilgili seviye `accountLevels.ts` içindeki `ENTERABLE_LEVELS` listesine eklenir.
  - Gönüllü hesaplarına (panelleri yok), pasif hesaplara ve askıdaki STK'lara girilemez.
  - Tarayıcının geri tuşu, "Süper admine dön" ve "Çıkış Yap" süper admin paneline döndürür.
- **Askıya alma:** askıya alınan STK'nın kullanıcıları giriş yapamaz ve açık oturumları kapatılır.
- **Kullanıcı düzenleme:** süper adminler "Tüm Kullanıcılar" ekranından düzenlenemez.
- **STK silme:** içinde veri olan bir STK silinemez; bunun yerine askıya alınması istenir.
- **Parola değiştirme:** mevcut parola doğrulanır ve güçlü parola kuralı uygulanır. Diğer cihazlardaki oturumlar kapatılır.
- **İstek sınırları:** parola değiştirme 15 dakikada en fazla 5 istek, destek talebi saatte en fazla 20 talep, destek modu başlatma 15 dakikada en fazla 30 istek.
- **Kayıt:** tüm işlemler `audit_logs` tablosuna `PLATFORM_*` adlarıyla yazılır.

## Bilinen sınırlamalar

- **Yeni STK'nın girişi:** frontend girişte sabit `VITE_ORGANIZATION_SLUG` değerini kullanıyor. Bu yüzden yeni oluşturulan STK'nın yöneticisi aynı frontend'den giriş yapamaz. Bu sınırlama mevcut yapıdan geliyor.
- **E-posta bildirimleri:** bildirim tercihleri kaydediliyor, ancak projede bu tercihlere göre e-posta gönderen bir iş henüz yok.
