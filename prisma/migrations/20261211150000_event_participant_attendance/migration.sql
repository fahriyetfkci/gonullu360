-- Faz 4: önceden kayıtlı katılımcılar için yoklama durumu.
-- Eski kayıtlar NULL kalır: NULL = yoklama yapılmadı, true = katıldı, false = katılmadı.
ALTER TABLE "event_participants" ADD COLUMN "attended" BOOLEAN;
