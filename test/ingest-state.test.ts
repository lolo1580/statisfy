import { beforeEach, describe, expect, it, vi } from "vitest";

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    artist: {
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    album: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
    },
    track: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
    },
    externalRef: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      upsert: vi.fn(),
    },
    play: {
      findMany: vi.fn(),
      createMany: vi.fn(),
      create: vi.fn(),
    },
  },
}));

vi.mock("@/lib/db", () => ({ prisma: prismaMock }));
vi.mock("@/lib/settings", () => ({
  getMinListenRatio: vi.fn().mockResolvedValue(0.75),
}));
vi.mock("@/lib/stats/daily-store", () => ({
  beginUserStatsUpdate: vi.fn(),
  refreshUserStats: vi.fn(),
  refreshUserStatsForRange: vi.fn(),
  dropUserStats: vi.fn(),
}));
vi.mock("@/lib/stats/cached", () => ({
  invalidateUserStats: vi.fn(),
}));
vi.mock("@/lib/lock", () => ({
  withLock: vi.fn(async (_key: string, fn: () => Promise<unknown>) => fn()),
  LockBusyError: class LockBusyError extends Error {
    readonly code = "LOCK_BUSY";
  },
}));

import { ingestPlays } from "@/lib/sync/ingest";
import * as dailyStore from "@/lib/stats/daily-store";
import * as cached from "@/lib/stats/cached";
import * as lock from "@/lib/lock";

const play = {
  provider: "import" as const,
  trackName: "Song",
  artistName: "Artist",
  playedAt: new Date("2026-12-01T10:00:00Z"),
  msPlayed: 200_000,
};

beforeEach(() => {
  vi.clearAllMocks();
  prismaMock.artist.findUnique.mockResolvedValue({
    id: "a1",
    genres: null,
    imageUrl: null,
  });
  prismaMock.album.findMany.mockResolvedValue([]);
  prismaMock.track.findMany.mockResolvedValue([]);
  prismaMock.track.findFirst.mockResolvedValue({
    id: "t1",
    durationMs: 200_000,
  });
  prismaMock.externalRef.findMany.mockResolvedValue([]);
  prismaMock.play.findMany.mockResolvedValue([]);
  prismaMock.play.createMany.mockResolvedValue({ count: 1 });
  vi.mocked(dailyStore.beginUserStatsUpdate).mockResolvedValue("tok-1");
  vi.mocked(dailyStore.refreshUserStats).mockResolvedValue(undefined);
  vi.mocked(dailyStore.refreshUserStatsForRange).mockResolvedValue(undefined);
  vi.mocked(dailyStore.dropUserStats).mockResolvedValue(undefined);
});

describe("ingestPlays — invalidation des agrégats", () => {
  it("marque l'état stale avant d'insérer puis rafraîchit la plage", async () => {
    const order: string[] = [];
    vi.mocked(dailyStore.beginUserStatsUpdate).mockImplementation(async () => {
      order.push("begin");
      return "tok-1";
    });
    prismaMock.play.createMany.mockImplementation(async () => {
      order.push("createMany");
      return { count: 1 };
    });
    vi.mocked(dailyStore.refreshUserStatsForRange).mockImplementation(
      async () => {
        order.push("range");
      },
    );

    const result = await ingestPlays("u1", [play]);

    expect(result.inserted).toBe(1);
    expect(order).toEqual(["begin", "createMany", "range"]);
    expect(dailyStore.beginUserStatsUpdate).toHaveBeenCalledWith("u1");
    expect(lock.withLock).toHaveBeenCalledWith(
      "stats:u1",
      expect.any(Function),
    );
    expect(dailyStore.refreshUserStatsForRange).toHaveBeenCalledWith(
      "u1",
      play.playedAt,
      new Date(play.playedAt.getTime() + 1),
      "tok-1",
    );
    expect(dailyStore.refreshUserStats).not.toHaveBeenCalled();
    expect(cached.invalidateUserStats).toHaveBeenCalledWith("u1");
  });

  it("reconstruit tout si l'état n'était pas frais", async () => {
    vi.mocked(dailyStore.beginUserStatsUpdate).mockResolvedValue(null);

    await ingestPlays("u1", [play]);

    expect(dailyStore.refreshUserStats).toHaveBeenCalledWith("u1");
    expect(dailyStore.refreshUserStatsForRange).not.toHaveBeenCalled();
  });

  it("laisse l'état stale si l'insertion échoue avant le rafraîchissement", async () => {
    prismaMock.play.createMany.mockRejectedValue(new Error("db down"));

    await expect(ingestPlays("u1", [play])).rejects.toThrow("db down");

    expect(dailyStore.beginUserStatsUpdate).toHaveBeenCalledWith("u1");
    expect(dailyStore.refreshUserStats).not.toHaveBeenCalled();
    expect(dailyStore.refreshUserStatsForRange).not.toHaveBeenCalled();
    expect(cached.invalidateUserStats).toHaveBeenCalledWith("u1");
  });
});
