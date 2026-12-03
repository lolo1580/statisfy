import { describe, expect, it, vi } from "vitest";
import { getUserTheme } from "@/lib/themes/service";
import { prisma } from "@/lib/db";
import { getTopGenres } from "@/lib/stats/cached";

vi.mock("@/lib/db", () => ({
  prisma: { user: { update: vi.fn().mockResolvedValue({}) } },
}));
vi.mock("@/lib/stats/cached", () => ({
  getTopGenres: vi.fn().mockResolvedValue([
    { genre: "jazz", plays: 10, msPlayed: 1000 },
    { genre: "techno", plays: 5, msPlayed: 500 },
  ]),
}));

const user = {
  id: "u1",
  email: "u@example.com",
  name: "User",
  timezone: "Europe/Paris",
  locale: "fr",
  emailVerifiedAt: new Date(),
  emailNotifications: true,
  isAdmin: false,
  dashboardConfig: null,
  historyConfig: null,
  themeConfig: JSON.stringify({
    enabled: true,
    mode: "mix",
    frozen: false,
    paletteId: null,
    genre: null,
    season: null,
    computedAt: null,
  }),
};

describe("thèmes : service", () => {
  it("calcule la famille et persiste le résultat hebdomadaire", async () => {
    const palette = await getUserTheme(user, new Date("2026-12-03T10:00:00Z"));
    expect(palette?.tokens.accent).toBe("#e8a45c");
    expect(getTopGenres).toHaveBeenCalledWith(
      "u1",
      { days: 30 },
      20,
      "time",
      "Europe/Paris",
    );
    expect(prisma.user.update).toHaveBeenCalled();
  });
});
