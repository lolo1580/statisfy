import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth-forms";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { readSession } from "@/lib/auth/session";
import { registrationAllowed } from "@/lib/settings";
import { appName } from "@/lib/env";
import { getI18n } from "@/i18n/server";
import { THEME_COOKIE, defaultTheme, isTheme } from "@/lib/theme";

export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  if (await readSession()) redirect("/dashboard");
  const params = await searchParams;
  const accountDeleted = params.deleted === "1";
  const inviteExpired = params.invite === "expired";
  const emailVerified = params.verified === "1";
  const passwordReset = params.reset === "1";
  const canRegister = await registrationAllowed();
  const { locale, t } = await getI18n();
  const themeCookie = (await cookies()).get(THEME_COOKIE)?.value;
  const theme = isTheme(themeCookie) ? themeCookie : defaultTheme;

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6">
      <div className="mb-4 flex justify-end gap-2">
        <ThemeSwitcher current={theme} />
        <LocaleSwitcher current={locale} />
      </div>
      <div className="mb-8 text-center">
        <div className="mb-2 text-3xl" aria-hidden>
          🎧
        </div>
        <h1 className="text-2xl font-semibold tracking-tight">{appName}</h1>
        <p className="mt-1 text-sm text-muted">{t("auth.tagline")}</p>
      </div>
      <div className="rounded-2xl border border-border bg-surface/70 p-6 backdrop-blur">
        {accountDeleted ? (
          <p className="mb-4 rounded-lg border border-accent/30 bg-accent-soft px-3 py-2 text-sm text-accent">
            {t("auth.accountDeleted")}
          </p>
        ) : null}
        {inviteExpired ? (
          <p
            role="alert"
            className="mb-4 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger"
          >
            {t("auth.inviteExpired")}
          </p>
        ) : null}
        {emailVerified || passwordReset ? (
          <p
            role="status"
            className="mb-4 rounded-lg border border-accent/30 bg-accent-soft px-3 py-2 text-sm text-accent"
          >
            {t(emailVerified ? "auth.emailVerified" : "auth.passwordResetDone")}
          </p>
        ) : null}
        <LoginForm />
        <p className="mt-3 text-center text-xs">
          <Link
            href="/forgot-password"
            className="text-muted transition-colors hover:text-accent"
          >
            {t("auth.forgotLink")}
          </Link>
        </p>
      </div>
      {canRegister ? (
        <p className="mt-4 text-center text-sm text-muted">
          {t("auth.noAccount")}{" "}
          <Link href="/register" className="text-accent hover:underline">
            {t("auth.createAccount")}
          </Link>
        </p>
      ) : null}
    </main>
  );
}
