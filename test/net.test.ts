import { describe, expect, it } from "vitest";
import {
  assertNotLinkLocalTarget,
  isLinkLocalOrMetadataIp,
  isPrivateIp,
} from "@/lib/net";

describe("isPrivateIp", () => {
  it("bloque les plages privées / réservées IPv4", () => {
    for (const ip of [
      "127.0.0.1",
      "10.0.0.1",
      "172.16.0.1",
      "172.31.255.255",
      "192.168.1.1",
      "169.254.169.254",
      "100.64.0.1",
      "0.0.0.0",
      "224.0.0.1",
    ]) {
      expect(isPrivateIp(ip), ip).toBe(true);
    }
  });

  it("laisse passer les IPv4 publiques", () => {
    for (const ip of [
      "8.8.8.8",
      "1.1.1.1",
      "151.101.1.1",
      "172.32.0.1",
      "192.169.0.1",
    ]) {
      expect(isPrivateIp(ip), ip).toBe(false);
    }
  });

  it("gère les adresses IPv6", () => {
    expect(isPrivateIp("::1")).toBe(true);
    expect(isPrivateIp("fe80::1")).toBe(true);
    expect(isPrivateIp("fd00::1")).toBe(true);
    expect(isPrivateIp("::ffff:127.0.0.1")).toBe(true);
    expect(isPrivateIp("::ffff:7f00:1")).toBe(true); // forme canonique hexadécimale
    expect(isPrivateIp("64:ff9b::7f00:1")).toBe(true); // NAT64
    expect(isPrivateIp("100::1")).toBe(true); // discard-only
    expect(isPrivateIp("ff02::1")).toBe(true); // multicast
    expect(isPrivateIp("2001:db8::1")).toBe(true); // documentation
    expect(isPrivateIp("2001:4860:4860::8888")).toBe(false);
  });

  it("bloque par prudence ce qui n'est pas une adresse IP", () => {
    expect(isPrivateIp("example.com")).toBe(true);
  });
});

describe("isLinkLocalOrMetadataIp", () => {
  it("bloque métadonnées cloud, link-local et unspecified", () => {
    for (const ip of [
      "169.254.169.254",
      "169.254.1.1",
      "0.0.0.0",
      "fe80::1",
      "::",
    ]) {
      expect(isLinkLocalOrMetadataIp(ip), ip).toBe(true);
    }
  });

  it("autorise LAN et loopback (services auto-hébergés admin)", () => {
    for (const ip of [
      "192.168.1.10",
      "10.0.0.5",
      "172.16.0.2",
      "127.0.0.1",
      "::1",
      "8.8.8.8",
    ]) {
      expect(isLinkLocalOrMetadataIp(ip), ip).toBe(false);
    }
  });
});

describe("assertNotLinkLocalTarget", () => {
  it("refuse une cible link-local/métadonnées", async () => {
    await expect(
      assertNotLinkLocalTarget("http://169.254.169.254/latest/meta-data"),
    ).rejects.toThrow();
    await expect(
      assertNotLinkLocalTarget("http://[fe80::1]/hook"),
    ).rejects.toThrow();
  });

  it("accepte les cibles LAN et loopback http(s)", async () => {
    await expect(
      assertNotLinkLocalTarget("http://192.168.1.10:8123/api/webhook/x"),
    ).resolves.toBeInstanceOf(URL);
    await expect(
      assertNotLinkLocalTarget("http://127.0.0.1:5080/obs"),
    ).resolves.toBeInstanceOf(URL);
    await expect(
      assertNotLinkLocalTarget("ftp://192.168.1.10/x"),
    ).rejects.toThrow();
  });
});
