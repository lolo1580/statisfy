import { describe, expect, it } from "vitest";
import {
  genreFamilyFor,
  needsGenreRefresh,
  pickDominantGenre,
  resolveTheme,
  seasonForDate,
} from "@/lib/themes/resolve";
import type { ThemeConfig } from "@/lib/themes/types";

const base: ThemeConfig = {
  enabled: true,
  mode: "season",
  frozen: false,
  paletteId: null,
  genre: null,
  season: null,
  computedAt: null,
};

describe("thèmes : résolution", () => {
  it("calcule les saisons dans le fuseau local", () => {
    expect(
      seasonForDate(new Date("2026-03-01T12:00:00Z"), "Europe/Paris"),
    ).toBe("spring");
    expect(
      seasonForDate(new Date("2026-06-01T12:00:00Z"), "Europe/Paris"),
    ).toBe("summer");
    expect(
      seasonForDate(new Date("2026-09-01T12:00:00Z"), "Europe/Paris"),
    ).toBe("autumn");
    expect(
      seasonForDate(new Date("2026-12-01T12:00:00Z"), "Europe/Paris"),
    ).toBe("winter");
  });

  it("mappe les genres, accents et casse compris", () => {
    expect(genreFamilyFor("Jazz Fusion")).toBe("jazz_soul");
    expect(genreFamilyFor("ÉLECTRO")).toBe("electronic");
    expect(genreFamilyFor("classical piano")).toBe("ambient");
    expect(genreFamilyFor("indie rock")).toBe("rock");
    expect(genreFamilyFor("death metal")).toBe("metal");
    expect(genreFamilyFor("inconnu")).toBeNull();
  });

  it("choisit la famille dominante par temps d'écoute", () => {
    expect(
      pickDominantGenre([
        { genre: "jazz", msPlayed: 1000 },
        { genre: "soul", msPlayed: 2000 },
        { genre: "techno", msPlayed: 500 },
      ]),
    ).toBe("jazz_soul");
    expect(pickDominantGenre([])).toBeNull();
  });

  it("applique les trois modes et le mode figé", () => {
    expect(resolveTheme(base, "autumn", null)?.id).toBe("season:autumn");
    expect(resolveTheme({ ...base, mode: "genre" }, "autumn", "rock")?.id).toBe(
      "genre:rock",
    );
    expect(resolveTheme({ ...base, mode: "mix" }, "spring", "pop")?.id).toBe(
      "mix:spring:pop",
    );
    expect(
      resolveTheme(
        { ...base, frozen: true, paletteId: "mix:winter:metal" },
        "spring",
        "pop",
      )?.id,
    ).toBe("mix:winter:metal");
    expect(
      resolveTheme({ ...base, enabled: false }, "autumn", null),
    ).toBeNull();
  });

  it("considère le cache genre périmé après 7 jours", () => {
    expect(
      needsGenreRefresh(
        { ...base, computedAt: null },
        new Date("2026-12-03T00:00:00Z"),
      ),
    ).toBe(true);
    expect(
      needsGenreRefresh(
        { ...base, computedAt: "2026-12-01T00:00:00Z" },
        new Date("2026-12-03T00:00:00Z"),
      ),
    ).toBe(false);
    expect(
      needsGenreRefresh(
        { ...base, computedAt: "2026-11-01T00:00:00Z" },
        new Date("2026-12-03T00:00:00Z"),
      ),
    ).toBe(true);
  });
});
