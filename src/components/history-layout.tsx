"use client";

import type { ReactNode } from "react";
import { LayoutEditor } from "@/components/layout-editor";
import { saveHistoryConfig } from "@/lib/actions/history";
import {
  HISTORY_PANEL_META,
  cloneDefaultHistoryConfig,
  type HistoryConfig,
  type HistoryPanelConfig,
  type HistoryPanelId,
} from "@/lib/history";
import { useI18n } from "@/components/i18n-provider";
import { Card, SectionTitle } from "@/components/ui";
import { AreaChart, BarsChart } from "@/components/charts";

type NonDailyPanelId = Exclude<HistoryPanelId, "daily">;

export type HistoryPoint = { label: string; value: number; title?: string };

export function HistoryLayout({
  initialConfig,
  panels,
  daily,
  available,
}: {
  initialConfig: HistoryConfig;
  panels: Record<NonDailyPanelId, ReactNode>;
  daily: { points: HistoryPoint[] };
  available: readonly HistoryPanelId[];
}) {
  return (
    <LayoutEditor
      initialConfig={initialConfig}
      metas={HISTORY_PANEL_META}
      defaultConfig={cloneDefaultHistoryConfig()}
      save={saveHistoryConfig}
      available={available}
      renderPanel={(panel) =>
        panel.id === "daily" ? (
          <DailyPanel panel={panel} points={daily.points} />
        ) : (
          panels[panel.id]
        )
      }
    />
  );
}

function DailyPanel({
  panel,
  points,
}: {
  panel: HistoryPanelConfig;
  points: HistoryPoint[];
}) {
  const { t } = useI18n();
  const variant = panel.variant ?? "area";
  return (
    <Card>
      <SectionTitle title={t("history.daily")} />
      {variant === "bars" ? (
        <BarsChart
          bars={points.map((point) => ({
            label: point.label,
            value: point.value,
            fullLabel: point.title,
          }))}
          variant="duration"
        />
      ) : (
        <AreaChart points={points} showArea={variant !== "line"} />
      )}
    </Card>
  );
}
