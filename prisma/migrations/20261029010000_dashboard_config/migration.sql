-- Configuration personnelle du tableau de bord (JSON).
-- Migration idempotente : la colonne peut déjà exister via `db push`.
ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "dashboardConfig" TEXT;
