# Thèmes automatiques — Design

**Date :** 2026-12-03  
**Statut :** approuvé via maquette  
**Périmètre :** thèmes saisonniers, thèmes par famille musicale, mode mixte.

## Intention

Permettre à chaque compte de choisir une ambiance visuelle qui reflète à la fois
la saison locale et ses goûts musicaux, sans installer de plugin ni exécuter de
code tiers. Le thème doit rester lisible, accessible et prévisible.

## Décisions

- Trois modes : **Saison**, **Style musical**, **Mixte**.
- Quatre saisons : printemps, été, automne, hiver (hémisphère nord pour cette
  première version).
- Six familles musicales : jazz & soul, électro, ambient, pop, rock, metal.
- Le mode **Mixte** combine le fond de la saison et l'accent de la famille
  musicale. Il couvre donc les 4 × 6 combinaisons.
- Le thème automatique est **opt-in** : les comptes existants gardent leur thème
  clair/sombre actuel.
- Recalcul au plus une fois par semaine. La saison est recalculée à chaque
  résolution ; la famille musicale est mise en cache une semaine.
- L'utilisateur peut **figer** le thème courant ou choisir une carte manuellement.
- Aucun thème téléchargeable, aucun CSS/JS fourni par l'utilisateur dans cette
  itération.
- Nouvelle page **`/studio`**, accessible depuis l'en-tête et la navigation
  mobile. Le dashboard réel applique le thème ; la page Studio montre les cartes
  et un aperçu compact.

## Non-goals

- Plugins ou packs de thèmes téléchargeables.
- CSS arbitraire, `url()` distants, `@import`, JavaScript de thème.
- Thème différent par page ou par widget.
- Saisons de l'hémisphère sud (option ultérieure).
- Animations saisonnières ou effets décoratifs coûteux.
- Thèmes de base « Midnight / Paper / Neon / Sunset » : le sélecteur clair/sombre
  existant reste la base quand le thème automatique est désactivé.

## Modèle de données

`User.themeConfig` : JSON nullable.

```ts
type ThemeMode = "season" | "genre" | "mix";
type Season = "spring" | "summer" | "autumn" | "winter";
type GenreFamily =
  | "jazz_soul"
  | "electronic"
  | "ambient"
  | "pop"
  | "rock"
  | "metal";

type ThemeConfig = {
  enabled: boolean;
  mode: ThemeMode;
  frozen: boolean;
  /** Palette figée ou choisie manuellement, ex. "mix:autumn:jazz_soul". */
  paletteId: string | null;
  /** Dernière famille calculée, pour éviter une requête hebdomadaire. */
  genre: GenreFamily | null;
  /** Dernière saison calculée. */
  season: Season | null;
  /** Date ISO du dernier calcul automatique. */
  computedAt: string | null;
};
```

`null` ou `enabled: false` ⇒ thème automatique désactivé.

## Palettes

Chaque palette expose les tokens suivants :

```
background, surface, surface2, border, foreground, muted,
accent, accentSoft, onAccent, chart[4], mode: "light" | "dark"
```

Les palettes de saison définissent le fond et le mode. Les familles musicales
définissent un accent et une palette de graphiques, avec une variante claire et
une variante sombre. `mixPalette(season, genre)` reprend les tokens de la saison
et applique l'accent de la famille ; pour le printemps (clair), elle utilise la
variante claire de l'accent.

Palettes de saison (référence maquette) :

| Saison | Fond | Surface | Texte | Accent | Mode |
| --- | --- | --- | --- | --- | --- |
| Printemps | `#f7f2e8` | `#fffdf8` | `#26312b` | `#3d9b67` | light |
| Été | `#061b1b` | `#0b2b29` | `#eafff9` | `#2ee6c5` | dark |
| Automne | `#1b1210` | `#2a1c17` | `#f8eee6` | `#e8a45c` | dark |
| Hiver | `#0a1420` | `#122134` | `#edf6ff` | `#9fc9ff` | dark |

Accents de famille (variante sombre / claire) :

| Famille | Sombre | Claire |
| --- | --- | --- |
| Jazz & soul | `#e8a45c` | `#9a5a24` |
| Électro | `#2ee6c5` | `#067a68` |
| Ambient | `#9fc9ff` | `#3e6f9e` |
| Pop | `#ff8fb1` | `#b23a5b` |
| Rock | `#ff7a45` | `#b5441f` |
| Metal | `#ef4444` | `#a51b1b` |

Toutes les paires texte/fond et accent/fond doivent respecter un contraste
WCAG AA (4.5:1 pour le texte, 3:1 pour les éléments graphiques).

## Résolution

