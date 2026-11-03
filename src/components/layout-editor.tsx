"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useI18n } from "@/components/i18n-provider";
import { useToast } from "@/components/toast";
import {
  clonePanelLayout,
  type LayoutSaveResult,
  type PanelConfig,
  type PanelLayoutConfig,
  type PanelMeta,
} from "@/lib/panel-layout";

type LayoutEditorProps<Id extends string, V extends string> = {
  initialConfig: PanelLayoutConfig<Id, V>;
  metas: Record<Id, PanelMeta<Id, V>>;
  defaultConfig: PanelLayoutConfig<Id, V>;
  renderPanel: (panel: PanelConfig<Id, V>) => ReactNode;
  save: (config: PanelLayoutConfig<Id, V>) => Promise<LayoutSaveResult<Id, V>>;
  /** Panneaux indisponibles pour la période courante. */
  available?: readonly Id[];
};

/**
 * Éditeur de disposition commun : masquer/afficher, réordonner par
 * glisser-déposer ou avec les flèches, et choisir la variante d'un graphique.
 */
export function LayoutEditor<Id extends string, V extends string>({
  initialConfig,
  metas,
  defaultConfig,
  renderPanel,
  save,
  available,
}: LayoutEditorProps<Id, V>) {
  const { t } = useI18n();
  const { toast } = useToast();
  const router = useRouter();
  const [config, setConfig] = useState(initialConfig);
  const [saved, setSaved] = useState(initialConfig);
  const [editing, setEditing] = useState(false);
  const [dragged, setDragged] = useState<Id | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const isAvailable = (id: Id) => !available || available.includes(id);
  const availablePanels = config.panels.filter((panel) =>
    isAvailable(panel.id),
  );

  const update = (id: Id, patch: Partial<PanelConfig<Id, V>>) => {
    setConfig((current) => ({
      ...current,
      panels: current.panels.map((panel) =>
        panel.id === id ? { ...panel, ...patch } : panel,
      ),
    }));
  };

  const move = (id: Id, direction: -1 | 1) => {
    setConfig((current) => {
      // On ne déplace qu'entre panneaux disponibles : les panneaux absents de
      // la période courante ne doivent pas créer de saut invisible.
      const visible = current.panels.filter((panel) => isAvailable(panel.id));
      const index = visible.findIndex((panel) => panel.id === id);
      const target = visible[index + direction];
      if (index < 0 || !target) return current;
      const from = current.panels.findIndex((panel) => panel.id === id);
      const to = current.panels.findIndex((panel) => panel.id === target.id);
      if (from < 0 || to < 0) return current;
      const next = [...current.panels];
      [next[from], next[to]] = [next[to], next[from]];
      return { ...current, panels: next };
    });
  };

  const dropOn = (targetId: Id) => {
    if (!dragged || dragged === targetId) {
      setDragged(null);
      return;
    }
    setConfig((current) => {
      const from = current.panels.findIndex((panel) => panel.id === dragged);
      let to = current.panels.findIndex((panel) => panel.id === targetId);
      if (from < 0 || to < 0) return current;
      const next = [...current.panels];
      const [item] = next.splice(from, 1);
      if (from < to) to -= 1;
      next.splice(to, 0, item);
      return { ...current, panels: next };
    });
    setDragged(null);
  };

  const saveLayout = () => {
    setError(null);
    startTransition(async () => {
      try {
        const result = await save(config);
        if (result.error) {
          setError(result.error);
          return;
        }
        const next = result.config ?? config;
        setConfig(next);
        setSaved(next);
        setEditing(false);
        toast(t("layout.saved"));
        router.refresh();
      } catch {
        setError(t("err.actionFailed"));
      }
    });
  };

  const cancel = () => {
    setConfig(saved);
    setError(null);
    setEditing(false);
    setDragged(null);
  };

  const reset = () => {
    setConfig(clonePanelLayout(defaultConfig));
    setError(null);
  };

  const shownPanels = availablePanels.filter(
    (panel) => editing || panel.visible,
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-end gap-2">
        {!editing ? (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="rounded-lg border border-border px-3 py-1.5 text-xs text-muted transition-colors hover:border-accent/40 hover:text-accent"
          >
            {t("layout.customize")}
          </button>
        ) : (
          <div className="flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-accent/30 bg-accent-soft/60 px-3 py-2">
            <p className="text-xs text-muted">{t("layout.customizeHint")}</p>
            <div className="flex flex-wrap items-center gap-2">
              {error ? (
                <span role="alert" className="text-xs text-danger">
                  {error}
                </span>
              ) : null}
              <button
                type="button"
                onClick={reset}
                disabled={pending}
                className="rounded-lg border border-border px-3 py-1.5 text-xs text-muted transition-colors hover:border-accent/40 hover:text-accent disabled:opacity-50"
              >
                {t("layout.reset")}
              </button>
              <button
                type="button"
                onClick={cancel}
                disabled={pending}
                className="rounded-lg border border-border px-3 py-1.5 text-xs text-muted transition-colors hover:border-accent/40 hover:text-accent disabled:opacity-50"
              >
                {t("layout.cancel")}
              </button>
              <button
                type="button"
                onClick={saveLayout}
                disabled={pending}
                className="rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-on-accent transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {pending ? t("settings.saving") : t("layout.save")}
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {shownPanels.map((panel) => {
          const meta = metas[panel.id];
          const index = availablePanels.findIndex(
            (item) => item.id === panel.id,
          );
          const panelClass =
            meta.span === "full" ? "lg:col-span-3" : "lg:col-span-1";
          return (
            <div
              key={panel.id}
              draggable={editing}
              onDragStart={() => setDragged(panel.id)}
              onDragEnd={() => setDragged(null)}
              onDragOver={(event) => {
                if (editing) event.preventDefault();
              }}
              onDrop={(event) => {
                event.preventDefault();
                dropOn(panel.id);
              }}
              className={`${panelClass} ${
                editing
                  ? "rounded-2xl border border-dashed border-border p-2"
                  : ""
              } ${!panel.visible ? "opacity-60" : ""}`}
            >
              {editing ? (
                <div className="mb-2 flex flex-wrap items-center gap-2 rounded-lg bg-surface-2 px-2 py-1.5 text-xs">
                  <span
                    className="cursor-grab select-none text-muted"
                    title={t("layout.drag")}
                    aria-hidden
                  >
                    ⠿
                  </span>
                  <span className="min-w-0 flex-1 truncate font-medium">
                    {t(meta.labelKey)}
                  </span>
                  {meta.variants ? (
                    <label className="flex items-center gap-1 text-muted">
                      <span className="sr-only">
                        {t("layout.chartType")} — {t(meta.labelKey)}
                      </span>
                      <select
                        value={panel.variant ?? meta.variants[0]}
                        onChange={(event) =>
                          update(panel.id, {
                            variant: event.target.value as V,
                          })
                        }
                        className="rounded border border-border bg-surface px-1.5 py-1 text-[11px] text-foreground"
                      >
                        {meta.variants.map((variant) => (
                          <option key={variant} value={variant}>
                            {t(`layout.variant.${variant}`)}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : null}
                  <label className="flex items-center gap-1 text-muted">
                    <input
                      type="checkbox"
                      checked={panel.visible}
                      aria-label={`${t("layout.visible")} — ${t(meta.labelKey)}`}
                      onChange={(event) =>
                        update(panel.id, { visible: event.target.checked })
                      }
                    />
                    {t("layout.visible")}
                  </label>
                  <button
                    type="button"
                    onClick={() => move(panel.id, -1)}
                    disabled={index <= 0}
                    aria-label={`${t("layout.moveUp")} — ${t(meta.labelKey)}`}
                    className="rounded border border-border px-1.5 py-0.5 text-muted disabled:opacity-30"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    onClick={() => move(panel.id, 1)}
                    disabled={index < 0 || index >= availablePanels.length - 1}
                    aria-label={`${t("layout.moveDown")} — ${t(meta.labelKey)}`}
                    className="rounded border border-border px-1.5 py-0.5 text-muted disabled:opacity-30"
                  >
                    ↓
                  </button>
                </div>
              ) : null}

              {panel.visible ? (
                <div
                  className={editing ? "pointer-events-none select-none" : ""}
                >
                  {renderPanel(panel)}
                </div>
              ) : (
                <p className="px-3 py-4 text-xs text-muted">
                  {t("layout.hiddenPanel")}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
