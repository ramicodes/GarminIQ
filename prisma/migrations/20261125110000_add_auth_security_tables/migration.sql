CREATE TABLE "auth_rate_limit_buckets" (
    "key" TEXT NOT NULL,
    "windowStartedAt" TIMESTAMPTZ(3) NOT NULL,
    "attempts" INTEGER NOT NULL,

    CONSTRAINT "auth_rate_limit_buckets_pkey" PRIMARY KEY ("key")
);

CREATE INDEX "auth_rate_limit_buckets_windowStartedAt_idx"
    ON "auth_rate_limit_buckets"("windowStartedAt");

CREATE TABLE "owner_bootstrap_claims" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "claimedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "owner_bootstrap_claims_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "owner_bootstrap_claims_userId_key"
    ON "owner_bootstrap_claims"("userId");
