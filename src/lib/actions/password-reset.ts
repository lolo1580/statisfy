"use server";

import { redirect } from "next/navigation";
import { prisma } from "../db";
import { getCurrentUser } from "../auth/dal";
import { clientIp, takeToken } from "../auth/rate-limit";
import { consumeAuthToken } from "../auth/tokens";
import { hashPassword } from "../password";
import { getI18n } from "@/i18n/server";
import { logEvent } from "../log";
import {
  getSmtpSettings,
  isEmailAddress,
  isSmtpConfigured,
} from "../email/config";
import {
  sendPasswordResetEmail,
  sendVerificationEmail,
} from "../email/service";

export type PasswordState =
  { ok?: boolean; error?: string; message?: string } | undefined;

const PASSWORD_RESET_RATE_WINDOW_MS = 15 * 60 * 1000;

/** Demande un lien de réinitialisation. La réponse ne révèle pas l'existence du compte. */
export async function requestPasswordReset(
  _state: PasswordState,
  formData: FormData,
): Promise<PasswordState> {
  const { t } = await getI18n();
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  if (!email || !isEmailAddress(email)) {
    return { error: t("validation.email") };
  }

  const ip = await clientIp();
  if (
    ip &&
    !takeToken(`password-reset-ip:${ip}`, 10, PASSWORD_RESET_RATE_WINDOW_MS)
  ) {
    return { error: t("autherr.rateLimited", { minutes: 15 }) };
  }
  if (
    !takeToken(
      `password-reset-email:${email}`,
      5,
      PASSWORD_RESET_RATE_WINDOW_MS,
    )
  ) {
    return { error: t("autherr.rateLimited", { minutes: 15 }) };
  }

  const smtp = await getSmtpSettings();
  if (!isSmtpConfigured(smtp)) {
    return { error: t("auth.emailDisabled") };
  }

  const user = await prisma.user.findUnique({ where: { email } });
  if (user) {
    const result = await sendPasswordResetEmail({
      id: user.id,
      email: user.email,
      name: user.name,
      locale: user.locale,
    });
    await logEvent({
      level: result.ok ? "info" : "warn",
      source: "auth",
      message: result.ok
        ? "Demande de réinitialisation envoyée"
        : "Échec d'envoi de la réinitialisation",
      userId: user.id,
      meta: result.ok ? null : { error: result.error },
    });
  }

  // Même message dans tous les cas (anti-énumération).
  return { ok: true, message: t("auth.resetSent") };
}

/** Réinitialise le mot de passe à partir d'un jeton à usage unique. */
export async function resetPassword(
  _state: PasswordState,
  formData: FormData,
): Promise<PasswordState> {
  const { t } = await getI18n();
  const token = String(formData.get("token") ?? "");
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirmPassword") ?? "");

  if (
    password.length < 8 ||
    !/[a-zA-Z]/.test(password) ||
    !/[0-9]/.test(password)
  ) {
    return { error: t("validation.passwordMin") };
  }
  if (password !== confirm) {
    return { error: t("validation.passwordMatch") };
  }

  const consumed = await consumeAuthToken(token, "password_reset");
  if (!consumed) return { error: t("auth.resetInvalid") };

  const user = await prisma.user.findUnique({
    where: { id: consumed.userId },
    select: { id: true },
  });
  if (!user) return { error: t("auth.resetInvalid") };

  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash: await hashPassword(password),
        // Le lien de réinitialisation prouve aussi la possession de l'adresse.
        emailVerifiedAt: new Date(),
      },
    }),
    prisma.session.deleteMany({ where: { userId: user.id } }),
    prisma.authToken.deleteMany({
      where: { userId: user.id, type: "password_reset" },
    }),
  ]);

  await logEvent({
    level: "warn",
    source: "auth",
    message: "Mot de passe réinitialisé par lien",
    userId: user.id,
  });
  redirect("/login?reset=1");
}

/** Renvoie un e-mail de vérification à l'utilisateur connecté. */
export async function resendVerificationEmail(): Promise<PasswordState> {
  const { t } = await getI18n();
  const user = await getCurrentUser();
  if (user.emailVerifiedAt) {
    return { ok: true, message: t("auth.emailAlreadyVerified") };
  }
  if (!takeToken(`verify-email:${user.id}`, 5, 60 * 60 * 1000)) {
    return { error: t("autherr.rateLimited", { minutes: 60 }) };
  }

  const smtp = await getSmtpSettings();
  if (!isSmtpConfigured(smtp)) {
    return { error: t("auth.emailDisabled") };
  }

  const result = await sendVerificationEmail({
    id: user.id,
    email: user.email,
    name: user.name,
    locale: user.locale,
  });
  if (!result.ok) {
    await logEvent({
      level: "warn",
      source: "auth",
      message: "Échec d'envoi de la vérification d'e-mail",
      userId: user.id,
      meta: { error: result.error },
    });
    return { error: t("auth.verificationFailed") };
  }
  return { ok: true, message: t("auth.verificationSent") };
}
