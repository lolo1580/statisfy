"use client";

import Link from "next/link";
import { useActionState } from "react";
import {
  requestPasswordReset,
  resetPassword,
  type PasswordState,
} from "@/lib/actions/password-reset";
import { useI18n } from "@/components/i18n-provider";
import { Feedback, inputClass } from "@/components/form-ui";

export function ForgotPasswordForm() {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<PasswordState, FormData>(
    requestPasswordReset,
    undefined,
  );

  return (
    <form action={action} className="space-y-4">
      <div>
        <label htmlFor="email" className="mb-1 block text-sm text-muted">
          {t("auth.email")}
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          className={inputClass}
          placeholder={t("auth.emailPlaceholder")}
        />
      </div>
      <Feedback state={state} />
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-on-accent transition-opacity hover:opacity-90 disabled:opacity-50"
      >
        {pending ? t("auth.resetSending") : t("auth.resetSend")}
      </button>
      <p className="text-center text-sm text-muted">
        <Link href="/login" className="text-accent hover:underline">
          {t("auth.backToLogin")}
        </Link>
      </p>
    </form>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<PasswordState, FormData>(
    resetPassword,
    undefined,
  );

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      <div>
        <label htmlFor="password" className="mb-1 block text-sm text-muted">
          {t("auth.newPassword")}
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          className={inputClass}
          placeholder={t("auth.passwordHint")}
        />
      </div>
      <div>
        <label
          htmlFor="confirmPassword"
          className="mb-1 block text-sm text-muted"
        >
          {t("auth.confirmPassword")}
        </label>
        <input
          id="confirmPassword"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          className={inputClass}
        />
      </div>
      <Feedback state={state} />
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-on-accent transition-opacity hover:opacity-90 disabled:opacity-50"
      >
        {pending ? t("auth.resetting") : t("auth.resetCta")}
      </button>
    </form>
  );
}
