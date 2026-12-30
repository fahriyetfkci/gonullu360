-- İl Sorumlusu veri girişi kapsamı: mevcut kayıtlar korunur.
-- province_id alanları nullable eklenir; mevcut kayıtlar otomatik güncellenmez veya silinmez.

ALTER TABLE "data_uploads" ADD COLUMN "province_id" INTEGER;
ALTER TABLE "report_tasks" ADD COLUMN "province_id" INTEGER;

CREATE INDEX "data_uploads_organization_id_province_id_status_created_at_idx"
  ON "data_uploads"("organization_id", "province_id", "status", "created_at");
CREATE INDEX "report_tasks_organization_id_province_id_status_due_date_idx"
  ON "report_tasks"("organization_id", "province_id", "status", "due_date");

ALTER TABLE "data_uploads"
  ADD CONSTRAINT "data_uploads_province_id_fkey"
  FOREIGN KEY ("province_id") REFERENCES "provinces"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "report_tasks"
  ADD CONSTRAINT "report_tasks_province_id_fkey"
  FOREIGN KEY ("province_id") REFERENCES "provinces"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
