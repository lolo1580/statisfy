#!/bin/sh
set -e

# Répertoire du CLI Prisma isolé (surchargeable pour les tests).
PRISMA_CLI_DIR="${PRISMA_CLI_DIR:-/app/prisma-cli}"

# Convertit DATABASE_URL en variables libpq pour ne pas exposer le mot de passe
# dans les arguments de pg_dump/psql (visibles dans /proc/<pid>/cmdline).
if [ -n "${DATABASE_URL:-}" ] && command -v node >/dev/null 2>&1; then
  eval "$(node <<'NODE'
const raw = process.env.DATABASE_URL || "";
try {
  const u = new URL(raw);
  const quote = (value) => "'" + String(value).replace(/'/g, "'\\''") + "'";
  const entries = {
    PGHOST: u.hostname,
    PGPORT: u.port || "5432",
    PGUSER: decodeURIComponent(u.username),
    PGPASSWORD: decodeURIComponent(u.password),
    PGDATABASE: decodeURIComponent(u.pathname.replace(/^\//, "")),
  };
  const sslmode = u.searchParams.get("sslmode");
  if (sslmode) entries.PGSSLMODE = sslmode;
  for (const [key, value] of Object.entries(entries)) {
    if (value) console.log(`export ${key}=${quote(value)}`);
  }
} catch {
  // DATABASE_URL invalide : les commandes PostgreSQL échoueront explicitement.
}
NODE
)"
fi

# Sauvegarde de sécurité avant les migrations (qui peuvent modifier le schéma).
# Best-effort : on ignore l'échec (base pas encore joignable, etc.). On conserve
# les 3 dernières copies.
if [ -n "${DATABASE_URL:-}" ] && [ -d /backups ] && command -v pg_dump >/dev/null 2>&1; then
  stamp=$(date +%Y%m%dT%H%M%S)
  pg_dump --format custom --no-owner --no-privileges \
    --file "/backups/statisfy-pre-push-$stamp.dump" 2>/dev/null \
    || rm -f "/backups/statisfy-pre-push-$stamp.dump"
  ls -1t /backups/statisfy-pre-push-*.dump 2>/dev/null | tail -n +4 | while read -r old; do
    rm -f "$old"
  done
fi

echo "→ Application des migrations de base de données…"
# Le CLI Prisma est isolé dans `$PRISMA_CLI_DIR` (voir Dockerfile). On reste
# dans un sous-shell pour que `node server.js` s'exécute toujours depuis /app.
(
  cd "$PRISMA_CLI_DIR" || exit 1

  # Base antérieure à Prisma Migrate : un schéma existe mais pas la table
  # `_prisma_migrations`. On enregistre la baseline (schéma de la release
  # précédente) comme appliquée, puis on déploie les migrations suivantes.
  if [ -n "${DATABASE_URL:-}" ] && command -v psql >/dev/null 2>&1; then
    has_user=$(psql -tAc "select to_regclass('public.\"User\"') is not null" 2>/dev/null || echo "f")
    has_history=$(psql -tAc "select to_regclass('public._prisma_migrations') is not null" 2>/dev/null || echo "f")
    if [ "$has_user" = "t" ] && [ "$has_history" != "t" ]; then
      echo "  Base existante sans historique : baseline de la migration initiale."
      ./node_modules/.bin/prisma migrate resolve --applied 20250101000000_init >/dev/null 2>&1 || true

      # Base déjà à jour via `db push` (dernière colonne de la migration
      # présente) : on marque aussi cette migration comme appliquée.
      has_new=$(psql -tAc "select count(*) from information_schema.columns where table_schema='public' and table_name='User' and column_name='profileShareToken'" 2>/dev/null || echo "0")
      if [ "$has_new" = "1" ]; then
        ./node_modules/.bin/prisma migrate resolve --applied 20261025000000_play_metadata_and_shares >/dev/null 2>&1 || true
      fi
    fi
  fi

  if ! ./node_modules/.bin/prisma migrate deploy; then
    echo "✖ Échec des migrations : intervention manuelle requise avant redémarrage." >&2
    exit 1
  fi

  # Vérification de dérive : on ignore les deux index trigram créés par
  # `indexes.sql`, qui ne font pas partie du schéma Prisma. Toute autre dérive
  # est bloquante : aucune réconciliation automatique (db push) en production.
  if drift=$(./node_modules/.bin/prisma migrate diff \
    --from-config-datasource \
    --to-schema prisma/schema.prisma 2>&1); then
    unexpected=$(printf '%s\n' "$drift" \
      | grep -E '^[[:space:]]*\[[+-]\]' \
      | grep -v 'Removed index on columns (name)' || true)
    if [ -n "$unexpected" ]; then
      echo "✖ Schéma non aligné après migrations : intervention manuelle requise." >&2
      exit 1
    fi
  else
    echo "⚠ Vérification du schéma impossible (migrate diff) ; poursuite."
  fi
)

echo "→ Vérification des index de recherche…"
# `db push` / les migrations peuvent supprimer les index qu'ils ne connaissent
# pas (trigrammes) : on les recrée après chaque synchronisation. Non bloquant :
# sans eux, la recherche reste correcte mais plus lente sur une grosse
# bibliothèque.
if ! (cd "$PRISMA_CLI_DIR" && ./node_modules/.bin/prisma db execute --file prisma/indexes.sql); then
  echo "⚠ Index trigram indisponibles (extension pg_trgm refusée ?)."
fi

echo "→ Vérification des agrégats quotidiens…"
# Première exécution après mise à jour, ou agrégats incohérents : on les
# reconstruit en SQL (l'image standalone n'embarque pas tsx). En cas d'échec,
# l'application retombe sur les écoutes brutes pour les lectures concernées.
if [ -n "${DATABASE_URL:-}" ] && command -v psql >/dev/null 2>&1; then
  # Vérifie la cohérence globale des trois tables avec les écoutes brutes.
  # Un écart (table partielle, jour manquant, doublon) déclenche le backfill.
  if ! daily_rows=$(psql -tAc 'select
    (select count(*) from "Play" where "counted") <> (select coalesce(sum("plays"), 0) from "UserDailyStat")
    or (select coalesce(sum("msPlayed"), 0) from "Play" where "counted") <> (select coalesce(sum("msPlayed"), 0) from "UserDailyStat")
    or (select count(*) from "Play" where "counted") <> (select coalesce(sum("plays"), 0) from "UserArtistDailyStat")
    or (select coalesce(sum("msPlayed"), 0) from "Play" where "counted") <> (select coalesce(sum("msPlayed"), 0) from "UserArtistDailyStat")
    or (select count(*) from "Play" where "counted") <> (select coalesce(sum("plays"), 0) from "UserTrackDailyStat")
    or (select coalesce(sum("msPlayed"), 0) from "Play" where "counted") <> (select coalesce(sum("msPlayed"), 0) from "UserTrackDailyStat")
    or (select count(*) from "UserStatsState") <> (select count(*) from "User")
    or exists (
      select 1 from "User" u
      left join "UserStatsState" s on s."userId" = u."id"
      where s."userId" is null or s."stale" or s."timezone" <> u."timezone"
    )' 2>/dev/null); then
    daily_rows="skip"
  else
    daily_rows=$(printf '%s' "$daily_rows" | tr -d '[:space:]')
  fi
  if [ "$daily_rows" = "t" ]; then
    echo "  Reconstruction initiale des agrégats (base existante)…"
    if ! psql -v ON_ERROR_STOP=1 -q -f "$PRISMA_CLI_DIR/prisma/backfill-daily-stats.sql"; then
      echo "⚠ Backfill des agrégats impossible (repli sur les écoutes brutes)."
    fi
  elif [ "$daily_rows" = "skip" ]; then
    echo "  Table indisponible : étape ignorée."
  else
    echo "  Agrégats déjà présents."
  fi
fi

echo "→ Démarrage de Statisfy sur le port ${PORT:-3000}…"
# `next start` est remplacé par le serveur `standalone` (`node server.js`).
# On force l'écoute sur toutes les interfaces : `HOSTNAME` est défini par Docker
# (ID du conteneur), ce qui lierait le serveur à la seule IP du conteneur.
export HOSTNAME=0.0.0.0
exec node server.js
