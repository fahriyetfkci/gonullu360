-- Formlara herkese açık bağlantılarda kullanılacak, tahmin edilemeyen kimlik eklenir.
-- 1) Sütun önce boş değere izin verecek şekilde eklenir.
ALTER TABLE "forms" ADD COLUMN "public_id" TEXT;

-- 2) Mevcut formlara CUID biçimine benzer rastgele (c + 24 karakter) kimlik atanır.
UPDATE "forms"
SET "public_id" = 'c' || substr(md5(random()::text || clock_timestamp()::text || "id"::text), 1, 24)
WHERE "public_id" IS NULL;

-- 3) Zorunlu ve benzersiz yapılır.
ALTER TABLE "forms" ALTER COLUMN "public_id" SET NOT NULL;
CREATE UNIQUE INDEX "forms_public_id_key" ON "forms"("public_id");
