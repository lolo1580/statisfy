import { describe, expect, it } from "vitest";
import {
  normalizeThemeConfig,
  parseThemeConfig,
  serializeThemeConfig,
} from "@/lib/themes/config";

describe("thèmes : configuration", () => {
  it("désactive le thème automatique par défaut", () => {
    expect(parseThemeConfig(null)).toEqual({
      enabled: false,
      mode: "mix",
      frozen: false,
      paletteId: null,
      genre: null,
      season: null,
      computedAt: null,
    });
  });

  it("normalise les valeurs inconnues et les palettes invalides", () => {
    const config = normalizeThemeConfig({
      enabled: true,
      mode: "inconnu",
      frozen: true,
      paletteId: "mix:spring:nope",
      genre: "rock",
      season: "automne",
      computedAt: "pas-une-date",
    });
    expect(config.mode).toBe("mix");
    expect(config.frozen).toBe(false);
    expect(config.paletteId).toBeNull();
    expect(config.genre).toBe("rock");
    expect(config.season).toBeNull();
    expect(config.computedAt).toBeNull();
  });

  it("accepte une palette connue et sérialise de façon stable", () => {
    const raw = JSON.stringify({
      enabled: true,
      mode: "mix",
      frozen: true,
      paletteId: "mix:autumn:jazz_soul",
      genre: "jazz_soul",
      season: "autumn",
      computedAt: "2026-12-03T10:00:00.000Z",
    });
    const config = parseThemeConfig(raw);
    expect(config.paletteId).toBe("mix:autumn:jazz_soul");
    expect(parseThemeConfig(serializeThemeConfig(config))).toEqual(config);
  });
});
