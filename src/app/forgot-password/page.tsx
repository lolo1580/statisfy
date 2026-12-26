import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ForgotPasswordForm } from "@/components/password-reset-forms";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { readSession } from "@/lib/auth/session";
import { appName } from "@/lib/env";
import { getI18n } from "@/i18n/server";
import { THEME_COOKIE, defaultTheme, isTheme } from "@/lib/theme";

export const dynamic = "force-dynamic";

export default async function ForgotPasswordPage() {
  if (await readSession()) redirect("/dashboard");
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
        <p className="mt-1 text-sm text-muted">{t("auth.forgotSubtitle")}</p>
      </div>
      <div className="rounded-2xl border border-border bg-surface/70 p-6 backdrop-blur">
        <ForgotPasswordForm />
      </div>
      <p className="mt-4 text-center text-sm text-muted">
        <Link href="/login" className="text-accent hover:underline">
          {t("auth.backToLogin")}
        </Link>
      </p>
    </main>
  );
}
