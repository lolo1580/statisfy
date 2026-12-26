import { beforeEach, describe, expect, it, vi } from "vitest";

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    play: { updateMany: vi.fn() },
    userStatsState: { deleteMany: vi.fn() },
    $executeRaw: vi.fn(),
    $transaction: vi.fn(),
  },
}));

vi.mock("@/lib/db", () => ({ prisma: prismaMock }));
vi.mock("@/lib/stats/daily-store", () => ({
  dropAllStats: vi.fn(),
  refreshAllUserStats: vi.fn(),
}));
vi.mock("@/lib/cache", () => ({ clearCache: vi.fn() }));

import { recountPlays } from "@/lib/sync/recount";
import * as dailyStore from "@/lib/stats/daily-store";
import * as cache from "@/lib/cache";

beforeEach(() => {
  vi.clearAllMocks();
  prismaMock.play.updateMany.mockResolvedValue({ count: 10 });
  prismaMock.$executeRaw.mockResolvedValue(5);
  prismaMock.userStatsState.deleteMany.mockResolvedValue({ count: 0 });
  prismaMock.$transaction.mockImplementation(
    async (operations: Promise<unknown>[]) => Promise.all(operations),
  );
  vi.mocked(dailyStore.refreshAllUserStats).mockResolvedValue(1);
  vi.mocked(dailyStore.dropAllStats).mockResolvedValue(undefined);
});

describe("recountPlays", () => {
  it("efface l'état des agrégats dans la transaction puis reconstruit", async () => {
    const result = await recountPlays(0.75);

    expect(prismaMock.userStatsState.deleteMany).toHaveBeenCalledWith({});
    expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
    expect(prismaMock.$transaction.mock.calls[0][0]).toHaveLength(3);
    expect(dailyStore.refreshAllUserStats).toHaveBeenCalledTimes(1);
    expect(cache.clearCache).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ reset: 10, evaluated: 5 });
  });

  it("supprime tous les agrégats si la reconstruction échoue", async () => {
    vi.mocked(dailyStore.refreshAllUserStats).mockRejectedValue(
      new Error("boom"),
    );

    await expect(recountPlays(0.75)).rejects.toThrow("boom");

    expect(dailyStore.dropAllStats).toHaveBeenCalledTimes(1);
    expect(cache.clearCache).toHaveBeenCalledTimes(1);
  });
});
