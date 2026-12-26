import { beforeEach, describe, expect, it, vi } from "vitest";

const { prismaMock } = vi.hoisted(() => {
  const prismaMock = {
    user: { findUnique: vi.fn() },
    userDailyStat: { deleteMany: vi.fn(), findMany: vi.fn() },
    userArtistDailyStat: { deleteMany: vi.fn(), findMany: vi.fn() },
    userTrackDailyStat: { deleteMany: vi.fn(), findMany: vi.fn() },
    userStatsState: {
      findUnique: vi.fn(),
      updateMany: vi.fn(),
      update: vi.fn(),
      upsert: vi.fn(),
      deleteMany: vi.fn(),
    },
    $queryRaw: vi.fn(),
    $executeRaw: vi.fn(),
    $transaction: vi.fn(),
  };
  return { prismaMock };
});

vi.mock("@/lib/db", () => ({ prisma: prismaMock }));

import {
  aggregatesAreFresh,
  beginUserStatsUpdate,
  dropUserStats,
  getStoredArtistDailyStats,
  refreshUserStats,
  refreshUserStatsForRange,
} from "@/lib/stats/daily-store";

beforeEach(() => {
  vi.clearAllMocks();
  prismaMock.user.findUnique.mockResolvedValue({ timezone: "Europe/Paris" });
  prismaMock.userDailyStat.deleteMany.mockResolvedValue({ count: 0 });
  prismaMock.userArtistDailyStat.deleteMany.mockResolvedValue({ count: 0 });
  prismaMock.userTrackDailyStat.deleteMany.mockResolvedValue({ count: 0 });
  prismaMock.userStatsState.findUnique.mockResolvedValue({
    userId: "u1",
    timezone: "Europe/Paris",
    stale: false,
    pendingToken: null,
    computedAt: new Date(),
  });
  prismaMock.userStatsState.updateMany.mockResolvedValue({ count: 1 });
  prismaMock.userStatsState.update.mockResolvedValue({});
  prismaMock.userStatsState.upsert.mockResolvedValue({});
  prismaMock.userStatsState.deleteMany.mockResolvedValue({ count: 0 });
  prismaMock.$executeRaw.mockResolvedValue(1);
  prismaMock.$transaction.mockImplementation(
    async (operations: Promise<unknown>[]) => Promise.all(operations),
  );
});