`seasonForDate(now, timeZone)` : mois local, mois 3–5 printemps, 6–8 été,
9–11 automne, 12–2 hiver.

`genreFamilyFor(genre)` : normalise la chaîne et applique des mots-clés :

- jazz/soul/funk → `jazz_soul`
- electro/house/techno/dance/edm → `electronic`
- ambient/classical/piano/instrumental → `ambient`
- pop → `pop`
- rock/indie/grunge → `rock`
- metal/punk/hardcore → `metal`

`dominantGenreFamily(userId, timeZone, now)` : prend les genres des 30 derniers
jours, pondérés par le temps d'écoute, via les agrégats existants. Retourne la
famille la plus représentée, ou `null`.

`resolveTheme(user, now)` :

1. si `enabled !== true` → aucun thème automatique ;
2. si `frozen` et `paletteId` valide → cette palette ;
3. saison = `seasonForDate(now, user.timezone)` ;
4. si `mode === "season"` → palette de saison ;
5. si `mode === "genre"` → famille (cache ou calcul) → palette de famille,
   sinon palette de saison ;
6. si `mode === "mix"` → `mixPalette(season, famille ?? fallback)` ;
7. si le calcul genre/mix a plus de 7 jours, mettre à jour `genre`, `season`,
   `computedAt` (une écriture au plus par semaine).

En cas d'absence de données musicales, le mode genre retombe sur la saison et le
mode mixte utilise la saison avec l'accent neutre.

## Application visuelle

Un composant serveur `ThemeStyle` rend une balise `<style>` dans le layout
authentifié avec les variables suivantes sur `:root`, `:root[data-theme]` :

```
--background, --surface, --surface-2, --border, --foreground, --muted,
--accent, --accent-soft, --on-accent, --chart-1..4, color-scheme
```

Le thème automatique est prioritaire sur le cookie clair/sombre. Quand il est
actif, le sélecteur clair/sombre est remplacé dans l'en-tête par un lien
**Studio**. Les couleurs proviennent uniquement de constantes du code ; aucune
valeur utilisateur n'est injectée dans le CSS.

Les graphiques existants utilisent `--accent` ; le comparateur utilise
`--chart-1` et `--chart-2`. La heatmap utilise `--accent` avec `color-mix`.
Les halos décoratifs utilisent `--accent` avec une transparence calculée.

## UX de `/studio`

- En-tête : « Studio », sous-titre « Une ambiance qui suit ta saison et tes
  écoutes ».
- Sélecteur de mode : Saison / Style musical / Mixte.
- Cartes :
  - Saison : 4 cartes ;
  - Style : 6 cartes ;
  - Mixte : 6 exemples, plus le thème calculé pour la combinaison courante.
- Carte courante : titre, description, saison/famille, pourcentages des genres.
- Actions : activer/désactiver, figer le thème, reprendre l'automatique.
- Aperçu compact (KPI + mini-graphique) avec la palette sélectionnée.
- Lien « Voir sur mon dashboard ».
- Sur mobile, les cartes passent en 2 colonnes, puis 1 colonne.

## Accessibilité

- Contraste vérifié par test pour chaque palette.
- Pas de dépendance à la couleur seule : les cartes ont un titre et un texte.
- `aria-pressed` sur le mode et les cartes ; focus visible.
- Transitions désactivées avec `prefers-reduced-motion`.
- Le thème automatique est désactivé par défaut pour ne pas surprendre.

## Performance et sécurité

- Une requête de genres au maximum toutes les 7 jours par utilisateur.
- Aucune image distante, aucun CSS/JS utilisateur.
- Les palettes sont des constantes ; le serveur valide `mode`, `paletteId`,
  `season` et `genre` avant persistance.
- En cas d'échec de calcul, on conserve le dernier thème connu ou on retombe sur
  le thème par défaut, sans bloquer le rendu.

## Tests

- Bornes de saison (y compris décembre/janvier).
- Mapping des genres, insensibilité à la casse et aux accents.
- `mixPalette` : fond de saison + accent de famille + variante claire.
- Contraste de toutes les palettes.
- Normalisation de `ThemeConfig` (JSON invalide, mode inconnu, palette inconnue).
- Résolution des trois modes et du mode figé.
- Action serveur : rejet des valeurs invalides, persistance, réinitialisation.
- Vérification manuelle navigateur : `/studio`, changement de mode, changement de
  carte, rechargement, dashboard.

## Approches écartées

- **Packs de thèmes téléchargeables** : rejetés pour cette itération ; ils
  ajoutent validation, signatures, stockage et supply chain.
- **Plugins JS/React** : refusés ; risque d'accès aux données et de rupture.
- **Extraction de couleurs des pochettes** : reportée ; coût d'images distantes,
  de cache et de contraste.
