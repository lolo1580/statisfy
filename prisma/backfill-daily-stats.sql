-- Reconstruction des agrégats quotidiens (jour local de chaque utilisateur).
-- Exécuté par l'entrypoint Docker quand les tables sont vides ou incohérentes.
-- Reconstruction complète et atomique : supprime les agrégats existants puis
-- les recrée, afin de réparer aussi les tables partielles ou contenant des
-- lignes obsolètes.
BEGIN;
DELETE FROM "UserDailyStat";
DELETE FROM "UserArtistDailyStat";
DELETE FROM "UserTrackDailyStat";

INSERT INTO "UserDailyStat" ("userId", "day", "plays", "msPlayed")
SELECT p."userId",
       to_char(
         (p."playedAt" AT TIME ZONE 'UTC') AT TIME ZONE u."timezone",
         'YYYY-MM-DD'
       ),
       COUNT(*)::int,
       COALESCE(SUM(p."msPlayed"), 0)::bigint
FROM "Play" p
JOIN "User" u ON u."id" = p."userId"
WHERE p."counted" = true
GROUP BY 1, 2
ON CONFLICT ("userId", "day") DO UPDATE
  SET "plays" = EXCLUDED."plays", "msPlayed" = EXCLUDED."msPlayed";

INSERT INTO "UserArtistDailyStat"
  ("userId", "artistId", "day", "plays", "msPlayed")
SELECT p."userId",
       p."artistId",
       to_char(
         (p."playedAt" AT TIME ZONE 'UTC') AT TIME ZONE u."timezone",
         'YYYY-MM-DD'
       ),
       COUNT(*)::int,
       COALESCE(SUM(p."msPlayed"), 0)::bigint
FROM "Play" p
JOIN "User" u ON u."id" = p."userId"
WHERE p."counted" = true
GROUP BY 1, 2, 3
ON CONFLICT ("userId", "artistId", "day") DO UPDATE
  SET "plays" = EXCLUDED."plays", "msPlayed" = EXCLUDED."msPlayed";

INSERT INTO "UserTrackDailyStat"
  ("userId", "trackId", "day", "plays", "msPlayed")
SELECT p."userId",
       p."trackId",
       to_char(
         (p."playedAt" AT TIME ZONE 'UTC') AT TIME ZONE u."timezone",
         'YYYY-MM-DD'
       ),
       COUNT(*)::int,
       COALESCE(SUM(p."msPlayed"), 0)::bigint
FROM "Play" p
JOIN "User" u ON u."id" = p."userId"
WHERE p."counted" = true
GROUP BY 1, 2, 3
ON CONFLICT ("userId", "trackId", "day") DO UPDATE
  SET "plays" = EXCLUDED."plays", "msPlayed" = EXCLUDED."msPlayed";

DELETE FROM "UserStatsState";
INSERT INTO "UserStatsState" ("userId", "timezone", "stale", "computedAt")
SELECT "id", "timezone", false, now() FROM "User";

COMMIT;
