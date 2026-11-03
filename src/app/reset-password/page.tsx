import Link from "next/link";
import { cookies } from "next/headers";
import { ResetPasswordForm } from "@/components/password-reset-forms";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { lookupAuthToken } from "@/lib/auth/tokens";
import { appName } from "@/lib/env";
import { getI18n } from "@/i18n/server";
import { THEME_COOKIE, defaultTheme, isTheme } from "@/lib/theme";

export const dynamic = "force-dynamic";

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const { locale, t } = await getI18n();
  const params = await searchParams;
  const token = typeof params.token === "string" ? params.token : null;
  const valid = await lookupAuthToken(token, "password_reset");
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
        <p className="mt-1 text-sm text-muted">
          {valid ? t("auth.resetSubtitle") : t("auth.resetInvalid")}
        </p>
      </div>
      <div className="rounded-2xl border border-border bg-surface/70 p-6 backdrop-blur">
        {valid && token ? (
          <ResetPasswordForm token={token} />
        ) : (
          <div className="space-y-4 text-center">
            <p className="text-sm text-muted">{t("auth.resetInvalid")}</p>
            <Link
              href="/forgot-password"
              className="inline-block rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-on-accent transition-opacity hover:opacity-90"
            >
              {t("auth.resetSend")}
            </Link>
          </div>
        )}
      </div>
      <p className="mt-4 text-center text-sm text-muted">
        <Link href="/login" className="text-accent hover:underline">
          {t("auth.backToLogin")}
        </Link>
      </p>
    </main>
  );
}
