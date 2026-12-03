import type {
  GenreFamily,
  Season,
  ThemeAccent,
  ThemePalette,
  ThemeTokens,
} from "./types";

const season = (
  id: string,
  mode: "light" | "dark",
  tokens: ThemeTokens,
): ThemePalette => ({ id: `season:${id}`, mode, tokens });

const accent = (
  value: string,
  soft: string,
  on: string,
  chart: readonly [string, string, string, string],
): ThemeAccent => ({
  accent: value,
  accentSoft: soft,
  onAccent: on,
  chart,
});

export const SEASON_PALETTES: Record<Season, ThemePalette> = {
  spring: season("spring", "light", {
    background: "#f7f2e8",
    surface: "#fffdf8",
    surface2: "#efe7d9",
    border: "#e4dacb",
    foreground: "#26312b",
    muted: "#5c6a60",
    accent: "#2c744b",
    accentSoft: "#e3f4ea",
    onAccent: "#ffffff",
    chart: ["#2c744b", "#b23a5b", "#3e6f9e", "#9a5a24"],
  }),
  summer: season("summer", "dark", {
    background: "#061b1b",
    surface: "#0b2b29",
    surface2: "#0e3834",
    border: "#1f4a44",
    foreground: "#eafff9",
    muted: "#84bdb1",
    accent: "#2ee6c5",
    accentSoft: "#0d4a42",
    onAccent: "#04110c",
    chart: ["#2ee6c5", "#b6ff6b", "#7c8cff", "#ffb38a"],
  }),
  autumn: season("autumn", "dark", {
    background: "#1b1210",
    surface: "#2a1c17",
    surface2: "#33231c",
    border: "#4b2e21",
    foreground: "#f8eee6",
    muted: "#b99c8a",
    accent: "#e8a45c",
    accentSoft: "#3a2418",
    onAccent: "#1b1210",
    chart: ["#e8a45c", "#c97a4a", "#8a4f2d", "#f3c38b"],
  }),
  winter: season("winter", "dark", {
    background: "#0a1420",
    surface: "#122134",
    surface2: "#172b42",
    border: "#29405c",
    foreground: "#edf6ff",
    muted: "#8eabc7",
    accent: "#9fc9ff",
    accentSoft: "#132a44",
    onAccent: "#07101a",
    chart: ["#9fc9ff", "#6d9bd1", "#c9b8ff", "#e8f4ff"],
  }),
};

export const GENRE_ACCENTS: Record<
  GenreFamily,
  { dark: ThemeAccent; light: ThemeAccent }
> = {
  jazz_soul: {
    dark: accent("#e8a45c", "#3a2418", "#1b1210", [
      "#e8a45c",
      "#c97a4a",
      "#8a4f2d",
      "#f3c38b",
    ]),
    light: accent("#9a5a24", "#f9ece2", "#ffffff", [
      "#9a5a24",
      "#b06a34",
      "#7a431c",
      "#c78a55",
    ]),
  },
  electronic: {
    dark: accent("#2ee6c5", "#062f2a", "#04110c", [
      "#2ee6c5",
      "#19a88f",
      "#b6ff6b",
      "#7c8cff",
    ]),
    light: accent("#05705f", "#d9fbf4", "#ffffff", [
      "#05705f",
      "#0f8f7a",
      "#3d6f5c",
      "#355c9e",
    ]),
  },
  ambient: {
    dark: accent("#9fc9ff", "#132a44", "#07101a", [
      "#9fc9ff",
      "#6d9bd1",
      "#c9b8ff",
      "#e8f4ff",
    ]),
    light: accent("#3a6a96", "#e2eef9", "#ffffff", [
      "#3a6a96",
      "#5b86ad",
      "#6d5ce7",
      "#7a8fa6",
    ]),
  },
  pop: {
    dark: accent("#ff8fb1", "#3a1f2a", "#1a0d13", [
      "#ff8fb1",
      "#ffb38a",
      "#7cc997",
      "#b68cff",
    ]),
    light: accent("#b23a5b", "#fbe2ea", "#ffffff", [
      "#b23a5b",
      "#c05a73",
      "#3d9b67",
      "#6d5ce7",
    ]),
  },
  rock: {
    dark: accent("#ff7a45", "#3a1b12", "#1a0d08", [
      "#ff7a45",
      "#d95a32",
      "#9fb0bd",
      "#f2c14e",
    ]),
    light: accent("#b5441f", "#fbece5", "#ffffff", [
      "#b5441f",
      "#9a3a1c",
      "#55656f",
      "#8a6a1f",
    ]),
  },
  metal: {
    dark: accent("#ff5a5a", "#320b10", "#1a0608", [
      "#ef4444",
      "#b91c1c",
      "#e5e7eb",
      "#7c3aed",
    ]),
    light: accent("#a51b1b", "#f5dada", "#ffffff", [
      "#a51b1b",
      "#7f1d1d",
      "#4b5563",
      "#6d28d9",
    ]),
  },
};

