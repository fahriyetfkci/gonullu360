-- İl sorumlusunun kendi ilindeki gönüllüleri gruplaması için yeni tablolar.
-- Mevcut tablolara ve kayıtlara dokunulmaz.
CREATE TABLE "volunteer_groups" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "province_id" INTEGER,
    "name" TEXT NOT NULL,
    "color" TEXT NOT NULL DEFAULT '#00a99d',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "volunteer_groups_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "volunteer_group_members" (
    "group_id" TEXT NOT NULL,
    "volunteer_id" INTEGER NOT NULL,
    "added_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "volunteer_group_members_pkey" PRIMARY KEY ("group_id","volunteer_id")
);

CREATE UNIQUE INDEX "volunteer_groups_organization_id_province_id_name_key"
  ON "volunteer_groups"("organization_id", "province_id", "name");
CREATE INDEX "volunteer_groups_organization_id_province_id_idx"
  ON "volunteer_groups"("organization_id", "province_id");
CREATE INDEX "volunteer_group_members_volunteer_id_idx"
  ON "volunteer_group_members"("volunteer_id");

ALTER TABLE "volunteer_groups"
  ADD CONSTRAINT "volunteer_groups_organization_id_fkey"
  FOREIGN KEY ("organization_id") REFERENCES "organizations"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "volunteer_groups"
  ADD CONSTRAINT "volunteer_groups_province_id_fkey"
  FOREIGN KEY ("province_id") REFERENCES "provinces"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "volunteer_group_members"
  ADD CONSTRAINT "volunteer_group_members_group_id_fkey"
  FOREIGN KEY ("group_id") REFERENCES "volunteer_groups"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "volunteer_group_members"
  ADD CONSTRAINT "volunteer_group_members_volunteer_id_fkey"
  FOREIGN KEY ("volunteer_id") REFERENCES "volunteers"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
