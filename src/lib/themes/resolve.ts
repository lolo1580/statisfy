import { dayKey } from "../format";
import {
  GENRE_PALETTES,
  SEASON_PALETTES,
  mixPalette,
  paletteById,
} from "./palettes";
import type { GenreFamily, Season, ThemeConfig, ThemePalette } from "./types";

const GENRE_KEYWORDS: ReadonlyArray<{
  family: GenreFamily;
  words: readonly string[];
}> = [
  {
    family: "jazz_soul",
    words: ["jazz", "soul", "funk", "r&b", "rnb", "blues"],
  },
  {
    family: "electronic",
    words: [
      "electro",
      "house",
      "techno",
      "dance",
      "edm",
      "drum and bass",
      "dnb",
      "synth",
    ],
  },
  {
    family: "ambient",
    words: ["ambient", "classical", "classique", "piano", "instrumental"],
  },
  { family: "pop", words: ["pop"] },
  { family: "rock", words: ["rock", "indie", "grunge", "alternative"] },
  { family: "metal", words: ["metal", "punk", "hardcore"] },
];

function normalize(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

/** Saison calendaire de l'hémisphère nord, dans le fuseau local. */
export function seasonForDate(now: Date, timeZone: string): Season {
  const month = Number(dayKey(now, timeZone).slice(5, 7));
  if (month >= 3 && month <= 5) return "spring";
  if (month >= 6 && month <= 8) return "summer";
  if (month >= 9 && month <= 11) return "autumn";
  return "winter";
}

/** Famille musicale correspondant à un genre Spotify libre. */
export function genreFamilyFor(genre: string): GenreFamily | null {
  const value = normalize(genre);
  for (const { family, words } of GENRE_KEYWORDS) {
    if (words.some((word) => value.includes(word))) return family;
  }
  return null;
}

/** Famille dominante, pondérée par le temps d'écoute. */
export function pickDominantGenre(
  genres: Array<{ genre: string; msPlayed: number }>,
): GenreFamily | null {
  const totals = new Map<GenreFamily, number>();
  for (const entry of genres) {
    const family = genreFamilyFor(entry.genre);
    if (!family) continue;
    totals.set(family, (totals.get(family) ?? 0) + entry.msPlayed);
  }
  let best: GenreFamily | null = null;
  let bestMs = -1;
  for (const [family, ms] of totals) {
    if (ms > bestMs) {
      best = family;
      bestMs = ms;
    }
  }
  return best;
}

/** Applique le mode et le gel éventuel. */
export function resolveTheme(
  config: ThemeConfig,
  season: Season,
  genre: GenreFamily | null,
): ThemePalette | null {
  if (!config.enabled) return null;

  if (config.frozen && config.paletteId) {
    const frozen = paletteById(config.paletteId);
    if (frozen) return frozen;
  }

  if (config.mode === "genre") {
    return genre ? GENRE_PALETTES[genre] : SEASON_PALETTES[season];
  }
  if (config.mode === "mix") {
    return genre ? mixPalette(season, genre) : SEASON_PALETTES[season];
  }
  return SEASON_PALETTES[season];
}

const GENRE_REFRESH_MS = 7 * 24 * 60 * 60 * 1000;

/** Vrai si la famille musicale doit être recalculée. */
export function needsGenreRefresh(config: ThemeConfig, now: Date): boolean {
  if (!config.computedAt) return true;
  const computed = new Date(config.computedAt).getTime();
  if (!Number.isFinite(computed)) return true;
  return now.getTime() - computed > GENRE_REFRESH_MS;
}
