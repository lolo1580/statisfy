"use client";

import { useI18n } from "@/components/i18n-provider";
import type { ThemePalette } from "@/lib/themes/types";

/**
 * Aperçu compact du dashboard avec les tokens de la palette. Statique : il ne
 * charge aucune donnée réelle, il sert uniquement à comparer les ambiances.
 */
export function ThemePreview({
  palette,
  label,
}: {
  palette: ThemePalette;
  label: string;
}) {
  const { tokens } = palette;
  const { t } = useI18n();
  return (
    <div
      className="rounded-xl border p-4"
      style={{
        background: tokens.background,
        borderColor: tokens.border,
        color: tokens.foreground,
      }}
    >
      <div
        className="mb-3 flex items-center justify-between gap-2 text-[11px]"
        style={{ color: tokens.muted }}
      >
        <span>{t("studio.preview")}</span>
        <b style={{ color: tokens.foreground }}>{label}</b>
      </div>
      <div className="grid grid-cols-4 gap-2">
        {[
          ["19 h", t("dash.metricTime")],
          ["527", t("dash.metricPlays")],
          ["6", t("dash.artists")],
          ["60 j", t("records.currentStreak")],
        ].map(([value, name]) => (
          <div
            key={name}
            className="rounded-lg border p-2"
            style={{
              background: tokens.surface,
              borderColor: tokens.border,
            }}
          >
            <b className="block text-sm">{value}</b>
            <span
              className="text-[9px] uppercase tracking-wide"
              style={{ color: tokens.muted }}
            >
              {name}
            </span>
          </div>
        ))}
      </div>
      <div
        className="mt-2 rounded-lg border p-2"
        style={{ background: tokens.surface, borderColor: tokens.border }}
      >
        <svg
          viewBox="0 0 200 45"
          preserveAspectRatio="none"
          className="h-14 w-full"
        >
          <path
            d="M0,38 C20,36 28,24 45,28 C65,32 75,14 95,20 C115,26 125,10 145,16 C165,22 175,6 200,10 L200,45 L0,45 Z"
            fill={tokens.accent}
            opacity="0.16"
          />
          <path
            d="M0,38 C20,36 28,24 45,28 C65,32 75,14 95,20 C115,26 125,10 145,16 C165,22 175,6 200,10"
            fill="none"
            stroke={tokens.accent}
            strokeWidth="2"
          />
        </svg>
      </div>
    </div>
  );
}
