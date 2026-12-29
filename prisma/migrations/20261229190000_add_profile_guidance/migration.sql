-- Optional; existing accounts stay blank and see the general guidance.
ALTER TABLE "users"
  ADD COLUMN "sex" TEXT,
  ADD COLUMN "trainingBackground" TEXT,
  ADD COLUMN "goal" TEXT;
