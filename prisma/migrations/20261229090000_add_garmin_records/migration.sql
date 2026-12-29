CREATE TABLE "garmin_records" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "source" TEXT NOT NULL,
  "recordKey" TEXT NOT NULL,
  "payload" JSONB NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "garmin_records_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "garmin_records_userId_source_recordKey_key" ON "garmin_records"("userId", "source", "recordKey");

ALTER TABLE "garmin_records"
  ADD CONSTRAINT "garmin_records_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
