import { getCurrentUser } from "@/lib/auth/dal";
import {
  updateEmailNotifications,
  updateName,
} from "@/lib/actions/connections";
import { ChangePasswordForm } from "@/components/admin-forms";
import { ActionForm } from "@/components/action-form";
import { TimezoneForm } from "@/components/timezone-form";
import { inputClass } from "@/components/form-ui";
import { Card, SectionTitle } from "@/components/ui";
import { getI18n } from "@/i18n/server";

export const dynamic = "force-dynamic";

/** Réglages du compte : fuseau horaire et mot de passe. */
export default async function SettingsAccountPage() {
  const user = await getCurrentUser();
  const { locale, t } = await getI18n();

  const timezones =
    typeof Intl.supportedValuesOf === "function"
      ? Intl.supportedValuesOf("timeZone")
      : [user.timezone];

  return (
    <Card>
      <SectionTitle
        title={t("settings.account")}
        subtitle={`${user.name} · ${user.email}`}
      />
      <ActionForm
        action={updateName}
        className="mb-5 flex flex-wrap items-end gap-3"
        buttonLabel={t("settings.save")}
        pendingLabel={t("settings.saving")}
        buttonClassName="rounded-lg border border-border px-4 py-2 text-sm transition-colors hover:border-accent/40 hover:text-accent disabled:opacity-50"
      >
        <div className="min-w-[240px] flex-1">
          <label htmlFor="name" className="mb-1 block text-sm text-muted">
            {t("auth.name")}
          </label>
          <input
            id="name"
            name="name"
            required
            maxLength={80}
            defaultValue={user.name}
            className={inputClass}
          />
        </div>
      </ActionForm>
      <TimezoneForm
        timezones={timezones}
        defaultValue={user.timezone}
        locale={locale}
      />
      <ActionForm
        action={updateEmailNotifications}
        className="mt-5 flex flex-wrap items-center gap-3 border-t border-border pt-4"
        buttonLabel={t("settings.save")}
        pendingLabel={t("settings.saving")}
        buttonClassName="rounded-lg border border-border px-4 py-2 text-sm transition-colors hover:border-accent/40 hover:text-accent disabled:opacity-50"
      >
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="emailNotifications"
            defaultChecked={user.emailNotifications}
          />
          {t("settings.emailNotifications")}
        </label>
        <span className="text-xs text-muted">
          {t("settings.emailNotificationsHint")}
        </span>
      </ActionForm>
      <div className="mt-4 border-t border-border pt-4">
        <h3 className="text-sm font-medium">{t("settings.changePassword")}</h3>
        <ChangePasswordForm />
      </div>
    </Card>
  );
}
