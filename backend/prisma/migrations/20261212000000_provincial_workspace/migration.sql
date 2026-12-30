ALTER TYPE "Role" ADD VALUE 'PROVINCIAL';

ALTER TABLE "User" ADD COLUMN "province" TEXT;
ALTER TABLE "Event" ADD COLUMN "city" TEXT, ADD COLUMN "expenses" DECIMAL(14,2);
CREATE INDEX "Event_orgId_city_startsAt_idx" ON "Event" ("orgId", "city", "startsAt");

ALTER TABLE "volunteers" ADD COLUMN "kvkk_consent" BOOLEAN;
ALTER TABLE "volunteer_profiles"
  ADD COLUMN "district" TEXT,
  ADD COLUMN "profession" TEXT,
  ADD COLUMN "source" TEXT,
  ADD COLUMN "source_created_by" TEXT,
  ADD COLUMN "groups" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "consent_at" TIMESTAMP(3),
  ADD COLUMN "guardian_consent" BOOLEAN;

-- The existing application counts event membership after completion as attendance.
ALTER TABLE "event_participants"
  ADD COLUMN "attended" BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN "hours" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE "volunteer_profile_notes" (
  "id" SERIAL PRIMARY KEY,
  "volunteer_id" INTEGER NOT NULL REFERENCES "volunteers" ("id") ON DELETE CASCADE,
  "author" TEXT NOT NULL,
  "text" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "volunteer_profile_notes_volunteer_id_created_at_idx"
  ON "volunteer_profile_notes" ("volunteer_id", "created_at");
