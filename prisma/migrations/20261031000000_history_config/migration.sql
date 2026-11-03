-- Configuration personnelle de l'historique (JSON).
-- Migration idempotente : la colonne peut déjà exister via `db push`.
ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "historyConfig" TEXT;
