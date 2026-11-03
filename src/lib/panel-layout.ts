/**
 * Socle commun des dispositions personnalisables (tableau de bord, historique).
 * Aucun accès base ici : la lecture/écriture est faite par les actions.
 */

export type PanelSpan = "full" | "third";

export type PanelConfig<
  Id extends string = string,
  V extends string = string,
> = {
  id: Id;
  visible: boolean;
  variant?: V;
};

export type PanelLayoutConfig<
  Id extends string = string,
  V extends string = string,
> = {
  version: 1;
  panels: PanelConfig<Id, V>[];
};

export type PanelMeta<Id extends string = string, V extends string = string> = {
  id: Id;
  labelKey: string;
  /** Largeur dans la grille de bureau. */
  span: PanelSpan;
  variants?: readonly V[];
};

export type LayoutSaveResult<
  Id extends string = string,
  V extends string = string,
> = {
  ok?: boolean;
  error?: string;
  config?: PanelLayoutConfig<Id, V>;
};

export function defaultPanelLayout<Id extends string, V extends string>(
  order: readonly Id[],
  metas: Record<Id, PanelMeta<Id, V>>,
): PanelLayoutConfig<Id, V> {
  return {
    version: 1,
    panels: order.map((id) => ({
      id,
      visible: true,
      variant: metas[id].variants?.[0],
    })),
  };
}

export function clonePanelLayout<Id extends string, V extends string>(
  config: PanelLayoutConfig<Id, V>,
): PanelLayoutConfig<Id, V> {
  return {
    version: 1,
    panels: config.panels.map((panel) => ({ ...panel })),
  };
}

function normalizeVariant<Id extends string, V extends string>(
  value: unknown,
  meta: PanelMeta<Id, V>,
): V | undefined {
  if (!meta.variants) return undefined;
  return typeof value === "string" &&
    (meta.variants as readonly string[]).includes(value)
    ? (value as V)
    : meta.variants[0];
}

/**
 * Normalise une configuration inconnue : ignore les panneaux inconnus, les
 * doublons, rétablit les panneaux manquants et valide les variantes.
 */
export function normalizePanelLayout<Id extends string, V extends string>(
  input: unknown,
  order: readonly Id[],
  metas: Record<Id, PanelMeta<Id, V>>,
): PanelLayoutConfig<Id, V> {
  let value = input;
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      return defaultPanelLayout(order, metas);
    }
  }

  const rawPanels =
    value &&
    typeof value === "object" &&
    Array.isArray((value as { panels?: unknown }).panels)
      ? ((value as { panels: unknown[] }).panels ?? [])
      : [];

  const seen = new Set<Id>();
  const panels: PanelConfig<Id, V>[] = [];

  for (const raw of rawPanels) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Record<string, unknown>;
    const id = item.id;
    if (
      typeof id !== "string" ||
      !Object.prototype.hasOwnProperty.call(metas, id) ||
      seen.has(id as Id)
    ) {
      continue;
    }
    const panelId = id as Id;
    const meta = metas[panelId];
    seen.add(panelId);
    panels.push({
      id: panelId,
      visible: typeof item.visible === "boolean" ? item.visible : true,
      variant: normalizeVariant(item.variant, meta),
    });
  }

  for (const id of order) {
    if (seen.has(id)) continue;
    panels.push({
      id,
      visible: true,
      variant: metas[id].variants?.[0],
    });
  }

  return { version: 1, panels };
}

export function parsePanelLayout<Id extends string, V extends string>(
  raw: string | null | undefined,
  order: readonly Id[],
  metas: Record<Id, PanelMeta<Id, V>>,
): PanelLayoutConfig<Id, V> {
  return raw
    ? normalizePanelLayout(raw, order, metas)
    : defaultPanelLayout(order, metas);
}

export function serializePanelLayout<Id extends string, V extends string>(
  config: PanelLayoutConfig<Id, V>,
  order: readonly Id[],
  metas: Record<Id, PanelMeta<Id, V>>,
): string {
  return JSON.stringify(normalizePanelLayout(config, order, metas));
}
