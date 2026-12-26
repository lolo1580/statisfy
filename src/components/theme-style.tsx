import type { ThemePalette } from "@/lib/themes/types";

/**
 * Injecte les tokens du thème automatique sur `:root`. Les valeurs viennent
 * uniquement de constantes serveur : aucune donnée utilisateur n'entre dans le
 * CSS. Le sélecteur `:root[data-theme]` garantit la priorité sur le cookie
 * clair/sombre.
 */
export function ThemeStyle({ palette }: { palette: ThemePalette }) {
  const { tokens } = palette;
  const css = `:root, :root[data-theme], :root:not([data-theme]) {
  color-scheme: ${palette.mode};
  --background: ${tokens.background};
  --surface: ${tokens.surface};
  --surface-2: ${tokens.surface2};
  --border: ${tokens.border};
  --foreground: ${tokens.foreground};
  --muted: ${tokens.muted};
  --accent: ${tokens.accent};
  --accent-soft: ${tokens.accentSoft};
  --on-accent: ${tokens.onAccent};
  --danger: ${palette.mode === "dark" ? "#f87171" : "#b91c1c"};
  --violet: ${tokens.chart[1]};
  --chart-1: ${tokens.chart[0]};
  --chart-2: ${tokens.chart[1]};
  --chart-3: ${tokens.chart[2]};
  --chart-4: ${tokens.chart[3]};
}`;
  return <style>{css}</style>;
}
