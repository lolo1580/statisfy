import { beforeEach, describe, expect, it, vi } from "vitest";

const { redirectMock, prismaMock, readSessionMock } = vi.hoisted(() => ({
  redirectMock: vi.fn(),
  prismaMock: { user: { findUnique: vi.fn() } },
  readSessionMock: vi.fn(),
}));

vi.mock("react", () => ({ cache: <T>(fn: T) => fn }));
vi.mock("next/navigation", () => ({ redirect: redirectMock }));
vi.mock("@/lib/db", () => ({ prisma: prismaMock }));
vi.mock("@/lib/auth/session", () => ({ readSession: readSessionMock }));

import { requireAdmin } from "@/lib/auth/dal";

const admin = {
  id: "u1",
  email: "admin@example.com",
  name: "Admin",
  timezone: "UTC",
  locale: "en",
  emailVerifiedAt: new Date(),
  emailNotifications: true,
  dashboardConfig: null,
  historyConfig: null,
  themeConfig: null,
  isAdmin: true,
};

beforeEach(() => {
  vi.clearAllMocks();
  readSessionMock.mockResolvedValue({ uid: "u1", sid: "s1" });
  redirectMock.mockImplementation((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  });
});

describe("requireAdmin", () => {
  it("renvoie l'utilisateur quand il est administrateur", async () => {
    prismaMock.user.findUnique.mockResolvedValue(admin);
    await expect(requireAdmin()).resolves.toEqual(admin);
    expect(redirectMock).not.toHaveBeenCalled();
  });

  it("redirige vers le tableau de bord pour un compte non admin", async () => {
    prismaMock.user.findUnique.mockResolvedValue({ ...admin, isAdmin: false });
    await expect(requireAdmin()).rejects.toThrow("REDIRECT:/dashboard");
    expect(redirectMock).toHaveBeenCalledWith("/dashboard");
  });
});
