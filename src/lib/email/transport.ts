import "server-only";

import nodemailer from "nodemailer";
import type { Transporter } from "nodemailer";
import { logEvent } from "../log";
import { assertNotLinkLocalHost } from "../net";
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

function transportKey(settings: SmtpSettings): string {
  return [
    settings.host,
    settings.port,
    settings.secure,
    settings.requireTls,
    settings.rejectUnauthorized,
    settings.user,
    settings.password,
  ].join("|");
}

let cached: { key: string; transport: Transporter } | null = null;

function createTransport(settings: SmtpSettings, pooled: boolean): Transporter {
  return nodemailer.createTransport({
    host: settings.host,
    port: settings.port,
    secure: settings.secure,
    requireTLS: settings.requireTls,
    auth: settings.user
      ? { user: settings.user, pass: settings.password }
      : undefined,
    tls: { rejectUnauthorized: settings.rejectUnauthorized },
    pool: pooled,
    maxConnections: 2,
    maxMessages: 50,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
}

function getTransport(settings: SmtpSettings): Transporter {
  const key = transportKey(settings);
  if (!cached || cached.key !== key) {
    cached?.transport.close();
    cached = { key, transport: createTransport(settings, true) };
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
    await assertNotLinkLocalHost(settings.host);
    await getTransport(settings).sendMail({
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

  const transport = createTransport(settings, false);
  try {
    await assertNotLinkLocalHost(settings.host);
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
    transport.close();
  }
}

/** Invalide le transport en cache après modification de la configuration. */
export function resetSmtpTransport(): void {
  if (cached) {
    cached.transport.close();
    cached = null;
  }
}
