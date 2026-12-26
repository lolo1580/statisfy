import {
  clonePanelLayout,
  defaultPanelLayout,
  normalizePanelLayout,
  parsePanelLayout,
  serializePanelLayout,
  type PanelConfig,
  type PanelLayoutConfig,
  type PanelMeta,
} from "./panel-layout";

export const DASHBOARD_PANEL_IDS = [
  "stats",
  "records",
  "timeline",
  "topTracks",
  "topArtists",
  "topGenres",
  "rediscoveries",
] as const;

export type DashboardPanelId = (typeof DASHBOARD_PANEL_IDS)[number];
export type TimelineVariant = "area" | "bars" | "line";

export type DashboardPanelConfig = PanelConfig<
  DashboardPanelId,
  TimelineVariant
>;
export type DashboardConfig = PanelLayoutConfig<
  DashboardPanelId,
  TimelineVariant
>;
export type DashboardPanelMeta = PanelMeta<DashboardPanelId, TimelineVariant>;

export const DASHBOARD_PANEL_META: Record<
  DashboardPanelId,
  DashboardPanelMeta
> = {
  stats: { id: "stats", labelKey: "dashboard.panel.stats", span: "full" },
  records: { id: "records", labelKey: "dashboard.panel.records", span: "full" },
  timeline: {
    id: "timeline",
    labelKey: "dashboard.panel.timeline",
    span: "full",
    variants: ["area", "bars", "line"],
  },
  topTracks: {
    id: "topTracks",
    labelKey: "dashboard.panel.topTracks",
    span: "third",
  },
  topArtists: {
    id: "topArtists",
    labelKey: "dashboard.panel.topArtists",
    span: "third",
  },
  topGenres: {
    id: "topGenres",
    labelKey: "dashboard.panel.topGenres",
    span: "third",
  },
  rediscoveries: {
    id: "rediscoveries",
    labelKey: "dashboard.panel.rediscoveries",
    span: "full",
  },
};

export const DEFAULT_DASHBOARD_CONFIG = defaultPanelLayout(
  DASHBOARD_PANEL_IDS,
  DASHBOARD_PANEL_META,
);

export function cloneDefaultDashboardConfig(): DashboardConfig {
  return clonePanelLayout(DEFAULT_DASHBOARD_CONFIG);
}

export function normalizeDashboardConfig(input: unknown): DashboardConfig {
  return normalizePanelLayout(input, DASHBOARD_PANEL_IDS, DASHBOARD_PANEL_META);
}

export function parseDashboardConfig(
  raw: string | null | undefined,
): DashboardConfig {
  return parsePanelLayout(raw, DASHBOARD_PANEL_IDS, DASHBOARD_PANEL_META);
}

export function serializeDashboardConfig(config: DashboardConfig): string {
  return serializePanelLayout(
    config,
    DASHBOARD_PANEL_IDS,
    DASHBOARD_PANEL_META,
  );
}
