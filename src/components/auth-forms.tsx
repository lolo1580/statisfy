"use client";

import { useActionState, useEffect, useRef } from "react";
import { login, register, type AuthState } from "@/lib/auth/actions";
import { useI18n } from "@/components/i18n-provider";
import { inputClass } from "@/components/form-ui";

function FieldError({ id, messages }: { id: string; messages?: string[] }) {
  if (!messages?.length) return null;
  return (
    <p id={id} className="mt-1 text-xs text-danger" role="alert">
      {messages[0]}
    </p>
  );
}

export function LoginForm() {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<AuthState, FormData>(
    login,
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
          defaultValue={state?.values?.email}
          className={inputClass}
          placeholder={t("auth.emailPlaceholder")}
        />
      </div>
      <div>
        <label htmlFor="password" className="mb-1 block text-sm text-muted">
          {t("auth.password")}
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className={inputClass}
          placeholder="••••••••"
        />
      </div>
      {state?.error ? (
        <p role="alert" className="text-sm text-danger">
          {state.error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-on-accent transition-opacity hover:opacity-90 disabled:opacity-50"
      >
        {pending ? t("auth.signingIn") : t("auth.signIn")}
      </button>
    </form>
  );
}

export function RegisterForm({
  invite,
  lockedEmail,
}: {
  invite?: string;
  lockedEmail?: string;
} = {}) {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<AuthState, FormData>(
    register,
    undefined,
  );
  const timezoneRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      if (timezoneRef.current) {
        timezoneRef.current.value =
          Intl.DateTimeFormat().resolvedOptions().timeZone;
      }
    } catch {
      // Le serveur retombera sur UTC si le navigateur ne fournit pas de fuseau.
    }
  }, []);

  return (
    <form action={action} className="space-y-4">
      {invite ? <input type="hidden" name="invite" value={invite} /> : null}
      <input ref={timezoneRef} type="hidden" name="timezone" defaultValue="" />
      <div>
        <label htmlFor="name" className="mb-1 block text-sm text-muted">
          {t("auth.name")}
        </label>
        <input
          id="name"
          name="name"
          required
          defaultValue={state?.values?.name}
          className={inputClass}
          placeholder={t("auth.namePlaceholder")}
          aria-invalid={Boolean(state?.fieldErrors?.name)}
          aria-describedby={state?.fieldErrors?.name ? "name-error" : undefined}
        />
        <FieldError id="name-error" messages={state?.fieldErrors?.name} />
      </div>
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
          readOnly={Boolean(lockedEmail)}
          defaultValue={state?.values?.email ?? lockedEmail}
          className={`${inputClass}${lockedEmail ? " opacity-70" : ""}`}
          placeholder={t("auth.emailPlaceholder")}
          aria-invalid={Boolean(state?.fieldErrors?.email)}
          aria-describedby={
            state?.fieldErrors?.email ? "email-error" : undefined
          }
        />
        <FieldError id="email-error" messages={state?.fieldErrors?.email} />
      </div>
      <div>
        <label htmlFor="password" className="mb-1 block text-sm text-muted">
          {t("auth.password")}
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          className={inputClass}
          placeholder={t("auth.passwordHint")}
          aria-invalid={Boolean(state?.fieldErrors?.password)}
          aria-describedby={
            state?.fieldErrors?.password ? "password-error" : undefined
          }
        />
        <FieldError
          id="password-error"
          messages={state?.fieldErrors?.password}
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
          className={inputClass}
          aria-invalid={Boolean(state?.fieldErrors?.confirmPassword)}
          aria-describedby={
            state?.fieldErrors?.confirmPassword
              ? "confirm-password-error"
              : undefined
          }
        />
        <FieldError
          id="confirm-password-error"
          messages={state?.fieldErrors?.confirmPassword}
        />
      </div>
      {state?.error ? (
        <p role="alert" className="text-sm text-danger">
          {state.error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-on-accent transition-opacity hover:opacity-90 disabled:opacity-50"
      >
        {pending ? t("auth.creating") : t("auth.createAccountCta")}
      </button>
    </form>
  );
}
