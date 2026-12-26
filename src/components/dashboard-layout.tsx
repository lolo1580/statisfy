"use client";

import type { ReactNode } from "react";
import { LayoutEditor } from "@/components/layout-editor";
import { saveDashboardConfig } from "@/lib/actions/dashboard";
import {
  DASHBOARD_PANEL_META,
  cloneDefaultDashboardConfig,
  type DashboardConfig,
  type DashboardPanelConfig,
  type DashboardPanelId,
} from "@/lib/dashboard";
import { useI18n } from "@/components/i18n-provider";
import { Card, SectionTitle } from "@/components/ui";
import { AreaChart, BarsChart } from "@/components/charts";

type NonTimelinePanelId = Exclude<DashboardPanelId, "timeline">;

export type TimelinePoint = { label: string; value: number; title?: string };

export function DashboardLayout({
  initialConfig,
  panels,
  timeline,
}: {
  initialConfig: DashboardConfig;
  panels: Record<NonTimelinePanelId, ReactNode>;
  timeline: { points: TimelinePoint[]; singleDay: boolean };
}) {
  return (
    <LayoutEditor
      initialConfig={initialConfig}
      metas={DASHBOARD_PANEL_META}
      defaultConfig={cloneDefaultDashboardConfig()}
      save={saveDashboardConfig}
      renderPanel={(panel) =>
        panel.id === "timeline" ? (
          <TimelinePanel panel={panel} timeline={timeline} />
        ) : (
          panels[panel.id]
        )
      }
    />
  );
}

function TimelinePanel({
  panel,
  timeline,
}: {
  panel: DashboardPanelConfig;
  timeline: { points: TimelinePoint[]; singleDay: boolean };
}) {
  const { t } = useI18n();
  const variant = panel.variant ?? "area";
  return (
    <Card>
      <SectionTitle
        title={t("dash.overTime")}
        subtitle={
          timeline.singleDay ? t("dash.hourlyTime") : t("dash.dailyTime")
        }
      />
      {variant === "bars" ? (
        <BarsChart
          bars={timeline.points.map((point) => ({
            label: point.label,
            value: point.value,
            fullLabel: point.title,
          }))}
          variant="duration"
        />
      ) : (
        <AreaChart points={timeline.points} showArea={variant !== "line"} />
      )}
    </Card>
  );
}
