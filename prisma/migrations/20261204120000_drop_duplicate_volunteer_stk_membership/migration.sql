-- STK üyeliği ve görev unvanı yalnızca VolunteerProfile üzerinde tutulur.
-- İlk STK migration'ı "is_stk_member" alanını yanlışlıkla "volunteers"
-- tablosuna da eklemişti. Uygulanmış geçmiş değiştirilmeden mükerrer sütun
-- güvenli biçimde kaldırılır.
ALTER TABLE "volunteers" DROP COLUMN IF EXISTS "is_stk_member";

-- Doğru modeldeki alanların mevcut kurulumlarda bulunmasını garanti et.
ALTER TABLE "volunteer_profiles"
  ADD COLUMN IF NOT EXISTS "is_stk_member" BOOLEAN,
  ADD COLUMN IF NOT EXISTS "stk_title" TEXT;
