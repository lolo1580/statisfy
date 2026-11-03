import { describe, expect, it } from "vitest";
import {
  DEFAULT_HISTORY_CONFIG,
  HISTORY_PANEL_IDS,
  cloneDefaultHistoryConfig,
  normalizeHistoryConfig,
  parseHistoryConfig,
  serializeHistoryConfig,
} from "@/lib/history";

describe("configuration de l'historique", () => {
  it("applique l'ordre et les variantes par défaut", () => {
    const config = parseHistoryConfig(null);
    expect(config.panels.map((panel) => panel.id)).toEqual([
      ...HISTORY_PANEL_IDS,
    ]);
    expect(config.panels.every((panel) => panel.visible)).toBe(true);
    expect(config.panels.find((panel) => panel.id === "daily")?.variant).toBe(
      "area",
    );
  });

  it("conserve l'ordre, la visibilité et la variante", () => {
    const config = normalizeHistoryConfig({
      panels: [
        { id: "recent", visible: true },
        { id: "daily", visible: true, variant: "bars" },
        { id: "heatmap", visible: false },
      ],
    });
    expect(config.panels.slice(0, 3).map((panel) => panel.id)).toEqual([
      "recent",
      "daily",
      "heatmap",
    ]);
    expect(config.panels.find((panel) => panel.id === "heatmap")?.visible).toBe(
      false,
    );
    expect(config.panels.find((panel) => panel.id === "daily")?.variant).toBe(
      "bars",
    );
    expect(config.panels).toHaveLength(HISTORY_PANEL_IDS.length);
  });

  it("ignore les panneaux inconnus et les doublons", () => {
    const config = normalizeHistoryConfig({
      panels: [
        { id: "unknown" },
        { id: "hourly", visible: false },
        { id: "hourly", visible: true },
        null,
      ],
    });
    expect(config.panels.filter((panel) => panel.id === "hourly")).toHaveLength(
      1,
    );
    expect(config.panels[0]).toMatchObject({
      id: "hourly",
      visible: false,
    });
    expect(config.panels).toHaveLength(HISTORY_PANEL_IDS.length);
  });

  it("valide la variante du graphique quotidien", () => {
    const config = normalizeHistoryConfig({
      panels: [{ id: "daily", variant: "pie" }],
    });
    expect(config.panels.find((panel) => panel.id === "daily")?.variant).toBe(
      "area",
    );
    expect(
      config.panels.find((panel) => panel.id === "heatmap")?.variant,
    ).toBeUndefined();
  });

  it("sérialise de façon stable et ne partage pas le défaut", () => {
    const serialized = serializeHistoryConfig({
      version: 1,
      panels: [{ id: "heatmap", visible: false }],
    });
    expect(parseHistoryConfig(serialized).panels).toHaveLength(
      HISTORY_PANEL_IDS.length,
    );
    expect(serializeHistoryConfig(parseHistoryConfig(serialized))).toBe(
      serialized,
    );

    const clone = cloneDefaultHistoryConfig();
    clone.panels[0].visible = false;
    expect(DEFAULT_HISTORY_CONFIG.panels[0].visible).toBe(true);
  });
});
