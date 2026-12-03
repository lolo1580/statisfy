import Link from "next/link";
import { cookies } from "next/headers";
import { getCurrentUser } from "@/lib/auth/dal";
import { logout } from "@/lib/auth/actions";
import { resendVerificationEmail } from "@/lib/actions/password-reset";
import { Nav } from "@/components/nav";
import { ActionForm } from "@/components/action-form";
import { CommandPalette } from "@/components/command-palette";
import { OpenObserveRum } from "@/components/openobserve-rum";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { ThemeStyle } from "@/components/theme-style";
import { getUserTheme } from "@/lib/themes/service";
import { getI18n } from "@/i18n/server";
import { getRumConfig, toClientRumConfig } from "@/lib/rum";
import { appName, appVersion } from "@/lib/env";
import { prisma } from "@/lib/db";
import { THEME_COOKIE, defaultTheme, isTheme } from "@/lib/theme";

export const dynamic = "force-dynamic";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  const autoTheme = await getUserTheme(user);
  const { locale, t } = await getI18n();
  const themeCookie = (await cookies()).get(THEME_COOKIE)?.value;
  const theme = isTheme(themeCookie) ? themeCookie : defaultTheme;
  const rum = await getRumConfig();

  // Badge d'action pour l'administrateur : demandes d'accès Spotify à traiter.
  const pendingRequests = user.isAdmin
    ? await prisma.user.count({ where: { spotifyAccessStatus: "pending" } })
    : 0;

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-6 sm:px-8 xl:max-w-7xl 3xl:max-w-[1720px] 4xl:max-w-[2000px]">
      {autoTheme ? <ThemeStyle palette={autoTheme} /> : null}
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2 focus:text-sm focus:text-accent focus:shadow-lg"
      >
        {t("nav.skipToContent")}
      </a>
      <header className="relative mb-6 flex flex-wrap items-center justify-between gap-3 sm:mb-8 sm:gap-4">
        <Link
          href="/dashboard"
          className="flex items-center gap-2 text-lg font-semibold tracking-tight"
        >
          <span aria-hidden>🎧</span>
          {appName}
        </Link>
        <Nav
          pendingCount={pendingRequests}
          isAdmin={user.isAdmin}
          theme={theme}
          locale={locale}
        />
        <div className="order-last w-full sm:order-none sm:max-w-2xl sm:flex-1">
          <CommandPalette isAdmin={user.isAdmin} />
        </div>
        <div className="hidden items-center gap-3 text-sm md:flex">
          <Link
            href="/studio"
            className="rounded-lg border border-border px-3 py-2 text-muted transition-colors hover:border-accent/40 hover:text-accent"
          >
            {t("studio.open")}
          </Link>
          {autoTheme ? null : <ThemeSwitcher current={theme} />}
          <LocaleSwitcher current={locale} />
          <form action={logout}>
            <button
              type="submit"
              className="rounded-lg border border-border px-3 py-2 text-muted transition-colors hover:border-danger/40 hover:text-danger"
            >
              {t("nav.logout")}
            </button>
          </form>
        </div>
      </header>
      {!user.emailVerifiedAt ? (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-violet/30 bg-violet/10 px-4 py-3 text-sm">
          <p className="text-muted">{t("auth.emailUnverified")}</p>
          <ActionForm
            action={resendVerificationEmail}
            buttonLabel={t("auth.resendVerification")}
            pendingLabel={t("auth.resetSending")}
            buttonClassName="rounded-lg border border-border px-3 py-1.5 text-xs text-muted transition-colors hover:border-accent/40 hover:text-accent disabled:opacity-50"
          />
        </div>
      ) : null}
      <OpenObserveRum config={rum ? toClientRumConfig(rum) : null} />
      <main id="main">{children}</main>
      <footer className="mt-12 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4 text-xs text-muted">
        <a
          href="https://www.spotify.com"
          target="_blank"
          rel="noreferrer"
          className="transition-colors hover:text-accent"
        >
          {t("shell.spotifyAttribution")}
        </a>
        <div className="flex items-center gap-3">
          <Link
            href="/api-docs"
            className="transition-colors hover:text-accent"
          >
            {t("apiDocs.title")}
          </Link>
          <span title={`${appName} ${appVersion}`}>v{appVersion}</span>
        </div>
      </footer>
    </div>
  );
}
