-- Configuration personnelle des thèmes automatiques (JSON).
-- Migration idempotente : la colonne peut déjà exister via `db push`.
ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "themeConfig" TEXT;
