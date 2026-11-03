import "server-only";

import { decryptJson, encryptJson } from "../crypto";
import { appName } from "../env";
import { getSetting, setSetting } from "../settings";

/** Configuration SMTP effective (les secrets ne sortent jamais du serveur). */
export type SmtpSettings = {
  enabled: boolean;
  host: string;
  port: number;
  /** TLS implicite (généralement port 465). */
  secure: boolean;
  /** Exige STARTTLS sur une connexion non chiffrée. */
  requireTls: boolean;
  /** Vérifie le certificat TLS du serveur SMTP. */
  rejectUnauthorized: boolean;
  user: string;
  password: string;
  fromName: string;
  fromEmail: string;
  replyTo: string;
};

export const SETTING_SMTP_CONFIG = "smtp_config";

function bool(value: unknown, fallback = false): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const text = value.trim().toLowerCase();
    if (["1", "true", "yes", "on"].includes(text)) return true;
    if (["0", "false", "no", "off"].includes(text)) return false;
  }
  return fallback;
}

function text(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value.trim() : fallback;
}

function port(value: unknown, fallback = 587): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(65535, Math.max(1, Math.round(parsed)));
}

function envSettings(): SmtpSettings {
  const host = text(process.env.SMTP_HOST);
  const fromEmail = text(process.env.SMTP_FROM) || text(process.env.SMTP_USER);
  return {
    enabled: process.env.SMTP_ENABLED !== "false" && Boolean(host && fromEmail),
    host,
    port: port(process.env.SMTP_PORT, 587),
    secure: bool(process.env.SMTP_SECURE, port(process.env.SMTP_PORT) === 465),
    requireTls: bool(process.env.SMTP_REQUIRE_TLS, true),
    rejectUnauthorized: bool(process.env.SMTP_REJECT_UNAUTHORIZED, true),
    user: text(process.env.SMTP_USER),
    password: process.env.SMTP_PASSWORD ?? "",
    fromName: text(process.env.SMTP_FROM_NAME) || appName,
    fromEmail,
    replyTo: text(process.env.SMTP_REPLY_TO),
  };
}

function mergeSettings(base: SmtpSettings, stored: unknown): SmtpSettings {
  if (!stored || typeof stored !== "object") return base;
  const value = stored as Record<string, unknown>;
  return {
    enabled: bool(value.enabled, base.enabled),
    host: text(value.host, base.host),
    port: port(value.port, base.port),
    secure: bool(value.secure, base.secure),
    requireTls: bool(value.requireTls, base.requireTls),
    rejectUnauthorized: bool(value.rejectUnauthorized, base.rejectUnauthorized),
    user: text(value.user, base.user),
    password:
      typeof value.password === "string" ? value.password : base.password,
    fromName: text(value.fromName) || base.fromName,
    fromEmail: text(value.fromEmail, base.fromEmail),
    replyTo: text(value.replyTo, base.replyTo),
  };
}

let cached: { value: SmtpSettings; expiresAt: number } | null = null;
const CACHE_TTL_MS = 30_000;

export function isSmtpForcedOffByEnv(): boolean {
  return process.env.SMTP_ENABLED === "false";
}

/** Configuration SMTP (base : env, surchargée par la configuration admin). */
export async function getSmtpSettings(): Promise<SmtpSettings> {
  const now = Date.now();
  if (cached && cached.expiresAt > now) return cached.value;

  const base = envSettings();
  const raw = await getSetting(SETTING_SMTP_CONFIG).catch(() => null);
  let result = base;
  if (raw) {
    try {
      const parsed = raw.startsWith("v1.") ? decryptJson(raw) : JSON.parse(raw);
      result = mergeSettings(base, parsed);
    } catch {
      result = base;
    }
  }
  if (isSmtpForcedOffByEnv()) result = { ...result, enabled: false };

  cached = { value: result, expiresAt: now + CACHE_TTL_MS };
  return result;
}

export function invalidateSmtpConfigCache(): void {
  cached = null;
}

/** Enregistre la configuration (mot de passe chiffré). */
export async function saveSmtpSettings(settings: SmtpSettings): Promise<void> {
  await setSetting(SETTING_SMTP_CONFIG, encryptJson(settings));
  invalidateSmtpConfigCache();
}

/** Vrai si un e-mail peut être envoyé avec cette configuration. */
export function isSmtpConfigured(settings: SmtpSettings): boolean {
  return Boolean(
    settings.enabled &&
    settings.host &&
    settings.fromEmail &&
    settings.port > 0,
  );
}

/** Valide une adresse e-mail simple, sans dépendance supplémentaire. */
export function isEmailAddress(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

/** Adresse d'expédition formatée pour Nodemailer. */
export function fromAddress(settings: SmtpSettings): string {
  const name = settings.fromName.replace(/[\r\n"]/g, "").trim();
  return name ? `"${name}" <${settings.fromEmail}>` : settings.fromEmail;
}
