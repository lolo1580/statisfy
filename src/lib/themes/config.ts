import { paletteById } from "./palettes";
import {
  GENRE_FAMILIES,
  SEASONS,
  THEME_MODES,
  type GenreFamily,
  type Season,
  type ThemeConfig,
  type ThemeMode,
} from "./types";

export type { ThemeConfig } from "./types";

export const DEFAULT_THEME_CONFIG: ThemeConfig = {
  enabled: false,
  mode: "mix",
  frozen: false,
  paletteId: null,
  genre: null,
  season: null,
  computedAt: null,
};

function isMode(value: unknown): value is ThemeMode {
  return (
    typeof value === "string" &&
    (THEME_MODES as readonly string[]).includes(value)
  );
}

function isSeason(value: unknown): value is Season {
  return (
    typeof value === "string" && (SEASONS as readonly string[]).includes(value)
  );
}

function isGenre(value: unknown): value is GenreFamily {
  return (
    typeof value === "string" &&
    (GENRE_FAMILIES as readonly string[]).includes(value)
  );
}

function isoOrNull(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/** Normalise une configuration inconnue, sans jamais lever. */
export function normalizeThemeConfig(input: unknown): ThemeConfig {
  let value = input;
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      return { ...DEFAULT_THEME_CONFIG };
    }
  }
  if (!value || typeof value !== "object") {
    return { ...DEFAULT_THEME_CONFIG };
  }

  const raw = value as Record<string, unknown>;
  const paletteId =
    typeof raw.paletteId === "string" && paletteById(raw.paletteId)
      ? raw.paletteId
      : null;

  return {
    enabled: raw.enabled === true,
    mode: isMode(raw.mode) ? raw.mode : "mix",
    frozen: raw.frozen === true && paletteId !== null,
    paletteId,
    genre: isGenre(raw.genre) ? raw.genre : null,
    season: isSeason(raw.season) ? raw.season : null,
    computedAt: isoOrNull(raw.computedAt),
  };
}

export function parseThemeConfig(raw: string | null | undefined): ThemeConfig {
  return raw ? normalizeThemeConfig(raw) : { ...DEFAULT_THEME_CONFIG };
}

export function serializeThemeConfig(config: ThemeConfig): string {
  return JSON.stringify(normalizeThemeConfig(config));
}
