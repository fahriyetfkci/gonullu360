CREATE TABLE "volunteer_languages" (
    "id" SERIAL NOT NULL,
    "volunteer_id" INTEGER NOT NULL,
    "language" TEXT NOT NULL,
    "level" TEXT NOT NULL,

    CONSTRAINT "volunteer_languages_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "volunteer_languages_volunteer_id_language_key"
ON "volunteer_languages"("volunteer_id", "language");

CREATE INDEX "volunteer_languages_volunteer_id_idx"
ON "volunteer_languages"("volunteer_id");

ALTER TABLE "volunteer_languages"
ADD CONSTRAINT "volunteer_languages_volunteer_id_fkey"
FOREIGN KEY ("volunteer_id")
REFERENCES "volunteers"("id")
ON DELETE CASCADE
ON UPDATE CASCADE;