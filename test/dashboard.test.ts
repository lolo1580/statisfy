import { describe, expect, it } from "vitest";
import {
  DASHBOARD_PANEL_IDS,
  DEFAULT_DASHBOARD_CONFIG,
  cloneDefaultDashboardConfig,
  normalizeDashboardConfig,
  parseDashboardConfig,
  serializeDashboardConfig,
} from "@/lib/dashboard";

describe("configuration du tableau de bord", () => {
  it("renvoie l'ordre par défaut quand rien n'est enregistré", () => {
    const config = parseDashboardConfig(null);
    expect(config.panels.map((panel) => panel.id)).toEqual([
      ...DASHBOARD_PANEL_IDS,
    ]);
    expect(config.panels.every((panel) => panel.visible)).toBe(true);
    expect(
      config.panels.find((panel) => panel.id === "timeline")?.variant,
    ).toBe("area");
  });

  it("conserve l'ordre, la visibilité et la variante demandés", () => {
    const config = normalizeDashboardConfig({
      panels: [
        { id: "timeline", visible: true, variant: "bars" },
        { id: "topArtists", visible: false },
        { id: "stats", visible: true },
      ],
    });
    expect(config.panels.slice(0, 3).map((panel) => panel.id)).toEqual([
      "timeline",
      "topArtists",
      "stats",
    ]);
    expect(
      config.panels.find((panel) => panel.id === "topArtists")?.visible,
    ).toBe(false);
    expect(
      config.panels.find((panel) => panel.id === "timeline")?.variant,
    ).toBe("bars");
    // Les panneaux manquants sont rajoutés à la fin.
    expect(config.panels).toHaveLength(DASHBOARD_PANEL_IDS.length);
    expect(config.panels.at(-1)?.id).toBe("rediscoveries");
  });

  it("ignore les panneaux inconnus et les doublons", () => {
    const config = normalizeDashboardConfig({
      panels: [
        { id: "nope", visible: false },
        { id: "stats", visible: false },
        { id: "stats", visible: true },
        "bad",
        null,
      ],
    });
    expect(config.panels[0]).toMatchObject({ id: "stats", visible: false });
    expect(config.panels.filter((panel) => panel.id === "stats")).toHaveLength(
      1,
    );
    expect(config.panels).toHaveLength(DASHBOARD_PANEL_IDS.length);
  });

  it("valide les variantes et retombe sur la première autorisée", () => {
    const config = normalizeDashboardConfig({
      panels: [{ id: "timeline", variant: "pie" }],
    });
    expect(
      config.panels.find((panel) => panel.id === "timeline")?.variant,
    ).toBe("area");
    // Les panneaux sans variante n'en reçoivent pas.
    expect(
      config.panels.find((panel) => panel.id === "records")?.variant,
    ).toBeUndefined();
  });

  it("accepte une chaîne JSON et retombe sur le défaut si elle est invalide", () => {
    const parsed = normalizeDashboardConfig(
      JSON.stringify({ panels: [{ id: "records", visible: false }] }),
    );
    expect(parsed.panels[0]).toMatchObject({
      id: "records",
      visible: false,
    });
    expect(normalizeDashboardConfig("{not json")).toEqual(
      cloneDefaultDashboardConfig(),
    );
  });

  it("sérialise une configuration normalisée et stable", () => {
    const serialized = serializeDashboardConfig({
      version: 1,
      panels: [{ id: "stats", visible: true }],
    });
    const roundTrip = parseDashboardConfig(serialized);
    expect(roundTrip.panels).toHaveLength(DASHBOARD_PANEL_IDS.length);
    expect(serializeDashboardConfig(roundTrip)).toBe(serialized);
    // Le clone par défaut ne partage pas ses objets avec la constante.
    const clone = cloneDefaultDashboardConfig();
    clone.panels[0].visible = false;
    expect(DEFAULT_DASHBOARD_CONFIG.panels[0].visible).toBe(true);
  });
});
