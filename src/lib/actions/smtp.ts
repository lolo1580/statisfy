"use server";

import { revalidatePath } from "next/cache";
import { getAdminUser } from "../auth/dal";
import {
  getSmtpSettings,
  isEmailAddress,
  isSmtpForcedOffByEnv,
  saveSmtpSettings,
  type SmtpSettings,
} from "../email/config";
import { resetSmtpTransport, sendTestEmail } from "../email/transport";
import { logEvent } from "../log";
import { getI18n } from "@/i18n/server";

export type SmtpState =
  { ok?: boolean; error?: string; message?: string } | undefined;

function text(formData: FormData, name: string, max = 300): string {
  return String(formData.get(name) ?? "")
    .trim()
    .slice(0, max);
}

function settingsFromForm(
  formData: FormData,
  existing: SmtpSettings,
): SmtpSettings {
  const port = Number(formData.get("port") ?? existing.port);
  const password = String(formData.get("password") ?? "");
  return {
    enabled: formData.get("enabled") === "on" && !isSmtpForcedOffByEnv(),
    host: text(formData, "host"),
    port: Number.isFinite(port)
      ? Math.min(65535, Math.max(1, Math.round(port)))
      : existing.port,
    secure: formData.get("secure") === "on",
    requireTls: formData.get("requireTls") === "on",
    rejectUnauthorized: formData.get("rejectUnauthorized") === "on",
    user: text(formData, "user"),
    password: password || existing.password,
    fromName: text(formData, "fromName", 120),
    fromEmail: text(formData, "fromEmail", 320),
    replyTo: text(formData, "replyTo", 320),
  };
}

function validate(
  settings: SmtpSettings,
  t: (key: string) => string,
  requireConnection = settings.enabled,
): string | null {
  if (!requireConnection) return null;
  if (!settings.host) return t("admin.smtpHostRequired");
  if (!settings.fromEmail || !isEmailAddress(settings.fromEmail)) {
    return t("admin.smtpFromInvalid");
  }
  if (settings.replyTo && !isEmailAddress(settings.replyTo)) {
    return t("admin.smtpReplyInvalid");
  }
  if (!Number.isFinite(settings.port) || settings.port < 1) {
    return t("admin.smtpPortInvalid");
  }
  return null;
}

/** Enregistre la configuration SMTP (mot de passe chiffré). */
export async function saveSmtpAction(
  _state: SmtpState,
  formData: FormData,
): Promise<SmtpState> {
  const { t } = await getI18n();
  const admin = await getAdminUser();
  if (!admin) return { error: t("err.forbidden") };
  if (isSmtpForcedOffByEnv()) return { error: t("admin.smtpForcedOff") };

  const existing = await getSmtpSettings();
  const settings = settingsFromForm(formData, existing);
  const error = validate(settings, t);
  if (error) return { error };

  await saveSmtpSettings(settings);
  resetSmtpTransport();
  await logEvent({
    level: "info",
    source: "admin",
    message: "Configuration SMTP modifiée",
    userId: admin.id,
    meta: {
      host: settings.host,
      port: settings.port,
      secure: settings.secure,
      enabled: settings.enabled,
    },
  });
  revalidatePath("/admin/instance");
  return { ok: true, message: t("admin.smtpSaved") };
}

/** Teste la configuration du formulaire sans la sauvegarder. */
export async function testSmtpAction(
  _state: SmtpState,
  formData: FormData,
): Promise<SmtpState> {
  const { locale, t } = await getI18n();
  const admin = await getAdminUser();
  if (!admin) return { error: t("err.forbidden") };
  if (isSmtpForcedOffByEnv()) return { error: t("admin.smtpForcedOff") };

  const existing = await getSmtpSettings();
  const settings = settingsFromForm(formData, existing);
  const error = validate(settings, t, true);
  if (error) return { error };

  const to = text(formData, "testTo", 320);
  if (!to || !isEmailAddress(to))
    return { error: t("admin.smtpTestToInvalid") };

  const result = await sendTestEmail(settings, to, locale);
  if (!result.ok) {
    return {
      error: t("admin.smtpTestFailed", {
        error: result.error ?? "unknown",
      }),
    };
  }
  return { ok: true, message: t("admin.smtpTestSent", { to }) };
}
