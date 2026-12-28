ALTER TABLE "garmin_connections"
  ADD COLUMN "apiKeyEncrypted" TEXT,
  ADD COLUMN "apiKeyExpiresAt" TIMESTAMP(3),
  ADD COLUMN "lastSyncAt" TIMESTAMP(3),
  ADD COLUMN "lastAttemptAt" TIMESTAMP(3),
  ADD COLUMN "lastSyncError" TEXT,
  ADD COLUMN "syncedThrough" DATE,
  ADD COLUMN "historyStart" DATE,
  ADD COLUMN "historyNextEnd" DATE,
  ADD COLUMN "syncLockedUntil" TIMESTAMP(3);

CREATE TABLE "garmin_sync_gaps" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "date" DATE NOT NULL,
  "source" TEXT NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "garmin_sync_gaps_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "garmin_sync_gaps_userId_date_source_key" ON "garmin_sync_gaps"("userId", "date", "source");

ALTER TABLE "garmin_sync_gaps"
  ADD CONSTRAINT "garmin_sync_gaps_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
