import "server-only";

import { isIP } from "node:net";
import nodemailer from "nodemailer";
import type { Transporter } from "nodemailer";
import { logEvent } from "../log";
import { resolveNotLinkLocalHost } from "../net";
import {
  fromAddress,
  getSmtpSettings,
  isSmtpConfigured,
  type SmtpSettings,
} from "./config";
import { testEmail, type EmailContent } from "./templates";

export type EmailMessage = EmailContent & {
  to: string;
  replyTo?: string;
};

export type SendResult = { ok: boolean; error?: string };

function transportKey(settings: SmtpSettings, address: string): string {
  return [
    settings.host,
    address,
    settings.port,
    settings.secure,
    settings.requireTls,
    settings.rejectUnauthorized,
    settings.user,
    settings.password,
  ].join("|");
}

let cached: { key: string; transport: Transporter } | null = null;

function createTransport(
  settings: SmtpSettings,
  pooled: boolean,
  address: string,
): Transporter {
  const servername =
    isIP(settings.host.trim().replace(/^\[|\]$/g, "")) === 0
      ? settings.host
      : undefined;
  return nodemailer.createTransport({
    // Connexion sur l'IP déjà validée (pas de seconde résolution DNS).
    host: address,
    port: settings.port,
    secure: settings.secure,
    requireTLS: settings.requireTls,
    auth: settings.user
      ? { user: settings.user, pass: settings.password }
      : undefined,
    tls: {
      rejectUnauthorized: settings.rejectUnauthorized,
      ...(servername ? { servername } : {}),
    },
    pool: pooled,
    maxConnections: 2,
    maxMessages: 50,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
}

function getTransport(settings: SmtpSettings, address: string): Transporter {
  const key = transportKey(settings, address);
  if (!cached || cached.key !== key) {
    cached?.transport.close();
    cached = { key, transport: createTransport(settings, true, address) };
  }
  return cached.transport;
}

function safeSubject(value: string): string {
  return value
    .replace(/[\r\n]+/g, " ")
    .trim()
    .slice(0, 200);
}

/** Envoie un e-mail avec la configuration courante. Ne lève jamais. */
export async function sendEmail(message: EmailMessage): Promise<SendResult> {
  const settings = await getSmtpSettings();
  if (!isSmtpConfigured(settings)) {
    return { ok: false, error: "SMTP is not configured" };
  }

  try {
    const address = await resolveNotLinkLocalHost(settings.host);
    await getTransport(settings, address).sendMail({
      from: fromAddress(settings),
      to: message.to,
      replyTo: message.replyTo || settings.replyTo || undefined,
      subject: safeSubject(message.subject),
      text: message.text,
      html: message.html,
    });
    return { ok: true };
  } catch (error) {
    const text = error instanceof Error ? error.message : "Erreur inconnue";
    await logEvent({
      level: "warn",
      source: "system",
      message: "Échec d'envoi d'e-mail",
      meta: { error: text },
    }).catch(() => undefined);
    return { ok: false, error: text };
  }
}

/**
 * Envoie un e-mail de test avec une configuration fournie sans la sauvegarder.
 * Utilisé par le bouton « Tester » de l'administration.
 */
export async function sendTestEmail(
  settings: SmtpSettings,
  to: string,
  locale: string,
): Promise<SendResult> {
  if (!settings.host || !settings.fromEmail) {
    return { ok: false, error: "SMTP host or sender is missing" };
  }

  let transport: Transporter | null = null;
  try {
    const address = await resolveNotLinkLocalHost(settings.host);
    transport = createTransport(settings, false, address);
    await transport.verify();
    await transport.sendMail({
      from: fromAddress(settings),
      to,
      replyTo: settings.replyTo || undefined,
      subject: safeSubject(testEmail(locale).subject),
      text: testEmail(locale).text,
      html: testEmail(locale).html,
    });
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  } finally {
    transport?.close();
  }
}

/** Invalide le transport en cache après modification de la configuration. */
export function resetSmtpTransport(): void {
  if (cached) {
    cached.transport.close();
    cached = null;
  }
}
