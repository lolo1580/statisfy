import { afterEach, describe, expect, it } from "vitest";
import {
  normalizeIp,
  pickClientIp,
  trustProxyHeaders,
} from "@/lib/client-ip";

afterEach(() => {
  delete process.env.TRUST_PROXY_HEADERS;
});

describe("normalizeIp", () => {
  it("accepte IPv4 et IPv6", () => {
    expect(normalizeIp("1.2.3.4")).toBe("1.2.3.4");
    expect(normalizeIp("2001:db8::1")).toBe("2001:db8::1");
    expect(normalizeIp(" ::1 ")).toBe("::1");
  });

  it("tolère un port IPv4 et ignore le reste", () => {
    expect(normalizeIp("1.2.3.4:5678")).toBe("1.2.3.4");
  });

  it("rejette les valeurs non-IP", () => {
    expect(normalizeIp("not-an-ip")).toBeNull();
    expect(normalizeIp("")).toBeNull();
    expect(normalizeIp(null)).toBeNull();
    expect(normalizeIp("999.999.999.999")).toBeNull();
  });
});

describe("pickClientIp", () => {
  it("retient le dernier saut de X-Forwarded-For quand le proxy est fiable", () => {
    expect(pickClientIp("203.0.113.1, 10.0.0.1", null, true)).toBe(
      "10.0.0.1",
    );
  });

  it("ignore les sauts forgés non-IP en tête", () => {
    expect(pickClientIp("evil, 1.2.3.4", null, true)).toBe("1.2.3.4");
  });

  it("ne retombe pas sur un saut antérieur si le dernier est invalide", () => {
    // Dernier saut non-IP : on ne doit PAS récupérer 1.1.1.1 (potentiellement forgé).
    expect(pickClientIp("1.1.1.1, garbage", null, true)).toBe("local");
  });

  it("utilise X-Real-IP en repli", () => {
    expect(pickClientIp(null, "5.6.7.8", true)).toBe("5.6.7.8");
    expect(pickClientIp("garbage", "5.6.7.8", true)).toBe("5.6.7.8");
  });

  it("renvoie « local » si aucune IP valide", () => {
    expect(pickClientIp(null, null, true)).toBe("local");
    expect(pickClientIp("nope", "nope", true)).toBe("local");
  });

  it("ignore les en-têtes de proxy quand la confiance est désactivée", () => {
    expect(pickClientIp("1.2.3.4", "5.6.7.8", false)).toBe("local");
  });

  it("ignore les en-têtes par défaut sans TRUST_PROXY_HEADERS=true", () => {
    delete process.env.TRUST_PROXY_HEADERS;
    expect(trustProxyHeaders()).toBe(false);
    expect(pickClientIp("1.2.3.4", "5.6.7.8")).toBe("local");
  });

  it("fait confiance aux en-têtes uniquement avec TRUST_PROXY_HEADERS=true", () => {
    process.env.TRUST_PROXY_HEADERS = "true";
    expect(trustProxyHeaders()).toBe(true);
    expect(pickClientIp("1.2.3.4", null)).toBe("1.2.3.4");
  });
});
