-- État de validité des agrégats quotidiens par utilisateur.
-- Migration idempotente : la table peut déjà exister via `db push`.
CREATE TABLE IF NOT EXISTS "UserStatsState" (
    "userId" TEXT NOT NULL,
    "timezone" TEXT NOT NULL,
    "stale" BOOLEAN NOT NULL DEFAULT false,
    "pendingToken" TEXT,
    "computedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserStatsState_pkey" PRIMARY KEY ("userId")
);

ALTER TABLE "UserStatsState"
  ADD COLUMN IF NOT EXISTS "pendingToken" TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'UserStatsState_userId_fkey'
  ) THEN
    ALTER TABLE "UserStatsState"
      ADD CONSTRAINT "UserStatsState_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