const GENRE_BASE: Omit<
  ThemeTokens,
  "accent" | "accentSoft" | "onAccent" | "chart"
> = {
  background: "#0b1210",
  surface: "#111c18",
  surface2: "#16241e",
  border: "#243a30",
  foreground: "#e9f5ef",
  muted: "#8da89c",
};

function genrePalette(id: GenreFamily): ThemePalette {
  return {
    id: `genre:${id}`,
    mode: "dark",
    tokens: {
      ...GENRE_BASE,
      ...GENRE_ACCENTS[id].dark,
    },
  };
}

export const GENRE_PALETTES: Record<GenreFamily, ThemePalette> = {
  jazz_soul: genrePalette("jazz_soul"),
  electronic: genrePalette("electronic"),
  ambient: genrePalette("ambient"),
  pop: genrePalette("pop"),
  rock: genrePalette("rock"),
  metal: genrePalette("metal"),
};

export const MIX_EXAMPLES: ReadonlyArray<{
  season: Season;
  genre: GenreFamily;
}> = [
  { season: "autumn", genre: "jazz_soul" },
  { season: "summer", genre: "electronic" },
  { season: "winter", genre: "ambient" },
  { season: "spring", genre: "pop" },
  { season: "autumn", genre: "rock" },
  { season: "winter", genre: "metal" },
];

export function mixPalette(season: Season, genre: GenreFamily): ThemePalette {
  const base = SEASON_PALETTES[season];
  const accent = GENRE_ACCENTS[genre][season === "spring" ? "light" : "dark"];
  return {
    id: `mix:${season}:${genre}`,
    mode: base.mode,
    tokens: {
      ...base.tokens,
      ...accent,
    },
  };
}

export const SEASON_OPTIONS: ReadonlyArray<{
  id: Season;
  palette: ThemePalette;
  labelKey: string;
}> = [
  {
    id: "spring",
    palette: SEASON_PALETTES.spring,
    labelKey: "studio.season.spring",
  },
  {
    id: "summer",
    palette: SEASON_PALETTES.summer,
    labelKey: "studio.season.summer",
  },
  {
    id: "autumn",
    palette: SEASON_PALETTES.autumn,
    labelKey: "studio.season.autumn",
  },
  {
    id: "winter",
    palette: SEASON_PALETTES.winter,
    labelKey: "studio.season.winter",
  },
];

export const GENRE_OPTIONS: ReadonlyArray<{
  id: GenreFamily;
  palette: ThemePalette;
  labelKey: string;
}> = [
  {
    id: "jazz_soul",
    palette: GENRE_PALETTES.jazz_soul,
    labelKey: "studio.genre.jazz_soul",
  },
  {
    id: "electronic",
    palette: GENRE_PALETTES.electronic,
    labelKey: "studio.genre.electronic",
  },
  {
    id: "ambient",
    palette: GENRE_PALETTES.ambient,
    labelKey: "studio.genre.ambient",
  },
  { id: "pop", palette: GENRE_PALETTES.pop, labelKey: "studio.genre.pop" },
  { id: "rock", palette: GENRE_PALETTES.rock, labelKey: "studio.genre.rock" },
  {
    id: "metal",
    palette: GENRE_PALETTES.metal,
    labelKey: "studio.genre.metal",
  },
];

export function paletteById(id: string): ThemePalette | null {
  const parts = id.split(":");
  const [kind, first, second] = parts;
  if (parts.length === 2 && kind === "season" && first) {
    return Object.hasOwn(SEASON_PALETTES, first)
      ? SEASON_PALETTES[first as Season]
      : null;
  }
  if (parts.length === 2 && kind === "genre" && first) {
    return Object.hasOwn(GENRE_PALETTES, first)
      ? GENRE_PALETTES[first as GenreFamily]
      : null;
  }
  if (parts.length === 3 && kind === "mix" && first && second) {
    if (
      !Object.hasOwn(SEASON_PALETTES, first) ||
      !Object.hasOwn(GENRE_PALETTES, second)
    ) {
      return null;
    }
    return mixPalette(first as Season, second as GenreFamily);
  }
  return null;
}