describe("refreshUserStatsForRange", () => {
  it("ne recalcule que les jours locaux couverts par la plage", async () => {
    prismaMock.$queryRaw.mockResolvedValue([
      { day: "2026-10-27" },
      { day: "2026-10-28" },
    ]);

    await refreshUserStatsForRange(
      "u1",
      new Date("2026-10-27T22:00:00Z"),
      new Date("2026-10-28T22:00:00Z"),
    );

    expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
    for (const table of [
      prismaMock.userDailyStat,
      prismaMock.userArtistDailyStat,
      prismaMock.userTrackDailyStat,
    ]) {
      expect(table.deleteMany).toHaveBeenCalledWith({
        where: { userId: "u1", day: { in: ["2026-10-27", "2026-10-28"] } },
      });
    }
    // 3 tables × (delete + insert)
    expect(prismaMock.$executeRaw).toHaveBeenCalledTimes(3);
    expect(prismaMock.userStatsState.updateMany).toHaveBeenCalledWith({
      where: { userId: "u1", stale: false },
      data: { computedAt: expect.any(Date) },
    });
  });

  it("découpe les grosses plages en lots de 90 jours", async () => {
    const days = Array.from({ length: 100 }, (_, index) => {
      const date = new Date(Date.UTC(2026, 0, 1 + index));
      return { day: date.toISOString().slice(0, 10) };
    });
    prismaMock.$queryRaw.mockResolvedValue(days);

    await refreshUserStatsForRange(
      "u1",
      new Date("2026-01-01T00:00:00Z"),
      new Date("2026-04-11T00:00:00Z"),
    );

    expect(prismaMock.$transaction).toHaveBeenCalledTimes(2);
    expect(prismaMock.userDailyStat.deleteMany).toHaveBeenCalledTimes(2);
    const [first, second] = prismaMock.userDailyStat.deleteMany.mock.calls;
    expect(first[0].where.day.in).toHaveLength(90);
    expect(second[0].where.day.in).toHaveLength(10);
  });

  it("ne fait rien sans jour concerné", async () => {
    prismaMock.$queryRaw.mockResolvedValue([]);

    await refreshUserStatsForRange(
      "u1",
      new Date("2026-10-27T00:00:00Z"),
      new Date("2026-10-28T00:00:00Z"),
    );

    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it("reconstruit tout si l'état est absent", async () => {
    prismaMock.userStatsState.findUnique.mockResolvedValue(null);

    await refreshUserStatsForRange(
      "u1",
      new Date("2026-10-27T00:00:00Z"),
      new Date("2026-10-28T00:00:00Z"),
    );

    expect(prismaMock.$queryRaw).not.toHaveBeenCalled();
    expect(prismaMock.userDailyStat.deleteMany).toHaveBeenCalledWith({
      where: { userId: "u1" },
    });
    expect(prismaMock.userStatsState.upsert).toHaveBeenCalled();
  });

  it("reconstruit tout si le fuseau de l'état diffère", async () => {
    prismaMock.userStatsState.findUnique.mockResolvedValue({
      userId: "u1",
      timezone: "UTC",
      stale: false,
      pendingToken: null,
      computedAt: new Date(),
    });

    await refreshUserStatsForRange(
      "u1",
      new Date("2026-10-27T00:00:00Z"),
      new Date("2026-10-28T00:00:00Z"),
    );

    expect(prismaMock.$queryRaw).not.toHaveBeenCalled();
    expect(prismaMock.userDailyStat.deleteMany).toHaveBeenCalledWith({
      where: { userId: "u1" },
    });
    expect(prismaMock.userStatsState.upsert).toHaveBeenCalled();
  });

  it("reconstruit tout si l'état est stale sans jeton courant", async () => {
    prismaMock.userStatsState.findUnique.mockResolvedValue({
      userId: "u1",
      timezone: "Europe/Paris",
      stale: true,
      pendingToken: null,
      computedAt: new Date(),
    });

    await refreshUserStatsForRange(
      "u1",
      new Date("2026-10-27T00:00:00Z"),
      new Date("2026-10-28T00:00:00Z"),
    );

    expect(prismaMock.$queryRaw).not.toHaveBeenCalled();
    expect(prismaMock.userDailyStat.deleteMany).toHaveBeenCalledWith({
      where: { userId: "u1" },
    });
    expect(prismaMock.userStatsState.upsert).toHaveBeenCalled();
  });

  it("rafraîchit en incrémental si le jeton correspond au claim", async () => {
    prismaMock.userStatsState.findUnique.mockResolvedValue({
      userId: "u1",
      timezone: "Europe/Paris",
      stale: true,
      pendingToken: "tok-1",
      computedAt: new Date(),
    });
    prismaMock.$queryRaw.mockResolvedValue([{ day: "2026-10-27" }]);

    await refreshUserStatsForRange(
      "u1",
      new Date("2026-10-27T00:00:00Z"),
      new Date("2026-10-28T00:00:00Z"),
      "tok-1",
    );

    expect(prismaMock.$queryRaw).toHaveBeenCalled();
    expect(prismaMock.userStatsState.updateMany).toHaveBeenCalledWith({
      where: { userId: "u1", stale: true, pendingToken: "tok-1" },
      data: {
        stale: false,
        pendingToken: null,
        computedAt: expect.any(Date),
      },
    });
    expect(prismaMock.userStatsState.upsert).not.toHaveBeenCalled();
  });

  it("ne marque pas frais si le jeton a été perdu", async () => {
    prismaMock.userStatsState.findUnique.mockResolvedValue({
      userId: "u1",
      timezone: "Europe/Paris",
      stale: true,
      pendingToken: null,
      computedAt: new Date(),
    });

    await refreshUserStatsForRange(
      "u1",
      new Date("2026-10-27T00:00:00Z"),
      new Date("2026-10-28T00:00:00Z"),
      "tok-1",
    );

    expect(prismaMock.$queryRaw).not.toHaveBeenCalled();
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
    expect(prismaMock.userStatsState.updateMany).not.toHaveBeenCalled();
    expect(prismaMock.userStatsState.upsert).not.toHaveBeenCalled();
  });
});

describe("refreshUserStats (complet)", () => {
  it("remplace les trois tables et l'état dans une transaction", async () => {
    await refreshUserStats("u1");

    expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
    expect(prismaMock.userDailyStat.deleteMany).toHaveBeenCalledWith({
      where: { userId: "u1" },
    });
    expect(prismaMock.userArtistDailyStat.deleteMany).toHaveBeenCalledWith({
      where: { userId: "u1" },
    });
    expect(prismaMock.userTrackDailyStat.deleteMany).toHaveBeenCalledWith({
      where: { userId: "u1" },
    });
    expect(prismaMock.$executeRaw).toHaveBeenCalledTimes(3);
    expect(prismaMock.userStatsState.upsert).toHaveBeenCalledWith({
      where: { userId: "u1" },
      create: {
        userId: "u1",
        timezone: "Europe/Paris",
        stale: false,
        pendingToken: null,
        computedAt: expect.any(Date),
      },
      update: {
        timezone: "Europe/Paris",
        stale: false,
        pendingToken: null,
        computedAt: expect.any(Date),
      },
    });
    expect(prismaMock.$transaction.mock.calls[0][0]).toHaveLength(7);
  });
});

describe("aggregatesAreFresh", () => {
  it("renvoie true si l'état est frais dans le même fuseau", async () => {
    await expect(aggregatesAreFresh("u1", "Europe/Paris")).resolves.toBe(true);
  });

  it("renvoie false si l'état est absent", async () => {
    prismaMock.userStatsState.findUnique.mockResolvedValue(null);
    await expect(aggregatesAreFresh("u1", "Europe/Paris")).resolves.toBe(false);
  });

  it("renvoie false si l'état est stale", async () => {
    prismaMock.userStatsState.findUnique.mockResolvedValue({
      userId: "u1",
      timezone: "Europe/Paris",
      stale: true,
      computedAt: new Date(),
    });
    await expect(aggregatesAreFresh("u1", "Europe/Paris")).resolves.toBe(false);
  });

  it("renvoie false si le fuseau diffère", async () => {
    await expect(aggregatesAreFresh("u1", "UTC")).resolves.toBe(false);
  });
});

describe("beginUserStatsUpdate", () => {
  it("retourne un jeton et marque stale si l'état était frais", async () => {
    const token = await beginUserStatsUpdate("u1");
    expect(token).toEqual(expect.any(String));
    expect(prismaMock.userStatsState.updateMany).toHaveBeenCalledTimes(1);
    expect(prismaMock.userStatsState.updateMany).toHaveBeenCalledWith({
      where: {
        userId: "u1",
        timezone: "Europe/Paris",
        stale: false,
        pendingToken: null,
      },
      data: { stale: true, pendingToken: token },
    });
  });

  it("retourne null et force stale sans jeton si l'état n'était pas frais", async () => {
    prismaMock.userStatsState.updateMany
      .mockResolvedValueOnce({ count: 0 })
      .mockResolvedValueOnce({ count: 1 });
    await expect(beginUserStatsUpdate("u1")).resolves.toBeNull();
    expect(prismaMock.userStatsState.updateMany).toHaveBeenCalledTimes(2);
    expect(prismaMock.userStatsState.updateMany).toHaveBeenLastCalledWith({
      where: { userId: "u1" },
      data: { stale: true, pendingToken: null },
    });
  });
});

describe("dropUserStats", () => {
  it("supprime les agrégats et l'état dans une transaction", async () => {
    await dropUserStats("u1");
    expect(prismaMock.userStatsState.deleteMany).toHaveBeenCalledWith({
      where: { userId: "u1" },
    });
    expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
  });
});

describe("getStoredArtistDailyStats", () => {
  it("convertit les BigInt en nombres", async () => {
    prismaMock.userArtistDailyStat.findMany.mockResolvedValue([
      { day: "2026-10-27", plays: 2, msPlayed: BigInt(1_000) },
    ]);

    await expect(getStoredArtistDailyStats("u1", "a1")).resolves.toEqual([
      { day: "2026-10-27", plays: 2, msPlayed: 1_000 },
    ]);
  });
});
