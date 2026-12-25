-- Initial schema baseline for clean installs. Existing databases should mark
-- this migration as applied rather than re-running its CREATE statements.
CREATE SCHEMA IF NOT EXISTS "public";

CREATE TYPE "AnomalySeverity" AS ENUM ('LOW', 'MEDIUM', 'HIGH');

CREATE TYPE "AnomalyStatus" AS ENUM ('OPEN', 'ACKNOWLEDGED', 'RESOLVED');

CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT,
    "passwordHash" TEXT,
    "ageYears" INTEGER,
    "heightCm" DOUBLE PRECISION,
    "weightKg" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "garmin_connections" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "accessTokenEncrypted" TEXT NOT NULL,
    "accessTokenExpiresAt" TIMESTAMP(3),
    "connectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "garmin_connections_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "daily_metrics" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "restingHeartRateBpm" INTEGER,
    "hrvMs" DOUBLE PRECISION,
    "sleepScore" INTEGER,
    "sleepDurationMin" INTEGER,
    "steps" INTEGER,
    "activeCalories" INTEGER,
    "stressAvg" INTEGER,
    "bodyBattery" INTEGER,
    "spo2Avg" DOUBLE PRECISION,
    "weightKg" DOUBLE PRECISION,

    CONSTRAINT "daily_metrics_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "activities" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "garminActivityId" TEXT NOT NULL,
    "activityType" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL,
    "durationSeconds" INTEGER NOT NULL,
    "distanceMeters" DOUBLE PRECISION,
    "calories" INTEGER,
    "averageHeartRateBpm" INTEGER,
    "maxHeartRateBpm" INTEGER,
    "aerobicTrainingEffect" DOUBLE PRECISION,
    "elevationGainMeters" DOUBLE PRECISION,

    CONSTRAINT "activities_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "anomaly_alerts" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "type" TEXT NOT NULL,
    "severity" "AnomalySeverity" NOT NULL,
    "status" "AnomalyStatus" NOT NULL DEFAULT 'OPEN',
    "title" TEXT NOT NULL,
    "detail" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "anomaly_alerts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "garmin_webhook_events" (
    "id" TEXT NOT NULL,
    "providerEventId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "garmin_webhook_events_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

CREATE UNIQUE INDEX "garmin_connections_userId_key" ON "garmin_connections"("userId");

CREATE INDEX "daily_metrics_userId_date_idx" ON "daily_metrics"("userId", "date");

CREATE UNIQUE INDEX "daily_metrics_userId_date_key" ON "daily_metrics"("userId", "date");

CREATE INDEX "activities_userId_startedAt_idx" ON "activities"("userId", "startedAt");

CREATE UNIQUE INDEX "activities_userId_garminActivityId_key" ON "activities"("userId", "garminActivityId");

CREATE INDEX "anomaly_alerts_userId_status_date_idx" ON "anomaly_alerts"("userId", "status", "date");

CREATE UNIQUE INDEX "anomaly_alerts_userId_date_type_key" ON "anomaly_alerts"("userId", "date", "type");

CREATE UNIQUE INDEX "garmin_webhook_events_providerEventId_key" ON "garmin_webhook_events"("providerEventId");

CREATE INDEX "garmin_webhook_events_receivedAt_idx" ON "garmin_webhook_events"("receivedAt");

ALTER TABLE "garmin_connections" ADD CONSTRAINT "garmin_connections_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "daily_metrics" ADD CONSTRAINT "daily_metrics_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "activities" ADD CONSTRAINT "activities_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "anomaly_alerts" ADD CONSTRAINT "anomaly_alerts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
