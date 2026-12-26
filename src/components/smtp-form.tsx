"use client";

import { useActionState } from "react";
import {
  saveSmtpAction,
  testSmtpAction,
  type SmtpState,
} from "@/lib/actions/smtp";
import { useI18n } from "@/components/i18n-provider";
import { Feedback, inputClass } from "@/components/form-ui";
import type { SmtpSettings } from "@/lib/email/config";

type FormSettings = Omit<SmtpSettings, "password">;

/** Formulaire d'administration SMTP (les secrets ne sont jamais réaffichés). */
export function SmtpForm({
  settings,
  hasPassword,
  forcedOff,
}: {
  settings: FormSettings;
  hasPassword: boolean;
  forcedOff: boolean;
}) {
  const { t } = useI18n();
  const [saveState, saveAction, saving] = useActionState<SmtpState, FormData>(
    saveSmtpAction,
    undefined,
  );
  const [testState, testAction, testing] = useActionState<SmtpState, FormData>(
    testSmtpAction,
    undefined,
  );

  return (
    <form action={saveAction} className="space-y-4">
      {forcedOff ? (
        <p className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">
          {t("admin.smtpForcedOff")}
        </p>
      ) : null}

      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="enabled"
          defaultChecked={settings.enabled && !forcedOff}
          disabled={forcedOff}
        />
        {t("admin.smtpEnable")}
      </label>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-xs text-muted sm:col-span-2">
          <span>{t("admin.smtpHost")}</span>
          <input
            name="host"
            defaultValue={settings.host}
            placeholder="smtp.example.com"
            className={inputClass}
          />
        </label>
        <label className="space-y-1 text-xs text-muted">
          <span>{t("admin.smtpPort")}</span>
          <input
            type="number"
            name="port"
            min={1}
            max={65535}
            defaultValue={settings.port}
            className={inputClass}
          />
        </label>
        <div className="flex flex-col justify-end gap-2 text-sm">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              name="secure"
              defaultChecked={settings.secure}
            />
            {t("admin.smtpSecure")}
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              name="requireTls"
              defaultChecked={settings.requireTls}
            />
            {t("admin.smtpRequireTls")}
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              name="rejectUnauthorized"
              defaultChecked={settings.rejectUnauthorized}
            />
            {t("admin.smtpRejectUnauthorized")}
          </label>
        </div>
        <label className="space-y-1 text-xs text-muted">
          <span>{t("admin.smtpUser")}</span>
          <input
            name="user"
            defaultValue={settings.user}
            autoComplete="off"
            className={inputClass}
          />
        </label>
        <label className="space-y-1 text-xs text-muted">
          <span>{t("admin.smtpPassword")}</span>
          <input
            type="password"
            name="password"
            defaultValue=""
            autoComplete="new-password"
            placeholder={hasPassword ? "••••••••" : undefined}
            className={inputClass}
          />
          <span className="block text-[11px] text-muted">
            {t("admin.smtpPasswordHint")}
          </span>
        </label>
        <label className="space-y-1 text-xs text-muted">
          <span>{t("admin.smtpFromName")}</span>
          <input
            name="fromName"
            defaultValue={settings.fromName}
            className={inputClass}
          />
        </label>
        <label className="space-y-1 text-xs text-muted">
          <span>{t("admin.smtpFromEmail")}</span>
          <input
            type="email"
            name="fromEmail"
            defaultValue={settings.fromEmail}
            placeholder="statisfy@example.com"
            className={inputClass}
          />
        </label>
        <label className="space-y-1 text-xs text-muted sm:col-span-2">
          <span>{t("admin.smtpReplyTo")}</span>
          <input
            type="email"
            name="replyTo"
            defaultValue={settings.replyTo}
            className={inputClass}
          />
        </label>
      </div>

      <Feedback state={saveState} />

      <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
        <button
          type="submit"
          disabled={saving || forcedOff}
          className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-on-accent transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {saving ? t("admin.smtpSaving") : t("admin.smtpSave")}
        </button>
        <label className="flex min-w-[220px] flex-1 items-center gap-2 text-xs text-muted">
          <span className="whitespace-nowrap">{t("admin.smtpTestTo")}</span>
          <input
            type="email"
            name="testTo"
            placeholder={settings.fromEmail || "you@example.com"}
            className={inputClass}
          />
        </label>
        <button
          type="submit"
          formAction={testAction}
          disabled={testing || forcedOff}
          className="rounded-lg border border-border px-4 py-2 text-sm transition-colors hover:border-accent/40 hover:text-accent disabled:opacity-50"
        >
          {testing ? t("admin.smtpTesting") : t("admin.smtpTest")}
        </button>
      </div>
      <Feedback state={testState} />
    </form>
  );
}
