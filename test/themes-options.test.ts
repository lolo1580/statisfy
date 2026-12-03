import { describe, expect, it } from "vitest";
import {
  GENRE_OPTIONS,
  MIX_EXAMPLES,
  SEASON_OPTIONS,
} from "@/lib/themes/palettes";

describe("thèmes : options du Studio", () => {
  it("liste les 4 saisons, 6 genres et 6 exemples mixtes", () => {
    expect(SEASON_OPTIONS).toHaveLength(4);
    expect(GENRE_OPTIONS).toHaveLength(6);
    expect(MIX_EXAMPLES).toHaveLength(6);
  });
});
