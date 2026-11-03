import "server-only";

import { appUrl } from "../env";
import { logEvent } from "../log";
import { prisma } from "../db";
import {
  createAuthToken,
  EMAIL_VERIFICATION_TTL_MS,
  PASSWORD_RESET_TTL_MS,
} from "../auth/tokens";
import { sendEmail, type SendResult } from "./transport";
import {
  failureEmail,
  invitationEmail,
  passwordResetEmail,
  verificationEmail,
  type FailureKind,
} from "./templates";

function baseUrl(): string {
  return (appUrl || "http://127.0.0.1:3000").replace(/\/+$/, "");
}

export async function sendVerificationEmail(user: {
  id: string;
  email: string;
  name: string;
  locale: string;
}): Promise<SendResult> {
  const token = await createAuthToken(
    user.id,
    "email_verification",
    EMAIL_VERIFICATION_TTL_MS,
  );
  const url = `${baseUrl()}/verify-email?token=${encodeURIComponent(token)}`;
  return sendEmail({
    to: user.email,
    ...verificationEmail(user.locale, user.name, url),
  });
}

export async function sendPasswordResetEmail(user: {
  id: string;
  email: string;
  name: string;
  locale: string;
}): Promise<SendResult> {
  const token = await createAuthToken(
    user.id,
    "password_reset",
    PASSWORD_RESET_TTL_MS,
  );
  const url = `${baseUrl()}/reset-password?token=${encodeURIComponent(token)}`;
  return sendEmail({
    to: user.email,
    ...passwordResetEmail(user.locale, user.name, url),
  });
}

export async function sendInvitationEmail(
  email: string,
  token: string,
  days: number,
  locale: string,
): Promise<SendResult> {
  const url = `${baseUrl()}/register?invite=${encodeURIComponent(token)}`;
  return sendEmail({
    to: email,
    ...invitationEmail(locale, url, days),
  });
}

export async function notifyUserFailure(
  userId: string,
  kind: FailureKind,
  message: string,
  connection?: string | null,
): Promise<boolean> {
  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        email: true,
        name: true,
        locale: true,
        emailVerifiedAt: true,
        emailNotifications: true,
      },
    });
    if (
      !user ||
      !user.emailVerifiedAt ||
      !user.emailNotifications ||
      !user.email
    ) {
      return false;
    }
    const result = await sendEmail({
      to: user.email,
      ...failureEmail(user.locale, user.name, kind, message, connection),
    });
    return result.ok;
  } catch (error) {
    await logEvent({
      level: "warn",
      source: "system",
      message: "Échec de notification e-mail",
      userId,
      meta: {
        kind,
        error: error instanceof Error ? error.message : String(error),
      },
    }).catch(() => undefined);
    return false;
  }
}

export async function notifyAdminsFailure(
  kind: FailureKind,
  message: string,
): Promise<number> {
  try {
    const admins = await prisma.user.findMany({
      where: {
        isAdmin: true,
        emailNotifications: true,
        emailVerifiedAt: { not: null },
      },
      select: { email: true, name: true, locale: true },
    });
    const results = await Promise.all(
      admins.map((admin) =>
        sendEmail({
          to: admin.email,
          ...failureEmail(admin.locale, admin.name, kind, message),
        }),
      ),
    );
    return results.filter((result) => result.ok).length;
  } catch (error) {
    await logEvent({
      level: "warn",
      source: "system",
      message: "Échec de notification des administrateurs",
      meta: {
        kind,
        error: error instanceof Error ? error.message : String(error),
      },
    }).catch(() => undefined);
    return 0;
  }
}
