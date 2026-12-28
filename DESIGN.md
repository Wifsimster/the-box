---
name: The Box
source: packages/frontend/src/index.css
mode: dark-only
colors:
  dark:
    background: "#0e0d12"
    foreground: "#f1eff6"
    card: "#15141a"
    card-foreground: "#f1eff6"
    popover: "#19181f"
    popover-foreground: "#f1eff6"
    primary: "#a78bfa"
    primary-foreground: "#17112b"
    secondary: "#211f29"
    secondary-foreground: "#f1eff6"
    muted: "#211f29"
    muted-foreground: "#a9a5b6"
    accent: "#211f29"
    accent-foreground: "#f1eff6"
    destructive: "oklch(0.704 0.191 22.216)"
    destructive-foreground: "#1c0a0d"
    border: "#2a2833"
    input: "#3a3745"
    ring: "#c4b5fd"
    chart-1: "#a78bfa"
    chart-2: "oklch(0.696 0.17 162.48)"
    chart-3: "oklch(0.769 0.188 70.08)"
    chart-4: "oklch(0.627 0.265 303.9)"
    chart-5: "oklch(0.645 0.246 16.439)"
    brand-purple: "#a855f7"
    brand-pink: "#ec4899"
    neon-purple: "#a855f7"
    neon-pink: "#f472b6"
    neon-blue: "#3b82f6"
    neon-cyan: "#06b6d4"
    info: "#7dd3fc"
    success: "#22c55e"
    warning: "#eab308"
    error: "#ef4444"
    score-high: "var(--success)"
    score-mid: "var(--warning)"
    score-low: "#f97316"
    medal-gold: "#fbbf24"
    medal-silver: "#94a3b8"
    medal-bronze: "#d97a3a"
    border-interactive: "#4a4658"
    scrim: "#08070b"
    on-scrim: "#f1eff6"
    table-row-hover: "#1a1920"
typography:
  sans: "'Hanken Grotesk Variable', 'Hanken Grotesk', system-ui, -apple-system, sans-serif"
  mono: "'JetBrains Mono Variable', 'JetBrains Mono', ui-monospace, monospace"
  scale: tailwind-default
rounded:
  base: 0.75rem
  sm: "calc(var(--radius) - 4px)"
  md: "calc(var(--radius) - 2px)"
  lg: "var(--radius)"
  xl: "calc(var(--radius) + 4px)"
  pill: 9999px
spacing:
  scale: tailwind-default
  control-h: "2.5rem (2.75rem on pointer: coarse)"
  card-padding: "1rem (1.5rem from 40rem)"
  header-h: "calc(3.5rem + env(safe-area-inset-top)) (4rem from 40rem)"
  bottom-nav-h: 4rem
components:
  style: new-york
  primitives: radix
  icons: lucide-react
  motion: framer-motion
---

# The Box — DESIGN.md

