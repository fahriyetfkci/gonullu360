-- Destek modu artık gerçek kurumda değil, geçici bir kopyada çalışır. Yalnızca boş bırakılabilir sütunlar eklenir.
ALTER TABLE "organizations" ADD COLUMN "sandbox_of_id" TEXT;
CREATE INDEX "organizations_sandbox_of_id_idx" ON "organizations"("sandbox_of_id");

ALTER TABLE "support_sessions"
  ADD COLUMN "target_user_id" TEXT,
  ADD COLUMN "target_user_name" TEXT,
  ADD COLUMN "sandbox_organization_id" TEXT,
  ADD COLUMN "sandbox_user_id" TEXT;
