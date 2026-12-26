/**
 * Rattrapage : normalise les clés de déduplication à la seconde.
 *
 *   pnpm db:normalize-dedup
 *
 * Les écoute synchronisées (millisecondes) et importées (secondes) d'une même
 * piste produisaient deux clés différentes, donc deux lignes. Ce script :
 *   1. supprime les doublons qui ne diffèrent que par les millisecondes ;
 *   2. réécrit les clés restantes au format normalisé.
 *
 * Idempotent : relancer le script ne fait plus rien.
 */
import "dotenv/config";
import { clearCache } from "../src/lib/cache";
import { prisma } from "../src/lib/db";
import {
  dropAllStats,
  refreshAllUserStats,
} from "../src/lib/stats/daily-store";

async function main() {
  // 1) Doublons « même seconde » : on garde la ligne créée en premier.
  // 2) Normalisation des clés restantes.
  // 3) Invalidation de l'état des agrégats dans la même transaction que les
  //    suppressions : un crash avant la reconstruction laisse l'état absent,
  //    donc les lectures retombent sur les écoutes brutes.
  const { deleted, normalized } = await prisma.$transaction(async (tx) => {
    const deleted = await tx.$executeRaw`
      DELETE FROM "Play" p
      USING "Play" q
      WHERE p.id <> q.id
        AND p."userId" = q."userId"
        AND regexp_replace(p."dedupKey", '\\.\\d{3}Z$', 'Z')
          = regexp_replace(q."dedupKey", '\\.\\d{3}Z$', 'Z')
        AND (
          p."createdAt" > q."createdAt"
          OR (p."createdAt" = q."createdAt" AND p.id > q.id)
        )
    `;
    const normalized = await tx.$executeRaw`
      UPDATE "Play"
      SET "dedupKey" = regexp_replace("dedupKey", '\\.\\d{3}Z$', 'Z')
      WHERE "dedupKey" <> regexp_replace("dedupKey", '\\.\\d{3}Z$', 'Z')
    `;
    if (deleted > 0) {
      await tx.userStatsState.deleteMany({});
    }
    return { deleted, normalized };
  });

  if (deleted > 0) {
    console.log("Reconstruction des agrégats après suppression de doublons…");
    try {
      await refreshAllUserStats();
    } catch (error) {
      await dropAllStats().catch(() => undefined);
      throw error;
    } finally {
      clearCache();
    }
  }
  console.log(
    `${deleted} doublon(s) supprimé(s), ${normalized} clé(s) normalisée(s).`,
  );
  await prisma.$disconnect();
}

main().catch(async (error) => {
  console.error(error);
  await prisma.$disconnect();
  process.exit(1);
});
