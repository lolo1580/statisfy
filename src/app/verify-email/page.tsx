import Link from "next/link";
import { redirect } from "next/navigation";
import { consumeAuthToken } from "@/lib/auth/tokens";
import { getOptionalUser } from "@/lib/auth/dal";
import { prisma } from "@/lib/db";
import { logEvent } from "@/lib/log";
import { appName } from "@/lib/env";
import { getI18n } from "@/i18n/server";

export const dynamic = "force-dynamic";

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const { t } = await getI18n();
  const params = await searchParams;
  const token = typeof params.token === "string" ? params.token : null;
  const consumed = await consumeAuthToken(token, "email_verification");

  if (consumed) {
    await prisma.user.update({
      where: { id: consumed.userId },
      data: { emailVerifiedAt: new Date() },
    });
    await logEvent({
      level: "info",
      source: "auth",
      message: "Adresse e-mail vérifiée",
      userId: consumed.userId,
    });
    const current = await getOptionalUser();
    redirect(
      current?.id === consumed.userId ? "/dashboard" : "/login?verified=1",
    );
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6">
      <div className="text-center">
        <div className="mb-2 text-3xl" aria-hidden>
          🎧
        </div>
        <h1 className="text-2xl font-semibold tracking-tight">{appName}</h1>
      </div>
      <div className="mt-6 rounded-2xl border border-danger/30 bg-danger/10 p-6 text-center">
        <h2 className="text-lg font-semibold text-danger">
          {t("auth.verificationInvalidTitle")}
        </h2>
        <p className="mt-2 text-sm text-muted">
          {t("auth.verificationInvalid")}
        </p>
        <Link
          href="/login"
          className="mt-4 inline-block rounded-lg border border-border px-4 py-2 text-sm text-muted transition-colors hover:border-accent/40 hover:text-accent"
        >
          {t("auth.signIn")}
        </Link>
      </div>
    </main>
  );
}
