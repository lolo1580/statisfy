import "server-only";

import { clearCache } from "../cache";
import { dropAllStats, refreshAllUserStats } from "../stats/daily-store";
import { prisma } from "../db";

export type RecountResult = { reset: number; evaluated: number };

/**
 * Recalcule l'indicateur `counted` de **toutes** les écoutes selon le seuil
 * `ratio` : remet tout à `true` (couvre les durées inconnues), puis repasse en
 * `false` les écoutes dont la piste a une durée connue et qui sont sous le
 * seuil.
 *
 * Utilisé par le réglage admin et par le script de rattrapage
 * (`pnpm db:backfill-counted`).
 */
export async function recountPlays(ratio: number): Promise<RecountResult> {
  // Les deux mises à jour de `counted` doivent être cohérentes entre elles :
  // on les exécute dans une même transaction.
  const [reset, evaluated] = await prisma.$transaction([
    prisma.play.updateMany({ data: { counted: true } }),
    prisma.$executeRaw`
      UPDATE "Play"
      SET "counted" = ("Play"."msPlayed" >= "Track"."durationMs" * ${ratio}::double precision)
      FROM "Track"
      WHERE "Play"."trackId" = "Track"."id"
        AND "Track"."durationMs" IS NOT NULL
        AND "Track"."durationMs" > 0
    `,
    // Les agrégats ne sont plus valides tant que la reconstruction complète
    // n'a pas réécrit l'état (un crash laisse l'état absent → repli sur `Play`).
    prisma.userStatsState.deleteMany({}),
  ]);

  // Toutes les écoutes sont concernées : on reconstruit les agrégats
  // quotidiens puis on vide le cache de stats, même si la reconstruction
  // échoue partiellement.
  try {
    await refreshAllUserStats();
  } catch (error) {
    // `counted` a changé mais les agrégats n'ont pas pu être reconstruits :
    // on les supprime pour forcer les lectures à repasser par `Play`.
    await dropAllStats().catch(() => undefined);
    throw error;
  } finally {
    clearCache();
  }

  return { reset: reset.count, evaluated };
}
