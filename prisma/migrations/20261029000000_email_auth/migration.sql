-- Vérification d'adresse, préférences e-mail et jetons à usage unique.
-- Migration idempotente : la base peut déjà avoir ces objets via `db push`.

ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "emailVerifiedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "emailNotifications" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "locale" TEXT NOT NULL DEFAULT 'en';

-- Les comptes existants sont considérés comme déjà vérifiés (ils n'ont pas pu
-- recevoir de lien de vérification lors de leur création).
UPDATE "User"
SET "emailVerifiedAt" = now()
WHERE "emailVerifiedAt" IS NULL;

CREATE TABLE IF NOT EXISTS "AuthToken" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuthToken_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "AuthToken_tokenHash_key"
  ON "AuthToken" ("tokenHash");
CREATE INDEX IF NOT EXISTS "AuthToken_userId_type_idx"
  ON "AuthToken" ("userId", "type");
CREATE INDEX IF NOT EXISTS "AuthToken_expiresAt_idx"
  ON "AuthToken" ("expiresAt");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'AuthToken_userId_fkey'
  ) THEN
    ALTER TABLE "AuthToken"
      ADD CONSTRAINT "AuthToken_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
