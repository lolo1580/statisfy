import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { settingsStore, getSettingMock, setSettingMock } = vi.hoisted(() => {
  const settingsStore = new Map<string, string>();
  return {
    settingsStore,
    getSettingMock: vi.fn(
      async (key: string) => settingsStore.get(key) ?? null,
    ),
    setSettingMock: vi.fn(async (key: string, value: string) => {
      settingsStore.set(key, value);
    }),
  };
});

vi.mock("@/lib/db", () => ({ prisma: {} }));
vi.mock("@/lib/log", () => ({ logEvent: vi.fn(async () => undefined) }));
vi.mock("@/lib/settings", () => ({
  getSetting: getSettingMock,
  setSetting: setSettingMock,
}));

import {
  buildWebhookRequest,
  getWebhookConfig,
  isWebhookUrl,
  saveWebhookConfig,
  sendWebhook,
  signWebhook,
  type WebhookPayload,
} from "@/lib/webhook";

beforeEach(() => {
  settingsStore.clear();
  getSettingMock.mockClear();
  setSettingMock.mockClear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

const PAYLOAD: WebhookPayload = {
  event: "sync.completed",
  title: "Statisfy — synchronization",
  message: "🎧 12 new play(s) synced from Spotify.",
  timestamp: "2026-10-25T12:00:00.000Z",
  user: { name: "Laurent", email: "laurent@example.com" },
  data: { inserted: 12, total: 40 },
};

describe("isWebhookUrl", () => {
  it("accepte http et https", () => {
    expect(isWebhookUrl("https://example.com/hook")).toBe(true);
    expect(isWebhookUrl("http://192.168.1.10:8123/api/webhook/x")).toBe(true);
  });

  it("refuse les autres schémas et les URLs invalides", () => {
    expect(isWebhookUrl("ftp://example.com/hook")).toBe(false);
    expect(isWebhookUrl("javascript:alert(1)")).toBe(false);
    expect(isWebhookUrl("not a url")).toBe(false);
    expect(isWebhookUrl("")).toBe(false);
  });
});

describe("buildWebhookRequest", () => {
  it("adapte le corps pour Discord", () => {
    const { body, headers } = buildWebhookRequest(
      "https://discord.com/api/webhooks/123/abc",
      PAYLOAD,
    );
    expect(JSON.parse(body)).toEqual({ content: PAYLOAD.message });
    expect(headers["Content-Type"]).toBe("application/json");
    expect(headers["X-Statisfy-Event"]).toBe("sync.completed");
  });

  it("adapte le corps pour ntfy", () => {
    const { body, headers } = buildWebhookRequest(
      "https://ntfy.sh/statisfy",
      PAYLOAD,
    );
    expect(body).toBe(PAYLOAD.message);
    expect(headers.Title).toBe(PAYLOAD.title);
    expect(headers["Content-Type"]).toContain("text/plain");
    expect(headers.Tags).toBe("arrows_counterclockwise");
  });

  it("envoie un JSON générique pour les autres services", () => {
    const { body, headers } = buildWebhookRequest(
      "http://192.168.1.10:8123/api/webhook/statisfy",
      PAYLOAD,
      "secret",
    );
    expect(JSON.parse(body)).toEqual(PAYLOAD);
    expect(headers["Content-Type"]).toBe("application/json");
    expect(headers["X-Statisfy-Signature"]).toBe(signWebhook("secret", body));
  });

  it("n'ajoute pas de signature sans secret", () => {
    const { headers } = buildWebhookRequest(
      "https://example.com/hook",
      PAYLOAD,
    );
    expect(headers["X-Statisfy-Signature"]).toBeUndefined();
  });

  it("tronque les messages Discord trop longs", () => {
    const { body } = buildWebhookRequest(
      "https://discord.com/api/webhooks/123/abc",
      { ...PAYLOAD, message: "x".repeat(5000) },
    );
    expect((JSON.parse(body) as { content: string }).content).toHaveLength(
      2000,
    );
  });
});

describe("signWebhook", () => {
  it("renvoie une signature HMAC-SHA256 stable", () => {
    expect(signWebhook("secret", "{}")).toMatch(/^sha256=[0-9a-f]{64}$/);
    expect(signWebhook("secret", "{}")).toBe(signWebhook("secret", "{}"));
    expect(signWebhook("secret", "{}")).not.toBe(signWebhook("other", "{}"));
  });

  it("renvoie null sans secret", () => {
    expect(signWebhook("", "{}")).toBeNull();
  });
});

describe("stockage chiffré du secret webhook", () => {
  it("chiffre le secret au repos et le déchiffre à la lecture", async () => {
    await saveWebhookConfig({
      url: "https://example.com/hook",
      secret: "s3cret",
    });
    expect(settingsStore.get("webhook_secret")).toMatch(/^v1\./);
    expect(settingsStore.get("webhook_secret")).not.toContain("s3cret");
    await expect(getWebhookConfig()).resolves.toEqual({
      url: "https://example.com/hook",
      secret: "s3cret",
    });
  });

  it("lit un ancien secret en clair (compatibilité)", async () => {
    settingsStore.set("webhook_url", "https://example.com/hook");
    settingsStore.set("webhook_secret", "legacy");
    await expect(getWebhookConfig()).resolves.toEqual({
      url: "https://example.com/hook",
      secret: "legacy",
    });
  });

  it("stocke une chaîne vide pour un secret effacé", async () => {
    await saveWebhookConfig({ url: "https://example.com/hook", secret: "" });
    expect(settingsStore.get("webhook_secret")).toBe("");
    await expect(getWebhookConfig()).resolves.toEqual({
      url: "https://example.com/hook",
      secret: "",
    });
  });
});

describe("sendWebhook — redirections", () => {
  it("ne suit pas les redirections et échoue sur un 302", async () => {
    settingsStore.set("webhook_url", "https://example.com/hook");
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(null, { status: 302 }));
    await expect(
      sendWebhook("test", { title: "t", message: "m" }),
    ).resolves.toBe(false);
    expect(fetchSpy).toHaveBeenCalledWith(
      "https://example.com/hook",
      expect.objectContaining({ redirect: "manual" }),
    );
  });

  it("refuse une cible link-local/métadonnées sans appel réseau", async () => {
    settingsStore.set("webhook_url", "http://169.254.169.254/hook");
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(null, { status: 200 }));
    await expect(
      sendWebhook("test", { title: "t", message: "m" }),
    ).resolves.toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
