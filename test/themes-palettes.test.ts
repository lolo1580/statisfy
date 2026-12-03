import { describe, expect, it } from "vitest";
import {
  GENRE_ACCENTS,
  GENRE_PALETTES,
  MIX_EXAMPLES,
  SEASON_PALETTES,
  mixPalette,
  paletteById,
} from "@/lib/themes/palettes";
import type { ThemePalette } from "@/lib/themes/types";

function luminance(hex: string): number {
  const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const linear = rgb.map((c) =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

function expectReadable(palette: ThemePalette) {
  expect(
    contrast(palette.tokens.foreground, palette.tokens.background),
  ).toBeGreaterThanOrEqual(4.5);
  expect(
    contrast(palette.tokens.foreground, palette.tokens.surface),
  ).toBeGreaterThanOrEqual(4.5);
  expect(
    contrast(palette.tokens.muted, palette.tokens.background),
  ).toBeGreaterThanOrEqual(4.5);
  expect(
    contrast(palette.tokens.muted, palette.tokens.surface),
  ).toBeGreaterThanOrEqual(4.5);
  expect(
    contrast(palette.tokens.accent, palette.tokens.background),
  ).toBeGreaterThanOrEqual(4.5);
  expect(
    contrast(palette.tokens.accent, palette.tokens.surface),
  ).toBeGreaterThanOrEqual(4.5);
  expect(
    contrast(palette.tokens.accent, palette.tokens.accentSoft),
  ).toBeGreaterThanOrEqual(4.5);
  expect(
    contrast(palette.tokens.onAccent, palette.tokens.accent),
  ).toBeGreaterThanOrEqual(4.5);
}

describe("thèmes : palettes", () => {
  it("expose 4 saisons, 6 genres et 6 exemples mixtes", () => {
    expect(Object.keys(SEASON_PALETTES)).toHaveLength(4);
    expect(Object.keys(GENRE_PALETTES)).toHaveLength(6);
    expect(MIX_EXAMPLES).toHaveLength(6);
  });

  it("mélange le fond de la saison avec l'accent du genre", () => {
    const autumnRock = mixPalette("autumn", "rock");
    expect(autumnRock.tokens.background).toBe(
      SEASON_PALETTES.autumn.tokens.background,
    );
    expect(autumnRock.tokens.accent).toBe(GENRE_ACCENTS.rock.dark.accent);

    const springElectro = mixPalette("spring", "electronic");
    expect(springElectro.tokens.background).toBe(
      SEASON_PALETTES.spring.tokens.background,
    );
    expect(springElectro.tokens.accent).toBe(
      GENRE_ACCENTS.electronic.light.accent,
    );
  });

  it("résout les identifiants de palette et refuse les inconnus", () => {
    expect(paletteById("season:autumn")?.id).toBe("season:autumn");
    expect(paletteById("genre:metal")?.id).toBe("genre:metal");
    expect(paletteById("mix:spring:pop")?.id).toBe("mix:spring:pop");
    expect(paletteById("mix:spring:nope")).toBeNull();
    expect(paletteById("season:constructor")).toBeNull();
    expect(paletteById("genre:toString")).toBeNull();
    expect(paletteById("season:__proto__")).toBeNull();
    expect(paletteById("season:autumn:junk")).toBeNull();
    expect(paletteById("mix:spring:pop:extra")).toBeNull();
  });

  it("respecte les contrastes sur toutes les palettes", () => {
    for (const palette of [
      ...Object.values(SEASON_PALETTES),
      ...Object.values(GENRE_PALETTES),
    ]) {
      expectReadable(palette);
    }
    for (const { season, genre } of MIX_EXAMPLES) {
      expectReadable(mixPalette(season, genre));
    }
    for (const season of Object.keys(SEASON_PALETTES) as Array<
      keyof typeof SEASON_PALETTES
    >) {
      for (const genre of Object.keys(GENRE_PALETTES) as Array<
        keyof typeof GENRE_PALETTES
      >) {
        expectReadable(mixPalette(season, genre));
      }
    }
  });
});
