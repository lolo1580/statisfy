import { beforeEach, describe, expect, it, vi } from "vitest";

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    $executeRaw: vi.fn(),
    $transaction: vi.fn(),
    $disconnect: vi.fn(),
    userStatsState: { deleteMany: vi.fn() },
  },
}));

vi.mock("../src/lib/db", () => ({ prisma: prismaMock }));
vi.mock("../src/lib/cache", () => ({ clearCache: vi.fn() }));
vi.mock("../src/lib/stats/daily-store", () => ({
  dropAllStats: vi.fn(),
  refreshAllUserStats: vi.fn(),
}));

import * as cache from "../src/lib/cache";
import * as dailyStore from "../src/lib/stats/daily-store";

beforeEach(() => {
  vi.clearAllMocks();
  vi.resetModules();
  prismaMock.$executeRaw.mockResolvedValueOnce(2).mockResolvedValueOnce(5);
  prismaMock.$transaction.mockImplementation(
    async (fn: (client: unknown) => Promise<unknown>) => fn(prismaMock),
  );
  prismaMock.userStatsState.deleteMany.mockResolvedValue({ count: 1 });
  prismaMock.$disconnect.mockResolvedValue(undefined);
  vi.mocked(dailyStore.refreshAllUserStats).mockResolvedValue(1);
  vi.mocked(dailyStore.dropAllStats).mockResolvedValue(undefined);
});

describe("scripts/normalize-dedup-keys", () => {
  it("invalide l'état des agrégats dans la transaction qui supprime les doublons", async () => {
    await import("../scripts/normalize-dedup-keys");
    await vi.waitFor(() => {
      expect(prismaMock.$disconnect).toHaveBeenCalled();
    });

    expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
    expect(prismaMock.userStatsState.deleteMany).toHaveBeenCalledWith({});
    expect(dailyStore.refreshAllUserStats).toHaveBeenCalledTimes(1);
    expect(cache.clearCache).toHaveBeenCalledTimes(1);
  });
});
