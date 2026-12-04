-- Bildirim türü ve yönlendirme hedefleri veritabanında saklanır.
-- Böylece bildirim tıklanınca ilgili etkinliğe/form cevaplarına gidilebilir.
ALTER TABLE "notifications"
  ADD COLUMN "type" TEXT NOT NULL DEFAULT 'GENERAL',
  ADD COLUMN "event_id" INTEGER,
  ADD COLUMN "form_id" INTEGER;

-- Aynı kullanıcıya aynı etkinlik için aynı türde ikinci bildirim
-- oluşturulmasını engeller. event_id NULL olduğunda PostgreSQL birden fazla
-- satıra izin verir; form gönderimleri bundan etkilenmez.
CREATE UNIQUE INDEX "notifications_user_id_type_event_id_key"
  ON "notifications"("user_id", "type", "event_id");
