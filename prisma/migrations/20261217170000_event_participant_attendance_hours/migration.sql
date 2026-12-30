-- Etkinlik katılımcısı başına katılım saati: nullable decimal, mevcut kayıtlar korunur.
ALTER TABLE "event_participants" ADD COLUMN "attendance_hours" DECIMAL(5,2);
