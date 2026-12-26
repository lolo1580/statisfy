import "server-only";

import { lookup } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import { isIP } from "node:net";

const MAX_REDIRECTS = 3;
const DEFAULT_TIMEOUT_MS = 5000;
const DEFAULT_MAX_BYTES = 6 * 1024 * 1024;

/**
 * Garde anti-SSRF pour les URLs distantes stockées en base (pochettes/artistes).
 * Les imports « Your Spotify » peuvent contenir des URLs arbitraires ; on
 * refuse tout ce qui n'est pas http(s) vers un hôte public.
 */
export function isPrivateIp(ip: string): boolean {
  const version = isIP(ip);
  if (version === 4) {
    const [a, b] = ip.split(".").map(Number);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true; // lien-local / métadonnées cloud
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true; // multicast / réservé
    return false;
  }
  if (version === 6) {
    const lower = ip.toLowerCase();
    if (lower === "::1" || lower === "::") return true;
    if (lower.startsWith("fe80:")) return true; // lien-local
    if (lower.startsWith("fc") || lower.startsWith("fd")) return true; // ULA fc00::/7
    if (lower.startsWith("ff")) return true; // multicast ff00::/8
    if (lower.startsWith("100:")) return true; // 100::/64 (discard-only)
    if (lower.startsWith("2001:db8:")) return true; // documentation
    if (lower.startsWith("64:ff9b:")) return true; // NAT64 (par prudence)
    if (lower.startsWith("::ffff:")) {
      // IPv4-mappée : on ré-évalue la partie IPv4 (forme pointée ou hexadécimale).
      const rest = lower.slice("::ffff:".length);
      if (isIP(rest) === 4) return isPrivateIp(rest);
      // Forme canonique hexadécimale (ex. `::ffff:7f00:1`) : on bloque par prudence.
      return true;
    }
    return false;
  }
  // Ni IPv4 ni IPv6 valide : on bloque par prudence.
  return true;
}

/**
 * Plages link-local / métadonnées cloud / unspecified. Contrairement à
 * `isPrivateIp`, le LAN (RFC1918) et le loopback restent autorisés : les URLs
 * administrateur (webhook, SMTP, OpenObserve auto-hébergés) ciblent souvent
 * des services LAN.
 */
function expandIpv6(raw: string): number[] | null {
  let address = raw.toLowerCase().split("%")[0];
  if (address.includes(".")) {
    const lastColon = address.lastIndexOf(":");
    const tail = address.slice(lastColon + 1);
    if (isIP(tail) !== 4) return null;
    const octets = tail.split(".").map(Number);
    address = `${address.slice(0, lastColon + 1)}${(
      (octets[0] << 8) |
      octets[1]
    ).toString(16)}:${((octets[2] << 8) | octets[3]).toString(16)}`;
  }
  const parts = address.split("::");
  if (parts.length > 2) return null;
  const left = parts[0] ? parts[0].split(":") : [];
  const right = parts.length === 2 && parts[1] ? parts[1].split(":") : [];
  const missing = 8 - left.length - right.length;
  if (missing < 0) return null;
  const hextets = [
    ...left,
    ...Array.from({ length: missing }, () => "0"),
    ...right,
  ];
  if (hextets.length !== 8) return null;
  const bytes: number[] = [];
  for (const hextet of hextets) {
    if (!/^[0-9a-f]{1,4}$/.test(hextet)) return null;
    const value = parseInt(hextet, 16);
    bytes.push(value >> 8, value & 0xff);
  }
  return bytes;
}

function embeddedIpv4(bytes: number[]): string | null {
  const allZero = (start: number, end: number) =>
    bytes.slice(start, end).every((byte) => byte === 0);
  // ::/96 (compatible), ::ffff:0:0/96 (mappée), ::ffff:0:0:0/96 (traduite)
  if (allZero(0, 10)) return bytes.slice(12).join(".");
  if (
    allZero(0, 8) &&
    bytes[8] === 0xff &&
    bytes[9] === 0xff &&
    bytes[10] === 0 &&
    bytes[11] === 0
  ) {
    return bytes.slice(12).join(".");
  }
  // 64:ff9b::/96 (NAT64)
  if (
    bytes[0] === 0 &&
    bytes[1] === 0x64 &&
    bytes[2] === 0xff &&
    bytes[3] === 0x9b &&
    allZero(4, 12)
  ) {
    return bytes.slice(12).join(".");
  }
  return null;
}

export function isLinkLocalOrMetadataIp(ip: string): boolean {
  const normalized = ip.trim().replace(/^\[|\]$/g, "");
  const version = isIP(normalized);
  if (version === 4) {
    const [a, b] = normalized.split(".").map(Number);
    return (
      a === 0 || (a === 169 && b === 254) || normalized === "100.100.100.200"
    );
  }
  if (version === 6) {
    const bytes = expandIpv6(normalized);
    if (!bytes) return true;
    if (bytes.every((byte) => byte === 0)) return true; // ::
    if (bytes.slice(0, 15).every((byte) => byte === 0) && bytes[15] === 1) {
      return false; // ::1 loopback
    }
    const embedded = embeddedIpv4(bytes);
    if (embedded) return isLinkLocalOrMetadataIp(embedded);
    // fe80::/10
    if (bytes[0] === 0xfe && (bytes[1] & 0xc0) === 0x80) return true;
    const lower = normalized.toLowerCase();
    if (lower === "fd00:ec2::254") return true; // IMDS IPv6 AWS
    return false;
  }
  return false;
}

function parseAdminHttpUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("URL invalide.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Protocole non autorisé.");
  }
  return url;
}

/**
 * Valide un nom d'hôte administrateur et renvoie l'adresse épinglée à utiliser
 * pour la connexion (ferme le TOCTOU de rebinding DNS). Refuse les adresses
 * link-local/métadonnées et les noms introuvables ; LAN/loopback autorisés.
 */
export async function resolveNotLinkLocalHost(
  rawHost: string,
): Promise<string> {
  const host = rawHost.trim().replace(/^\[|\]$/g, "");
  if (!host) throw new Error("Hôte invalide.");
  if (isIP(host)) {
    if (isLinkLocalOrMetadataIp(host)) {
      throw new Error("Hôte link-local ou métadonnées refusé.");
    }
    return host;
  }
  const addresses = await lookup(host, { all: true }).catch(() => []);
  if (
    addresses.length === 0 ||
    addresses.some((entry) => isLinkLocalOrMetadataIp(entry.address))
  ) {
    throw new Error("Hôte non autorisé ou introuvable.");
  }
  const chosen = addresses.find((entry) => entry.family === 4) ?? addresses[0];
  return chosen.address;
}

/**
 * Valide une cible http(s) administrateur : refuse les adresses
 * link-local/métadonnées (résolution DNS incluse), sans bloquer LAN/loopback.
 */
export async function assertNotLinkLocalTarget(raw: string): Promise<URL> {
  const url = parseAdminHttpUrl(raw);
  await resolveNotLinkLocalHost(url.hostname);
  return url;
}

/** Variante pour un nom d'hôte nu (SMTP) : refuse link-local/métadonnées. */
export async function assertNotLinkLocalHost(rawHost: string): Promise<void> {
  await resolveNotLinkLocalHost(rawHost);
}

export type PinnedPostResponse = {
  ok: boolean;
  status: number;
  text: () => Promise<string>;
  json: () => Promise<unknown>;
};

/**
 * POST http(s) épinglé sur l'IP validée (pas de seconde résolution DNS, pas de
 * redirection suivie, corps de réponse borné).
 */
export async function postNotLinkLocalTarget(
  rawUrl: string,
  init: {
    headers?: Record<string, string>;
    body?: string | Uint8Array | ArrayBuffer;
    timeoutMs?: number;
    maxBytes?: number;
  } = {},
): Promise<PinnedPostResponse> {
  const url = parseAdminHttpUrl(rawUrl);
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const address = await resolveNotLinkLocalHost(host);
  const isHttps = url.protocol === "https:";
  const mod = isHttps ? https : http;
  const port = url.port ? Number(url.port) : isHttps ? 443 : 80;
  const timeoutMs = init.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxBytes = init.maxBytes ?? 64 * 1024;
  const body =
    init.body === undefined
      ? undefined
      : typeof init.body === "string"
        ? Buffer.from(init.body)
        : init.body instanceof ArrayBuffer
          ? Buffer.from(new Uint8Array(init.body))
          : Buffer.from(init.body);
  const headers: Record<string, string> = {
    host: url.host,
    ...(init.headers ?? {}),
  };
  if (
    body &&
    !Object.keys(headers).some((k) => k.toLowerCase() === "content-length")
  ) {
    headers["content-length"] = String(body.length);
  }

  return new Promise((resolve, reject) => {
    const req = mod.request(
      {
        host: address,
        port,
        path: `${url.pathname}${url.search}`,
        method: "POST",
        headers,
        ...(isHttps && isIP(host) === 0 ? { servername: host } : {}),
      },
      (res) => {
        const chunks: Buffer[] = [];
        let total = 0;
        res.on("data", (chunk: Buffer) => {
          total += chunk.length;
          if (total <= maxBytes) chunks.push(chunk);
        });
        res.on("end", () => {
          const status = res.statusCode ?? 0;
          const payload = Buffer.concat(chunks).toString("utf8");
          resolve({
            ok: status >= 200 && status < 300,
            status,
            text: async () => payload,
            json: async () => JSON.parse(payload) as unknown,
          });
        });
        res.on("error", reject);
      },
    );
    req.setTimeout(timeoutMs, () => req.destroy(new Error("Délai dépassé.")));
    req.on("error", reject);
    req.end(body);
  });
}

/** Hôtes textuellement réservés (suffixes locaux). */
function isBlockedHostname(host: string): boolean {
  const h = host.toLowerCase();
  return (
    h === "localhost" ||
    h.endsWith(".localhost") ||
    h.endsWith(".local") ||
    h.endsWith(".internal")
  );
}

