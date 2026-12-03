"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useI18n } from "@/components/i18n-provider";
import { useToast } from "@/components/toast";
import { Feedback } from "@/components/form-ui";
import { Card, SectionTitle } from "@/components/ui";
import { ThemePreview } from "@/components/theme-preview";
import { saveThemeConfig } from "@/lib/actions/theme";
import {
  GENRE_OPTIONS,
  MIX_EXAMPLES,
  SEASON_OPTIONS,
  mixPalette,
} from "@/lib/themes/palettes";
import { resolveTheme } from "@/lib/themes/resolve";
import type {
  GenreFamily,
  Season,
  ThemeConfig,
  ThemeMode,
  ThemePalette,
} from "@/lib/themes/types";

type CardOption = { palette: ThemePalette; label: string; sub: string };

function labelFor(palette: ThemePalette, t: (key: string) => string): string {
  const [kind, first, second] = palette.id.split(":");
  if (kind === "season" && first) return t(`studio.season.${first}`);
  if (kind === "genre" && first) return t(`studio.genre.${first}`);
  if (kind === "mix" && first && second) {
    return `${t(`studio.season.${first}`)} · ${t(`studio.genre.${second}`)}`;
  }
  return palette.id;
}

export function ThemeStudio({
  initialConfig,
  season,
  genre,
  genreShares,
}: {
  initialConfig: ThemeConfig;
  season: Season;
  genre: GenreFamily | null;
  genreShares: Array<{ genre: string; percent: number }>;
}) {
  const { t } = useI18n();
  const { toast } = useToast();
  const router = useRouter();
  const [config, setConfig] = useState(initialConfig);
  const [feedback, setFeedback] = useState<
    { error?: string; message?: string } | undefined
  >();
  const [pending, startTransition] = useTransition();

  const preview = useMemo(
    () => resolveTheme({ ...config, enabled: true }, season, genre),
    [config, season, genre],
  );

  const cards = useMemo<CardOption[]>(() => {
    if (config.mode === "season") {
      return SEASON_OPTIONS.map((option) => ({
        palette: option.palette,
        label: t(option.labelKey),
        sub: t("studio.mode.season"),
      }));
    }
    if (config.mode === "genre") {
      return GENRE_OPTIONS.map((option) => ({
        palette: option.palette,
        label: t(option.labelKey),
        sub: t("studio.mode.genre"),
      }));
    }
    return MIX_EXAMPLES.map((example) => ({
      palette: mixPalette(example.season, example.genre),
      label: `${t(`studio.season.${example.season}`)} · ${t(`studio.genre.${example.genre}`)}`,
      sub: t("studio.mode.mix"),
    }));
  }, [config.mode, t]);

  const current = preview ?? cards[0]?.palette;
  const currentLabel = current ? labelFor(current, t) : "";
  const reason =
    genreShares.length > 0
      ? `${t("studio.reason")} : ${genreShares
          .map((item) => `${item.genre} ${item.percent} %`)
          .join(" · ")}`
      : t("studio.noData");

  const setMode = (mode: ThemeMode) => {
    setFeedback(undefined);
    setConfig((value) => ({
      ...value,
      enabled: true,
      mode,
      frozen: false,
      paletteId: null,
    }));
  };

  const choose = (palette: ThemePalette) => {
    setFeedback(undefined);
    setConfig((value) => ({
      ...value,
      enabled: true,
      frozen: true,
      paletteId: palette.id,
    }));
  };

  const freeze = () => {
    if (!current) return;
    setFeedback(undefined);
    setConfig((value) => ({
      ...value,
      enabled: true,
      frozen: true,
      paletteId: current.id,
    }));
  };

  const resumeAuto = () => {
    setFeedback(undefined);
    setConfig((value) => ({
      ...value,
      enabled: true,
      frozen: false,
      paletteId: null,
    }));
  };

  const toggleEnabled = () => {
    setFeedback(undefined);
    setConfig((value) => ({
      ...value,
      enabled: !value.enabled,
      frozen: value.enabled ? false : value.frozen,
    }));
  };

  const save = () => {
    setFeedback(undefined);
    startTransition(async () => {
      const result = await saveThemeConfig(config);
      if (result.error) {
        setFeedback({ error: result.error });
        return;
      }
      if (result.config) setConfig(result.config);
      toast(t("studio.saved"));
      router.refresh();
    });
  };

  return (
    <Card>
      <SectionTitle
        title={t("studio.title")}
        subtitle={t("studio.subtitle")}
        action={
          <button
            type="button"
            onClick={toggleEnabled}
            className={`rounded-lg border px-3 py-1.5 text-xs transition-colors ${
              config.enabled
                ? "border-accent/40 bg-accent-soft text-accent"
                : "border-border text-muted hover:border-accent/40 hover:text-accent"
            }`}
          >
            {config.enabled ? t("studio.disable") : t("studio.enable")}
          </button>
        }
      />

      <div className="space-y-5">
        <div
          role="group"
          aria-label={t("studio.mode")}
          className="inline-flex rounded-lg border border-border bg-surface-2 p-0.5"
        >
          {(
            [
              ["season", t("studio.mode.season")],
              ["genre", t("studio.mode.genre")],
              ["mix", t("studio.mode.mix")],
            ] as const
          ).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              aria-pressed={config.mode === mode}
              onClick={() => setMode(mode)}
              className={`rounded-md px-3 py-1.5 text-xs transition-colors ${
                config.mode === mode
                  ? "bg-accent-soft font-semibold text-accent"
                  : "text-muted hover:text-foreground"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="rounded-xl border border-accent/25 bg-accent-soft/40 p-4">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">
            {t("studio.current")}
          </p>
          <p className="mt-1 text-lg font-semibold tracking-tight">
            {currentLabel}
          </p>
          <p className="mt-1 text-xs text-muted">{reason}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={freeze}
              className="rounded-lg border border-border px-3 py-1.5 text-xs text-muted transition-colors hover:border-accent/40 hover:text-accent"
            >
              {t("studio.freeze")}
            </button>
            <button
              type="button"
              onClick={resumeAuto}
              className="rounded-lg border border-border px-3 py-1.5 text-xs text-muted transition-colors hover:border-accent/40 hover:text-accent"
            >
              {t("studio.auto")}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {cards.map((card) => {
            const active =
              config.frozen && config.paletteId === card.palette.id;
            return (
              <button
                key={card.palette.id}
                type="button"
                aria-pressed={active}
                onClick={() => choose(card.palette)}
                className={`rounded-xl border p-2 text-left transition-colors ${
                  active
                    ? "border-accent ring-2 ring-accent/20"
                    : "border-border hover:border-accent/40"
                }`}
              >
                <div
                  className="mb-2 h-12 rounded-lg border border-white/10"
                  style={{
                    background: `linear-gradient(135deg, ${card.palette.tokens.background}, ${card.palette.tokens.surface})`,
                  }}
                >
                  <span
                    className="ml-2 mt-2 block h-5 w-5 rounded-full"
                    style={{ background: card.palette.tokens.accent }}
                  />
                </div>
                <b className="block truncate text-xs">{card.label}</b>
                <span className="block text-[10px] text-muted">{card.sub}</span>
              </button>
            );
          })}
        </div>

        {current ? (
          <ThemePreview palette={current} label={currentLabel} />
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <Link
            href="/dashboard"
            className="text-xs text-muted transition-colors hover:text-accent"
          >
            {t("studio.viewDashboard")}
          </Link>
          <div className="flex items-center gap-2">
            <Feedback state={feedback} />
            <button
              type="button"
              onClick={save}
              disabled={pending}
              className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-on-accent transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {pending ? t("settings.saving") : t("studio.save")}
            </button>
          </div>
        </div>
      </div>
    </Card>
  );
}
