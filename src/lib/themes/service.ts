import "server-only";

import { prisma } from "../db";
import { getTopGenres } from "../stats/cached";
import type { CurrentUser } from "../auth/dal";
import { parseThemeConfig, serializeThemeConfig } from "./config";
import {
  needsGenreRefresh,
  pickDominantGenre,
  resolveTheme,
  seasonForDate,
} from "./resolve";
import type { GenreFamily, ThemePalette } from "./types";

/**
 * Palette automatique du compte. Le genre est recalculé au plus une fois par
 * semaine et persisté dans `User.themeConfig` ; une erreur de calcul conserve
 * le dernier genre connu et ne bloque jamais le rendu.
 */
export async function getUserTheme(
  user: CurrentUser,
  now = new Date(),
): Promise<ThemePalette | null> {
  const config = parseThemeConfig(user.themeConfig);
  if (!config.enabled) return null;

  const season = seasonForDate(now, user.timezone);
  let genre = config.genre;
  let next = { ...config, season };

  if (
    config.mode !== "season" &&
    !config.frozen &&
    needsGenreRefresh(config, now)
  ) {
    try {
      const top = await getTopGenres(
        user.id,
        { days: 30 },
        20,
        "time",
        user.timezone,
      );
      genre = pickDominantGenre(
        top.map((entry) => ({
          genre: entry.genre,
          msPlayed: entry.msPlayed,
        })),
      );
      next = { ...next, genre, computedAt: now.toISOString() };
      await prisma.user
        .update({
          where: { id: user.id },
          data: { themeConfig: serializeThemeConfig(next) },
        })
        .catch(() => undefined);
    } catch {
      // On garde le dernier genre calculé, ou la saison en repli.
    }
  }

  return resolveTheme({ ...next, genre }, season, genre as GenreFamily | null);
}
