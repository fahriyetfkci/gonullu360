ALTER TYPE "Role" ADD VALUE 'COORDINATOR';

CREATE TABLE "volunteer_group_members" (
  "group_id" TEXT NOT NULL,
  "volunteer_id" INTEGER NOT NULL,
  "added_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "volunteer_group_members_pkey" PRIMARY KEY ("group_id", "volunteer_id")
);
CREATE INDEX "volunteer_group_members_volunteer_id_idx" ON "volunteer_group_members"("volunteer_id");
ALTER TABLE "volunteer_group_members" ADD CONSTRAINT "volunteer_group_members_group_id_fkey"
  FOREIGN KEY ("group_id") REFERENCES "EventGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "volunteer_group_members" ADD CONSTRAINT "volunteer_group_members_volunteer_id_fkey"
  FOREIGN KEY ("volunteer_id") REFERENCES "volunteers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "messages" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "sender_id" TEXT,
  "subject" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "audience" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'SENDING',
  "recipient_count" INTEGER NOT NULL,
  "sent_count" INTEGER NOT NULL DEFAULT 0,
  "failed_count" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "messages_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "messages_organization_id_created_at_idx" ON "messages"("organization_id", "created_at");
ALTER TABLE "messages" ADD CONSTRAINT "messages_organization_id_fkey"
  FOREIGN KEY ("organization_id") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "messages" ADD CONSTRAINT "messages_sender_id_fkey"
  FOREIGN KEY ("sender_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
