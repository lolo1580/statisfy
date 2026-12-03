import "server-only";

import { prisma } from "../db";
import { logEvent } from "../log";
import { getTopGenres } from "../stats/cached";
import type { CurrentUser } from "../auth/dal";
import { parseThemeConfig, serializeThemeConfig } from "./config";
import {
  needsGenreRefresh,
  pickDominantGenre,
  resolveTheme,
  seasonForDate,
} from "./resolve";
import type { GenreFamily, Season, ThemeConfig, ThemePalette } from "./types";

/** Déduplique les calculs concurrents dans un même processus. */
const genreInflight = new Map<string, Promise<GenreFamily | null>>();

async function computeGenre(
  user: CurrentUser,
  config: ThemeConfig,
  season: Season,
  now: Date,
): Promise<GenreFamily | null> {
  const existing = genreInflight.get(user.id);
  if (existing) return existing;

  const promise = (async () => {
    try {
      const top = await getTopGenres(
        user.id,
        { days: 30 },
        20,
        "time",
        user.timezone,
      );
      const genre = pickDominantGenre(
        top.map((entry) => ({
          genre: entry.genre,
          msPlayed: entry.msPlayed,
        })),
      );
      const next = { ...config, season, genre, computedAt: now.toISOString() };
      await prisma.user.updateMany({
        // Ne pas écraser un choix utilisateur enregistré entre-temps.
        where: { id: user.id, themeConfig: user.themeConfig ?? null },
        data: { themeConfig: serializeThemeConfig(next) },
      });
      return genre;
    } catch (error) {
      await logEvent({
        level: "warn",
        source: "system",
        message: "Échec du calcul du thème automatique",
        userId: user.id,
        meta: {
          error: error instanceof Error ? error.message : String(error),
        },
      }).catch(() => undefined);
      return config.genre;
    } finally {
      genreInflight.delete(user.id);
    }
  })();

  genreInflight.set(user.id, promise);
  return promise;
}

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

  if (
    config.mode !== "season" &&
    !config.frozen &&
    needsGenreRefresh(config, now)
  ) {
    genre = await computeGenre(user, config, season, now);
  }

  return resolveTheme({ ...config, season, genre }, season, genre);
}
