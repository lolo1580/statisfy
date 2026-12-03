import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ThemeStyle } from "@/components/theme-style";
import { SEASON_PALETTES } from "@/lib/themes/palettes";

describe("thèmes : style injecté", () => {
  it("priorise le thème système et surcharge danger/violet", () => {
    const html = renderToStaticMarkup(
      createElement(ThemeStyle, { palette: SEASON_PALETTES.autumn }),
    );
    expect(html).toContain(":root:not([data-theme])");
    expect(html).toContain("color-scheme: dark");
    expect(html).toContain("--danger: #f87171");
    expect(html).toContain("--violet: #c97a4a");
  });
});
