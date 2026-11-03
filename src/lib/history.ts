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

export const HISTORY_PANEL_IDS = [
  "heatmap",
  "daily",
  "hourly",
  "weekdayHour",
  "behavior",
  "recent",
] as const;

export type HistoryPanelId = (typeof HISTORY_PANEL_IDS)[number];
export type HistoryVariant = "area" | "bars" | "line";

export type HistoryPanelConfig = PanelConfig<HistoryPanelId, HistoryVariant>;
export type HistoryConfig = PanelLayoutConfig<HistoryPanelId, HistoryVariant>;
export type HistoryPanelMeta = PanelMeta<HistoryPanelId, HistoryVariant>;

export const HISTORY_PANEL_META: Record<HistoryPanelId, HistoryPanelMeta> = {
  heatmap: {
    id: "heatmap",
    labelKey: "history.panel.heatmap",
    span: "full",
  },
  daily: {
    id: "daily",
    labelKey: "history.panel.daily",
    span: "full",
    variants: ["area", "bars", "line"],
  },
  hourly: {
    id: "hourly",
    labelKey: "history.panel.hourly",
    span: "full",
  },
  weekdayHour: {
    id: "weekdayHour",
    labelKey: "history.panel.weekdayHour",
    span: "full",
  },
  behavior: {
    id: "behavior",
    labelKey: "history.panel.behavior",
    span: "full",
  },
  recent: {
    id: "recent",
    labelKey: "history.panel.recent",
    span: "full",
  },
};

export const DEFAULT_HISTORY_CONFIG = defaultPanelLayout(
  HISTORY_PANEL_IDS,
  HISTORY_PANEL_META,
);

export function cloneDefaultHistoryConfig(): HistoryConfig {
  return clonePanelLayout(DEFAULT_HISTORY_CONFIG);
}

export function normalizeHistoryConfig(input: unknown): HistoryConfig {
  return normalizePanelLayout(input, HISTORY_PANEL_IDS, HISTORY_PANEL_META);
}

export function parseHistoryConfig(
  raw: string | null | undefined,
): HistoryConfig {
  return parsePanelLayout(raw, HISTORY_PANEL_IDS, HISTORY_PANEL_META);
}

export function serializeHistoryConfig(config: HistoryConfig): string {
  return serializePanelLayout(config, HISTORY_PANEL_IDS, HISTORY_PANEL_META);
}
