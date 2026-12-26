import { beforeEach, describe, expect, it, vi } from "vitest";
import { getUserTheme } from "@/lib/themes/service";
import { prisma } from "@/lib/db";
import { getTopGenres } from "@/lib/stats/cached";

vi.mock("@/lib/db", () => ({
  prisma: { user: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) } },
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

beforeEach(() => {
  vi.mocked(getTopGenres).mockClear();
  vi.mocked(prisma.user.updateMany).mockClear();
});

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
    expect(prisma.user.updateMany).toHaveBeenCalledTimes(1);
  });

  it("déduplique deux calculs concurrents et n'écrit qu'une fois", async () => {
    let release!: (
      value: Array<{ genre: string; plays: number; msPlayed: number }>,
    ) => void;
    const pending = new Promise<
      Array<{ genre: string; plays: number; msPlayed: number }>
    >((resolve) => {
      release = resolve;
    });
    vi.mocked(getTopGenres).mockReturnValueOnce(pending as never);
    const concurrent = {
      ...user,
      id: "u2",
      themeConfig: user.themeConfig.replace('"u1"', '"u2"'),
    };

    const first = getUserTheme(concurrent, new Date("2026-12-03T10:00:00Z"));
    const second = getUserTheme(concurrent, new Date("2026-12-03T10:00:00Z"));
    await Promise.resolve();
    release([{ genre: "metal", plays: 1, msPlayed: 1000 }]);

    const [a, b] = await Promise.all([first, second]);
    expect(a?.tokens.accent).toBe("#ff5a5a");
    expect(b?.tokens.accent).toBe("#ff5a5a");
    expect(getTopGenres).toHaveBeenCalledTimes(1);
    expect(prisma.user.updateMany).toHaveBeenCalledTimes(1);
  });
});
