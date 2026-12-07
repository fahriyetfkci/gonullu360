-- CreateTable
CREATE TABLE "data_uploads" (
    "id" SERIAL NOT NULL,
    "organization_id" TEXT NOT NULL,
    "uploaded_by_id" TEXT,
    "file_name" TEXT NOT NULL,
    "size" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "row_count" INTEGER NOT NULL DEFAULT 0,
    "columns" JSONB NOT NULL DEFAULT '[]',
    "rows" JSONB NOT NULL DEFAULT '[]',
    "note" TEXT,
    "reviewed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "data_uploads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "report_tasks" (
    "id" SERIAL NOT NULL,
    "organization_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "region" TEXT,
    "period" TEXT,
    "responsible" TEXT,
    "due_date" DATE,
    "status" TEXT NOT NULL DEFAULT 'todo',
    "summary" TEXT,
    "submitted_at" TIMESTAMP(3),
    "approved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "report_tasks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sent_messages" (
    "id" SERIAL NOT NULL,
    "organization_id" TEXT NOT NULL,
    "created_by_id" TEXT,
    "channel" TEXT NOT NULL,
    "recipient_type" TEXT NOT NULL,
    "recipient_label" TEXT NOT NULL,
    "recipient_query" JSONB NOT NULL DEFAULT '{}',
    "recipient_count" INTEGER NOT NULL DEFAULT 0,
    "subject" TEXT,
    "message" TEXT NOT NULL,
    "event_name" TEXT,
    "sms_count" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'SCHEDULED',
    "scheduled_at" TIMESTAMP(3),
    "sent_at" TIMESTAMP(3),
    "delivered_count" INTEGER NOT NULL DEFAULT 0,
    "failed_count" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sent_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "event_extras" (
    "id" SERIAL NOT NULL,
    "event_id" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "data" JSONB NOT NULL DEFAULT '{}',
    "storage_key" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "event_extras_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "data_uploads_organization_id_status_created_at_idx" ON "data_uploads"("organization_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "report_tasks_organization_id_status_due_date_idx" ON "report_tasks"("organization_id", "status", "due_date");

-- CreateIndex
CREATE INDEX "sent_messages_organization_id_created_at_idx" ON "sent_messages"("organization_id", "created_at");

-- CreateIndex
CREATE INDEX "sent_messages_status_scheduled_at_idx" ON "sent_messages"("status", "scheduled_at");

-- CreateIndex
CREATE INDEX "event_extras_event_id_kind_created_at_idx" ON "event_extras"("event_id", "kind", "created_at");

-- AddForeignKey
ALTER TABLE "data_uploads" ADD CONSTRAINT "data_uploads_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_tasks" ADD CONSTRAINT "report_tasks_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sent_messages" ADD CONSTRAINT "sent_messages_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_extras" ADD CONSTRAINT "event_extras_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE CASCADE ON UPDATE CASCADE;