type Resolved = { address: string; family: 4 | 6 };

/** Valide le schéma et l'hôte (sans résolution DNS). */
function parseHttpUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("URL invalide.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Protocole non autorisé.");
  }
  if (isBlockedHostname(url.hostname)) throw new Error("Hôte non autorisé.");
  return url;
}

/** Résout l'hôte et renvoie une adresse **publique** à épingler. */
async function resolvePublic(hostname: string): Promise<Resolved> {
  if (isIP(hostname)) {
    if (isPrivateIp(hostname)) throw new Error("Adresse privée refusée.");
    return { address: hostname, family: isIP(hostname) as 4 | 6 };
  }
  const addresses = await lookup(hostname, { all: true });
  const ok = addresses.find((entry) => !isPrivateIp(entry.address));
  if (!ok) throw new Error("Adresse privée refusée.");
  return { address: ok.address, family: ok.family as 4 | 6 };
}

/** Valide une URL http(s) vers un hôte public (résolution DNS incluse). */
export async function assertPublicHttpUrl(raw: string): Promise<URL> {
  const url = parseHttpUrl(raw);
  await resolvePublic(url.hostname);
  return url;
}

export type PublicFetchResult = {
  ok: boolean;
  status: number;
  headers: { get(name: string): string | null };
  arrayBuffer(): Promise<ArrayBuffer>;
};

export type PublicFetchInit = {
  timeoutMs?: number;
  maxBytes?: number;
  signal?: AbortSignal;
};

/**
 * Requête HTTP(S) **épinglée** sur l'adresse déjà validée : on se connecte
 * directement à l'IP (avec le `Host` et le `servername` SNI d'origine), sans
 * re-résoudre le DNS au moment du `connect` — ferme le TOCTOU de rebinding.
 */
function requestPinned(
  url: URL,
  pinned: Resolved,
  opts: { timeoutMs: number; maxBytes: number; signal?: AbortSignal },
): Promise<PublicFetchResult> {
  const isHttps = url.protocol === "https:";
  const mod = isHttps ? https : http;
  const port = url.port ? Number(url.port) : isHttps ? 443 : 80;
  const requestOptions: https.RequestOptions = {
    host: pinned.address,
    port,
    path: `${url.pathname}${url.search}`,
    method: "GET",
    headers: {
      host: url.host,
      "user-agent": "Statisfy (+https://github.com/lolo1580/statisfy)",
    },
    // SNI + vérification du certificat sur le nom d'origine (pas l'IP).
    ...(isHttps ? { servername: url.hostname } : {}),
  };
  return new Promise((resolve, reject) => {
    if (opts.signal?.aborted) {
      reject(new Error("Requête annulée."));
      return;
    }
    const req = mod.request(requestOptions, (res) => {
      const getHeader = (name: string): string | null => {
        const value = res.headers[name.toLowerCase()];
        return Array.isArray(value) ? value.join(", ") : (value ?? null);
      };
      const chunks: Buffer[] = [];
      let total = 0;
      res.on("data", (chunk: Buffer) => {
        total += chunk.length;
        if (total > opts.maxBytes) {
          req.destroy(new Error("Réponse trop volumineuse."));
          return;
        }
        chunks.push(chunk);
      });
      res.on("end", () => {
        const body = Buffer.concat(chunks);
        const status = res.statusCode ?? 0;
        resolve({
          ok: status >= 200 && status < 300,
          status,
          headers: { get: getHeader },
          arrayBuffer: async () =>
            body.buffer.slice(
              body.byteOffset,
              body.byteOffset + body.byteLength,
            ) as ArrayBuffer,
        });
      });
      res.on("error", reject);
    });
    if (opts.signal) {
      opts.signal.addEventListener(
        "abort",
        () => req.destroy(new Error("Requête annulée.")),
        { once: true },
      );
    }
    req.setTimeout(opts.timeoutMs, () =>
      req.destroy(new Error("Délai dépassé.")),
    );
    req.on("error", reject);
    req.end();
  });
}

/**
 * `fetch` vers une URL http(s) publique, en **revalidant et épinglant chaque
 * redirection** : un hôte public peut rediriger vers `169.254.169.254` ou un
 * service interne, ce qui contournerait la garde. On suit donc les
 * redirections manuellement, en ré-appliquant la garde avant chaque saut.
 */
export async function fetchPublicUrl(
  raw: string,
  init: PublicFetchInit = {},
): Promise<PublicFetchResult> {
  const timeoutMs = init.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxBytes = init.maxBytes ?? DEFAULT_MAX_BYTES;
  let current = parseHttpUrl(raw);

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const pinned = await resolvePublic(current.hostname);
    const res = await requestPinned(current, pinned, {
      timeoutMs,
      maxBytes,
      signal: init.signal,
    });
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location) return res;
      current = parseHttpUrl(new URL(location, current).toString());
      continue;
    }
    return res;
  }
  throw new Error("Trop de redirections.");
}
