-- Faz 1: il kapsamı için temel veri modeli.
-- Mevcut kayıtlar korunur; province_id alanları geçiş boyunca nullable kalır.

ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'IL_SORUMLUSU';

CREATE TABLE "provinces" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "plate_code" INTEGER NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "provinces_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "provinces_name_key" ON "provinces"("name");
CREATE UNIQUE INDEX "provinces_plate_code_key" ON "provinces"("plate_code");

INSERT INTO "provinces" ("name", "plate_code") VALUES
  ('Adana', 1),
  ('Adıyaman', 2),
  ('Afyonkarahisar', 3),
  ('Ağrı', 4),
  ('Amasya', 5),
  ('Ankara', 6),
  ('Antalya', 7),
  ('Artvin', 8),
  ('Aydın', 9),
  ('Balıkesir', 10),
  ('Bilecik', 11),
  ('Bingöl', 12),
  ('Bitlis', 13),
  ('Bolu', 14),
  ('Burdur', 15),
  ('Bursa', 16),
  ('Çanakkale', 17),
  ('Çankırı', 18),
  ('Çorum', 19),
  ('Denizli', 20),
  ('Diyarbakır', 21),
  ('Edirne', 22),
  ('Elazığ', 23),
  ('Erzincan', 24),
  ('Erzurum', 25),
  ('Eskişehir', 26),
  ('Gaziantep', 27),
  ('Giresun', 28),
  ('Gümüşhane', 29),
  ('Hakkâri', 30),
  ('Hatay', 31),
  ('Isparta', 32),
  ('Mersin', 33),
  ('İstanbul', 34),
  ('İzmir', 35),
  ('Kars', 36),
  ('Kastamonu', 37),
  ('Kayseri', 38),
  ('Kırklareli', 39),
  ('Kırşehir', 40),
  ('Kocaeli', 41),
  ('Konya', 42),
  ('Kütahya', 43),
  ('Malatya', 44),
  ('Manisa', 45),
  ('Kahramanmaraş', 46),
  ('Mardin', 47),
  ('Muğla', 48),
  ('Muş', 49),
  ('Nevşehir', 50),
  ('Niğde', 51),
  ('Ordu', 52),
  ('Rize', 53),
  ('Sakarya', 54),
  ('Samsun', 55),
  ('Siirt', 56),
  ('Sinop', 57),
  ('Sivas', 58),
  ('Tekirdağ', 59),
  ('Tokat', 60),
  ('Trabzon', 61),
  ('Tunceli', 62),
  ('Şanlıurfa', 63),
  ('Uşak', 64),
  ('Van', 65),
  ('Yozgat', 66),
  ('Zonguldak', 67),
  ('Aksaray', 68),
  ('Bayburt', 69),
  ('Karaman', 70),
  ('Kırıkkale', 71),
  ('Batman', 72),
  ('Şırnak', 73),
  ('Bartın', 74),
  ('Ardahan', 75),
  ('Iğdır', 76),
  ('Yalova', 77),
  ('Karabük', 78),
  ('Kilis', 79),
  ('Osmaniye', 80),
  ('Düzce', 81);

ALTER TABLE "users" ADD COLUMN "province_id" INTEGER;
ALTER TABLE "volunteers" ADD COLUMN "province_id" INTEGER;
ALTER TABLE "applications" ADD COLUMN "province_id" INTEGER;
ALTER TABLE "events" ADD COLUMN "province_id" INTEGER;

CREATE INDEX "users_organization_id_role_province_id_idx" ON "users"("organization_id", "role", "province_id");
CREATE INDEX "volunteers_organization_id_province_id_idx" ON "volunteers"("organization_id", "province_id");
CREATE INDEX "applications_organization_id_province_id_idx" ON "applications"("organization_id", "province_id");
CREATE INDEX "events_organization_id_province_id_date_idx" ON "events"("organization_id", "province_id", "date");

ALTER TABLE "users" ADD CONSTRAINT "users_province_id_fkey" FOREIGN KEY ("province_id") REFERENCES "provinces"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "volunteers" ADD CONSTRAINT "volunteers_province_id_fkey" FOREIGN KEY ("province_id") REFERENCES "provinces"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "applications" ADD CONSTRAINT "applications_province_id_fkey" FOREIGN KEY ("province_id") REFERENCES "provinces"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "events" ADD CONSTRAINT "events_province_id_fkey" FOREIGN KEY ("province_id") REFERENCES "provinces"("id") ON DELETE SET NULL ON UPDATE CASCADE;
