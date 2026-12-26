import { beforeEach, describe, expect, it, vi } from "vitest";

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    user: { update: vi.fn() },
    userStatsState: { updateMany: vi.fn() },
    $transaction: vi.fn(),
  },
}));

vi.mock("@/lib/db", () => ({ prisma: prismaMock }));
vi.mock("@/lib/auth/dal", () => ({
  getCurrentUser: vi.fn(),
  getAdminUser: vi.fn(),
}));
vi.mock("@/i18n/server", () => ({
  getI18n: vi.fn(async () => ({ t: (key: string) => key })),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/stats/daily-store", () => ({
  refreshUserStats: vi.fn(),
  dropUserStats: vi.fn(),
}));
vi.mock("@/lib/stats/cached", () => ({
  invalidateUserStats: vi.fn(),
}));
vi.mock("@/lib/log", () => ({
  logEvent: vi.fn(async () => undefined),
  errorMessage: (error: unknown) =>
    error instanceof Error ? error.message : String(error),
}));

import { updateTimezone } from "@/lib/actions/connections";
import * as dal from "@/lib/auth/dal";
import * as dailyStore from "@/lib/stats/daily-store";
import * as cached from "@/lib/stats/cached";
import * as log from "@/lib/log";

function formData(timezone: string): FormData {
  const data = new FormData();
  data.set("timezone", timezone);
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(dal.getCurrentUser).mockResolvedValue({ id: "u1" } as never);
  prismaMock.user.update.mockResolvedValue({});
  prismaMock.userStatsState.updateMany.mockResolvedValue({ count: 1 });
  prismaMock.$transaction.mockImplementation(
    async (operations: Promise<unknown>[]) => Promise.all(operations),
  );
  vi.mocked(dailyStore.refreshUserStats).mockResolvedValue(undefined);
  vi.mocked(dailyStore.dropUserStats).mockResolvedValue(undefined);
});

describe("updateTimezone", () => {
  it("change le fuseau et marque les agrégats stale dans la même transaction", async () => {
    const result = await updateTimezone(formData("Europe/Paris"));

    expect(result).toMatchObject({ ok: true });
    expect(prismaMock.user.update).toHaveBeenCalledWith({
      where: { id: "u1" },
      data: { timezone: "Europe/Paris" },
    });
    expect(prismaMock.userStatsState.updateMany).toHaveBeenCalledWith({
      where: { userId: "u1" },
      data: { stale: true },
    });
    expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
    expect(prismaMock.$transaction.mock.calls[0][0]).toHaveLength(2);
    expect(dailyStore.refreshUserStats).toHaveBeenCalledWith("u1");
    expect(cached.invalidateUserStats).toHaveBeenCalledWith("u1");
  });

  it("supprime les agrégats si la reconstruction échoue", async () => {
    vi.mocked(dailyStore.refreshUserStats).mockRejectedValue(new Error("boom"));

    const result = await updateTimezone(formData("Europe/Paris"));

    expect(result).toEqual({ error: "err.actionFailed" });
    expect(dailyStore.dropUserStats).toHaveBeenCalledWith("u1");
    expect(cached.invalidateUserStats).toHaveBeenCalledWith("u1");
    expect(log.logEvent).toHaveBeenCalled();
  });
});
