"use client";

import { useActionState, useMemo, useState } from "react";
import { updateTimezone } from "@/lib/actions/connections";
import { useI18n } from "@/components/i18n-provider";
import { Feedback, inputClass } from "@/components/form-ui";

export type TimezoneState =
  { ok?: boolean; error?: string; message?: string } | undefined;

/**
 * Champ de fuseau horaire avec datalist (recherche native) et aperçu de
 * l'heure locale. Le select natif de plusieurs centaines d'options était
 * difficile à parcourir.
 */
export function TimezoneForm({
  timezones,
  defaultValue,
  locale,
}: {
  timezones: string[];
  defaultValue: string;
  locale: string;
}) {
  const { t } = useI18n();
  const [value, setValue] = useState(defaultValue);
  const [state, action, pending] = useActionState(
    async (_previous: TimezoneState, formData: FormData) =>
      updateTimezone(formData),
    undefined as TimezoneState,
  );

  const preview = useMemo(() => {
    try {
      return new Intl.DateTimeFormat(locale, {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: value,
      }).format(new Date());
    } catch {
      return null;
    }
  }, [locale, value]);

  return (
    <form action={action} className="flex flex-wrap items-end gap-3">
      <div className="min-w-[240px] flex-1">
        <label htmlFor="timezone" className="mb-1 block text-sm text-muted">
          {t("settings.timezone")}
        </label>
        <input
          id="timezone"
          name="timezone"
          list="timezone-options"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          autoComplete="off"
          spellCheck={false}
          className={inputClass}
        />
        <datalist id="timezone-options">
          {timezones.map((timeZone) => (
            <option key={timeZone} value={timeZone} />
          ))}
        </datalist>
        {preview ? (
          <p className="mt-1 text-xs text-muted">
            {t("settings.timezonePreview", { time: preview })}
          </p>
        ) : null}
      </div>
      <div className="flex flex-col items-end gap-1">
        <button
          type="submit"
          disabled={pending}
          className="rounded-lg border border-border px-4 py-2 text-sm transition-colors hover:border-accent/40 hover:text-accent disabled:opacity-50"
        >
          {pending ? t("settings.saving") : t("settings.save")}
        </button>
        <Feedback state={state} />
      </div>
    </form>
  );
}
