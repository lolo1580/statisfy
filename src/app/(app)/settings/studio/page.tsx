import { getCurrentUser } from "@/lib/auth/dal";
import { getTopGenres } from "@/lib/stats/cached";
import { parseThemeConfig } from "@/lib/themes/config";
import { pickDominantGenre, seasonForDate } from "@/lib/themes/resolve";
import { ThemeStudio } from "@/components/theme-studio";

export const dynamic = "force-dynamic";

export default async function StudioPage() {
  const user = await getCurrentUser();
  const now = new Date();
  const config = parseThemeConfig(user.themeConfig);
  const season = seasonForDate(now, user.timezone);

  let top: Awaited<ReturnType<typeof getTopGenres>> = [];
  try {
    top = await getTopGenres(user.id, { days: 30 }, 20, "time", user.timezone);
  } catch {
    // Le thème saison reste utilisable même si les genres sont indisponibles.
  }
  const genre =
    pickDominantGenre(
      top.map((entry) => ({ genre: entry.genre, msPlayed: entry.msPlayed })),
    ) ?? config.genre;
  const total = top.reduce((sum, entry) => sum + entry.msPlayed, 0);
  const genreShares = top.slice(0, 3).map((entry) => ({
    genre: entry.genre,
    percent: total > 0 ? Math.round((entry.msPlayed / total) * 100) : 0,
  }));

  return (
    <ThemeStudio
      initialConfig={config}
      season={season}
      genre={genre}
      genreShares={genreShares}
    />
  );
}
