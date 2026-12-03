export const THEME_MODES = ["season", "genre", "mix"] as const;
export type ThemeMode = (typeof THEME_MODES)[number];

export const SEASONS = ["spring", "summer", "autumn", "winter"] as const;
export type Season = (typeof SEASONS)[number];

export const GENRE_FAMILIES = [
  "jazz_soul",
  "electronic",
  "ambient",
  "pop",
  "rock",
  "metal",
] as const;
export type GenreFamily = (typeof GENRE_FAMILIES)[number];

export type ThemeTokens = {
  background: string;
  surface: string;
  surface2: string;
  border: string;
  foreground: string;
  muted: string;
  accent: string;
  accentSoft: string;
  onAccent: string;
  chart: readonly [string, string, string, string];
};

export type ThemeAccent = Pick<
  ThemeTokens,
  "accent" | "accentSoft" | "onAccent" | "chart"
>;

export type ThemePalette = {
  id: string;
  mode: "light" | "dark";
  tokens: ThemeTokens;
};

export type ThemeConfig = {
  enabled: boolean;
  mode: ThemeMode;
  frozen: boolean;
  /** Palette figée ou choisie manuellement, ex. "mix:autumn:jazz_soul". */
  paletteId: string | null;
  /** Dernière famille calculée, pour éviter une requête hebdomadaire. */
  genre: GenreFamily | null;
  /** Dernière saison calculée. */
  season: Season | null;
  /** Date ISO du dernier calcul automatique. */
  computedAt: string | null;
};
