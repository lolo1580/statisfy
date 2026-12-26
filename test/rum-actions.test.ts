import { beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentUserMock, setSettingMock } = vi.hoisted(() => ({
  getCurrentUserMock: vi.fn(),
  setSettingMock: vi.fn(async () => undefined),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth/dal", () => ({ getCurrentUser: getCurrentUserMock }));
vi.mock("@/i18n/server", () => ({
  getI18n: vi.fn(async () => ({ t: (key: string) => key })),
}));
vi.mock("@/lib/crypto", () => ({ encryptJson: vi.fn(() => "v1.chiffre") }));
vi.mock("@/lib/settings", () => ({ setSetting: setSettingMock }));
vi.mock("@/lib/rum", () => ({
  clampSampleRate: (value: number) => value,
  getRumSettings: vi.fn(async () => ({ token: "tok" })),
  invalidateRumConfigCache: vi.fn(),
  isRumForcedOffByEnv: () => false,
  normalizeOrganization: (value: string) => value || "default",
  SETTING_RUM_CONFIG: "rum_config",
}));

import { saveRumSettings } from "@/lib/actions/rum";

function form(url: string): FormData {
  const data = new FormData();
  data.set("url", url);
  data.set("token", "tok");
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  getCurrentUserMock.mockResolvedValue({ id: "admin", isAdmin: true });
});

describe("saveRumSettings — garde réseau", () => {
  it("refuse une URL link-local/métadonnées", async () => {
    const result = await saveRumSettings(undefined, form("169.254.169.254"));
    expect(result).toEqual({ error: "admin.rumInvalidUrl" });
    expect(setSettingMock).not.toHaveBeenCalled();
  });

  it("accepte une URL LAN/loopback", async () => {
    const result = await saveRumSettings(
      undefined,
      form("http://127.0.0.1:5080/obs"),
    );
    expect(result).toMatchObject({ ok: true });
    expect(setSettingMock).toHaveBeenCalled();
  });
});