Ce fichier décrit le design system **tel qu'il existe dans le code** au moment
de sa rédaction. Il ne propose rien. Chaque valeur vient du fichier cité ; en
cas d'écart, le code fait foi et l'écart va dans [Known Gaps](#known-gaps).

Documents voisins, qui restent la référence détaillée :
`docs/ui-tokens.md` (contrat des tokens), `docs/oxygen-design-system.md`
(principes : accessibilité, hiérarchie d'actions), `docs/brand.md` (nom, voix,
mark).

## Overview

Jeu quotidien : une capture d'écran, un jeu à deviner. L'interface est
**sobre** : noir neutre, texte clair, filets d'un pixel, et un seul violet
réservé à l'action principale, à la sélection et au focus. Ni halo, ni dégradé
décoratif, ni verre dépoli : les captures et les jaquettes portent la couleur.
Le contenu est aligné à gauche. **Sombre uniquement** : `color-scheme: dark`
sur `:root`, pas de thème clair.

Cinq thèmes Premium (`[data-theme]` sur `<html>`) re-peignent `--primary`,
`--ring` et `--neon-*` ; `retro_80s` re-peint aussi les surfaces. Le chrome de
marque (`--brand-*`) n'est jamais re-peint.

## Colors

Source : `packages/frontend/src/index.css` (`:root` et `@theme inline`). Tailwind v4, aucun `tailwind.config`.

### Rôles shadcn (sombre, défaut)

| Token | Valeur | Rôle |
| --- | --- | --- |
| `--background` | `#0e0d12` | Fond d'app |
| `--foreground` | `#f1eff6` | Texte principal |
| `--card` | `#15141a` | Cartes, champs |
| `--popover` | `#19181f` | Menus, popovers |
| `--primary` | `#a78bfa` | Action principale, sélection, lien |
| `--primary-foreground` | `#17112b` | Texte sur primary |
| `--secondary` / `--muted` / `--accent` | `#211f29` | Surfaces secondaires, survol |
| `--muted-foreground` | `#a9a5b6` | Texte secondaire |
| `--destructive` | `oklch(0.704 0.191 22.216)` | Erreurs shadcn |
| `--destructive-foreground` | `#1c0a0d` | Texte sur destructive |
| `--border` | `#2a2833` | Filets et bordures (défaut de `*`) |
| `--input` | `#3a3745` | Bordure de champ |
| `--ring` | `#c4b5fd` | Focus |
| `--chart-1…5` | voir `index.css` | Graphiques uniquement |

### Marque, néons, statut, paliers, médailles

| Famille | Tokens (valeur) | Règle |
| --- | --- | --- |
| Marque | `--brand-purple` `#a855f7`, `--brand-pink` `#ec4899` | Mark, lockup, cartes de partage. Jamais redéfinis par un thème. |
| Néons | `--neon-purple` `#a855f7`, `--neon-pink` `#f472b6`, `--neon-blue` `#3b82f6`, `--neon-cyan` `#06b6d4` | Objets de collection uniquement : raretés, cadres d'avatar, badge et thèmes Premium. Jamais dans l'interface courante. |
| Statut | `--info` `#7dd3fc`, `--success` `#22c55e`, `--warning` `#eab308`, `--error` `#ef4444` | `error` pour les surfaces de jeu (mauvaise réponse), `destructive` pour les états shadcn. |
| Score | `--score-high` = `--success`, `--score-mid` = `--warning`, `--score-low` `#f97316` | Échelle de qualité. |
| Médailles | `--medal-gold` `#fbbf24`, `--medal-silver` `#94a3b8`, `--medal-bronze` `#d97a3a` | Podium uniquement. |
| Interaction | `--border-interactive` `#4a4658`, `--table-row-hover` `#1a1920` | Survol de carte, survol de ligne admin. |
| Aperçus de thème | `--theme-swatch-*-from/to` | Sélecteur de thème uniquement, jamais redéfinis. |

### Thèmes Premium (`index.css`)

| `data-theme` | `--primary` | `--ring` | `--neon-purple` / `--neon-pink` |
| --- | --- | --- | --- |
| `neon_pink` | `oklch(0.74 0.22 350)` | `oklch(0.78 0.2 350)` | `#f472b6` / `#ec4899` |
| `cyber_blue` | `oklch(0.74 0.18 230)` | `oklch(0.78 0.2 230)` | `#38bdf8` / `#22d3ee` |
| `emerald_matrix` | `oklch(0.74 0.18 150)` | `oklch(0.78 0.2 150)` | `#34d399` / `#10b981` |
| `sunset_blaze` | `oklch(0.74 0.18 40)` | `oklch(0.78 0.2 40)` | `#fb923c` / `#ef4444` |
| `retro_80s` | `oklch(0.72 0.26 350)` | `oklch(0.8 0.18 200)` | `#ff2e88` / `#2de2e6` |

`retro_80s` redéfinit aussi `--background` `oklch(0.13 0.07 305)`, `--card`
`oklch(0.2 0.08 308)`, `--popover` `oklch(0.18 0.08 308)`, `--secondary`
`oklch(0.26 0.08 320)`, `--muted` `oklch(0.26 0.07 308)`, `--muted-foreground`
`oklch(0.82 0.07 320)`, `--accent` `oklch(0.3 0.12 200)`, `--border`
`oklch(0.75 0.2 340 / 22%)`, `--input` `oklch(0.75 0.2 340 / 28%)`, plus une grille d'horizon fixe sur `body`.

## Typography

| Token | Valeur | Source |
| --- | --- | --- |
| `--font-sans` | `'Hanken Grotesk Variable', 'Hanken Grotesk', system-ui, -apple-system, sans-serif` | `index.css`, `main.tsx` (Fontsource) |
| `--font-mono` | `'JetBrains Mono Variable', 'JetBrains Mono', ui-monospace, monospace` | `index.css`, `main.tsx` (Fontsource) |

Échelle de tailles et de graisses : celle de Tailwind par défaut, aucun
`--text-*` personnalisé. Conventions observées : boutons `text-sm font-semibold`
(`sm` : `text-xs`, `lg` : `text-base`, `xl` : `text-lg`), badges `text-xs
font-semibold`, champs `text-base md:text-sm` (16 px sur mobile, pas de zoom
iOS). `h1–h3` en `text-wrap: balance`. Titres de page : `text-3xl
sm:text-4xl font-semibold tracking-tight`, couleur du texte. Grands scores :
`text-6xl sm:text-7xl font-semibold tabular-nums`. Pas de libellés en
capitales espacées.

## Layout

- Espacement : échelle Tailwind par défaut (pas de 4 px), `gap-*`.
- `--control-h` : `2.5rem`, `2.75rem` sous `pointer: coarse` (cible tactile 44 px). Utilisé par Button `default`/`icon`, Input, Select, TabsList.
- `--card-padding` : `1rem`, `1.5rem` à partir de `40rem`.
- `--header-h` : `calc(3.5rem + env(safe-area-inset-top))`, `4rem` + inset à partir de `40rem`.
- `--bottom-nav-h` : `4rem` ; `--bottom-nav-space` = barre + inset bas, `0px` quand `:root[data-bottom-nav='hidden']`. Barre masquée à partir de `md` (`48rem`).
- `--page-h` : `100dvh` moins header et barre basse.
- `scroll-padding` haut/bas réglés sur header et barre (WCAG 2.4.11). `body { overflow-x: clip }`.

## Elevation

La profondeur passe par la surface et le filet, pas par l'ombre.

| Token | Usage |
| --- | --- |
| `--shadow-overlay` | Dialogues, sheets, menus, toasts |
| `--shadow-raised` / `--shadow-cta` | Cas ponctuels posés sur une image |
| `--shadow-lift` | Presets Framer Motion (`src/lib/animations.ts`) |

`.card-interactive` et `Card interactive` changent seulement la bordure au
survol (`--border-interactive`). L'anneau de focus suit `--ring`. Les raretés
de récompense gardent leur propre halo (`src/lib/rarity.ts`).

## Shapes

`--radius: 0.75rem` (12 px) ; `@theme inline` dérive `sm` = 8 px, `md` =
10 px, `lg` = 12 px, `xl` = 16 px.

| Élément | Classe | Source |
| --- | --- | --- |
| Button (toutes tailles sauf `xl`), Input, badge `destructive` | `rounded-md` | `ui/button.tsx`, `ui/input.tsx`, `ui/badge.tsx` |
| Button `xl` | `rounded-lg` | `ui/button.tsx` |
| Card | `rounded-xl` | `ui/card.tsx` |
| Badge | `rounded-full` | `ui/badge.tsx` |
| Cadre d'avatar Premium | `9999px` | `.premium-frame` |

## Motion

| Token | Valeur | Usage |
| --- | --- | --- |
| `--duration-fast` | `150ms` | Survol, tooltip, pression |
| `--duration-normal` | `300ms` | Carte, modale, onglets |
| `--duration-slow` | `500ms` | Révélations |
| `--ease-smooth` | `cubic-bezier(0.4, 0, 0.2, 1)` | Défaut |
| `--ease-out` | `cubic-bezier(0, 0, 0.2, 1)` | Entrées |
| `--ease-bounce` | `cubic-bezier(0.68, -0.55, 0.265, 1.55)` | Récompenses uniquement |

Boutons : changement de couleur seulement, pas d'échelle.
`prefers-reduced-motion: reduce` ramène toutes les durées à `0.01ms`
(`index.css`).

## Components

shadcn `new-york`, primitives Radix, icônes `lucide-react`, animation
`framer-motion`, toasts `sonner` (`components.json`, `src/components/ui/`).

| Composant | Variantes propres | Source |
| --- | --- | --- |
| `Button` | `default`, `destructive` (`bg-destructive`), `outline`, `secondary`, `ghost`, `link`, `warning`, `hintUsed`, `hintFree`, `ban`, `unban`, `dangerGhost`, `overlay` ; tailles `default` (`--control-h`), `sm` (h-8), `lg` (h-12), `xl` (h-14), `icon` | `ui/button.tsx` |
| `Card` | `default`, `success`, `warning`, `error` (bordure teintée) ; prop `interactive` | `ui/card.tsx` |
| `Alert` | `default`, `destructive`, `warning`, `success`, `info` | `ui/alert.tsx` |
| `Input` | `bg-card`, `border-border`, hauteur `--control-h` | `ui/input.tsx` |
| Toasts | `<Toaster />` unique dans `App.tsx`, shim `@/lib/toast` | `ui/sonner.tsx` |

Composants maison au-dessus des primitives : `animated-progress`,
`animated-tabs`, `game-carousel`, `gradient-icon`, `thinking-orb`,
`responsive-dialog` (Dialog sur desktop, bottom sheet sur mobile),
`confirm-dialog`, `loading-spinner`, `pagination-dots`, `month-picker`,
`password`.

Focus : `:focus-visible { outline: 2px solid var(--color-ring); outline-offset:
2px }` global ; Button et Badge utilisent `ring-2 ring-ring ring-offset-2`.

## Do's and Don'ts

**À faire**
- Passer par les tokens pour couleur, ombre, durée, courbe, rayon et police. La règle `no-raw-design-tokens` (Oxlint, `eslint-local/no-raw-design-tokens.js`) bloque la CI sur `src/**`.
- Une seule action primaire par contexte ; le destructif a sa propre variante.
- Séparer les éléments d'une liste par un filet (`divide-y divide-border`) plutôt que d'empiler des cartes.
- Passer par une variante CVA, pas en forkant la primitive.
- Peindre le mark et le lockup avec `--brand-*`.

**À éviter**
- Hex, `rgb()`, `oklch()` ou `shadow-[…]` bruts dans un composant.
- Redéfinir `--brand-*` ou `--theme-swatch-*` dans un bloc `[data-theme]`.
- Utiliser `score-*` pour un podium ou `medal-*` pour une qualité.
- Une autre police que Hanken Grotesk / JetBrains Mono.
- `--neon-*`, dégradé, halo ou flou d'arrière-plan sur l'interface courante.

## Responsive

Mobile d'abord. Ruptures utilisées par les tokens : `40rem` (`sm`, header et
padding de carte), `48rem` (`md`, la barre basse disparaît). `pointer: coarse`
pour la hauteur des contrôles. Unités `dvh`, insets `env(safe-area-inset-*)`,
`touch-action: manipulation` sur les contrôles, zoom Leaflet porté à 44 px.

## Known Gaps

Aucun écart connu.
