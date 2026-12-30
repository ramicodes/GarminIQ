CREATE TABLE "experiments" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "change" TEXT NOT NULL,
  "measure" TEXT NOT NULL,
  "hoped" TEXT NOT NULL,
  "startDate" DATE NOT NULL,
  "days" INTEGER NOT NULL,
  "addedOn" DATE NOT NULL,
  "stoppedOn" DATE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "experiments_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "experiments_userId_startDate_idx" ON "experiments"("userId", "startDate");
ALTER TABLE "experiments"
  ADD CONSTRAINT "experiments_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "experiment_check_ins" (
  "id" TEXT NOT NULL,
  "experimentId" TEXT NOT NULL,
  "date" DATE NOT NULL,
  "kept" BOOLEAN NOT NULL,
  "notes" TEXT[] NOT NULL,
  CONSTRAINT "experiment_check_ins_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "experiment_check_ins_experimentId_date_key" ON "experiment_check_ins"("experimentId", "date");
ALTER TABLE "experiment_check_ins"
  ADD CONSTRAINT "experiment_check_ins_experimentId_fkey" FOREIGN KEY ("experimentId") REFERENCES "experiments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
