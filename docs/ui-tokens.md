# Contrat des tokens UI

Référence faisant autorité pour tous les tokens de design du frontend. Document destiné aux développeurs frontend et aux designers. La source de vérité vit dans `packages/frontend/src/index.css` sous `:root` et `@theme inline`. Tout valeur absente de ce document ne doit pas apparaître dans le code des composants.

> **Règle d'or.** Couleurs, ombres, durées, courbes d'animation, rayons et polices passent **toujours** par les tokens. Les valeurs brutes `#hex`, `rgb()`, `rgba()`, `oklch(...)` ou les `boxShadow` inline sont interdits sans ajout préalable d'un token.

---

## Palette — surface et sémantique

Toutes les classes shadcn `bg-*` / `text-*` / `border-*` résolvent à travers cette couche.

| Token | CSS var | Tailwind class | Usage |
|---|---|---|---|
| Background | `--background` / `--color-background` | `bg-background` | App canvas, page root |
| Foreground | `--foreground` / `--color-foreground` | `text-foreground` | Default body text |
| Card | `--card` / `--color-card` | `bg-card` | Elevated surfaces (Card, Dialog) |
| Card FG | `--card-foreground` | `text-card-foreground` | Text on card surfaces |
| Popover | `--popover` | `bg-popover` | Popover, DropdownMenu, Tooltip |
| Popover FG | `--popover-foreground` | `text-popover-foreground` | Text inside popovers |
| Primary | `--primary` | `bg-primary` / `text-primary` | Primary CTA, focus emphasis (violet) |
| Primary FG | `--primary-foreground` | `text-primary-foreground` | Text on primary |
| Secondary | `--secondary` | `bg-secondary` | Secondary surfaces, muted panels |
| Secondary FG | `--secondary-foreground` | `text-secondary-foreground` | Text on secondary |
| Muted | `--muted` | `bg-muted` | Disabled / low-emphasis surfaces |
| Muted FG | `--muted-foreground` | `text-muted-foreground` | Secondary text, placeholder, help copy |
| Accent | `--accent` | `bg-accent` | Hover/selected states for menus |
| Accent FG | `--accent-foreground` | `text-accent-foreground` | Text on accent |
| Destructive | `--destructive` | `bg-destructive` / `text-destructive` | Errors, destructive CTAs |
| Destructive FG | `--destructive-foreground` | `text-destructive-foreground` | Text on destructive |
| Border | `--border` | `border-border` (global default) | Default component border |
| Input | `--input` | `bg-input` | Input surfaces |
| Ring | `--ring` | `ring-ring` / `focus-visible:ring-ring` | Focus ring |

## Palette — couleurs de marque

Le **chrome de marque** — le mark, le lockup du header, les cartes de partage — est peint avec ces tokens et **jamais** avec `--primary` ou `--neon-*`.

| Token | Value | Tailwind class | Usage |
|---|---|---|---|
| Brand Purple | `--brand-purple` = `#a855f7` | `text-brand-purple` / `bg-brand-purple` | Mark, lockup, chrome de marque |
| Brand Pink | `--brand-pink` = `#ec4899` | `text-brand-pink` / `bg-brand-pink` | Second arrêt du dégradé de marque |

`--brand-purple-light` / `-dark` et `--brand-pink-light` / `-dark` sont les teintes des faces du mark (`BoxMark.tsx`), réservées à lui.

**Ces tokens ne sont redéfinis dans aucun bloc `[data-theme="…"]`**, et ne doivent jamais l'être. C'est le même contrat que les `--theme-swatch-*` : les six thèmes Premium re-skinnent `--primary` et `--neon-*`, donc un abonné en « Vert matrix » verrait autrement une marque verte. La personnalisation s'arrête au chrome.

Le dégradé du mark est figé dans `public/logo.svg` et `public/logo-open.svg` — ces fichiers sont aussi servis comme favicon et comme asset OG, contextes où les variables CSS n'existent pas. Si ces valeurs changent ici, changer les deux SVG dans la même PR.

Voir `docs/brand.md` §4.

---

## Palette — néons (objets de collection)

Réservés à ce que le joueur gagne ou achète : raretés (`src/lib/rarity.ts`), cadres d'avatar, badge et thèmes Premium. L'interface courante n'utilise que `primary`, `muted-foreground` et les couleurs de statut.

| Token | Value |
|---|---|
| `--neon-purple` | `#a855f7` |
| `--neon-pink` | `#f472b6` |
| `--neon-blue` | `#3b82f6` |
| `--neon-cyan` | `#06b6d4` |

Le texte posé sur un néon utilise `text-primary-foreground`, jamais blanc.

## Palette — statut

Pour les badges, toasts, bannières et états de succès.

| Token | Value | Tailwind class |
|---|---|---|
| Info | `--info` = `#7dd3fc` | `text-info` / `bg-info` |
| Success | `--success` = `#22c55e` | `text-success` / `bg-success` |
| Warning | `--warning` = `#eab308` | `text-warning` / `bg-warning` |
| Error | `--error` = `#ef4444` | `text-error` / `bg-error` |

Préférez `bg-destructive` à `bg-error` pour les états de composants shadcn qui passent déjà par le canal destructif (erreurs de formulaire, confirmations de suppression). `bg-error` est réservé aux surfaces gaming custom (mauvaise réponse, série rompue).

## Palette — paliers de score

Pour le retour qualitatif sur les surfaces de scoring (cartes de résultat, chips Metacritic, badges de vitesse, records personnels). Sémantiquement distincte des statuts — ce sont des paliers sur une échelle de qualité, pas des signaux de succès/erreur.

| Token | Value | Tailwind class | When to use |
|---|---|---|---|
| Score High | `--score-high` = `var(--success)` | `text-score-high` / `bg-score-high` | Excellent tier: ≥75 metacritic, sub-5s guess, top personal best |
| Score Mid | `--score-mid` = `var(--warning)` | `text-score-mid` / `bg-score-mid` | Fair tier: 50–74 metacritic, 5–15s guess |
| Score Low | `--score-low` = `#f97316` | `text-score-low` / `bg-score-low` | Low tier: <50 metacritic, slow guess, ongoing streak accent |

## Palette — médailles

Pour le podium des classements et les accents de type trophée. Distinct des paliers de score — les médailles sont catégorielles (1er, 2e, 3e), pas une échelle de qualité.

| Token | Value | Tailwind class | When to use |
|---|---|---|---|
| Medal Gold | `--medal-gold` = `#fbbf24` | `bg-medal-gold` / `text-medal-gold` / `from-medal-gold` | 1st-place podium, top achievements |
| Medal Silver | `--medal-silver` = `#94a3b8` | `bg-medal-silver` / `text-medal-silver` / `from-medal-silver` | 2nd-place podium |
| Medal Bronze | `--medal-bronze` = `#d97a3a` | `bg-medal-bronze` / `text-medal-bronze` / `from-medal-bronze` | 3rd-place podium |

Ne pas utiliser les tokens médailles pour signaler la qualité (réservé à `score-*`). Ne pas utiliser les tokens de score pour les positions du podium.

## Palette — graphiques

Exposée pour de futurs tableaux de bord. Pas pour l'habillage UI général.

| Token | Usage |
|---|---|
| `--chart-1`…`--chart-5` | Charts, graphs, visualizations only |

---

## Accents de surface

Teintes de surface ponctuelles qui ne rentrent pas dans une catégorie sémantique.

| Token | Value | When to use |
|---|---|---|
| `--table-row-hover` | `#1a1920` | Row hover tint for admin data tables (used by `motion.tr whileHover`). |

## Voiles sur image

Pour le texte et les contrôles posés sur une capture ou une carte de jeu, là où le fond n'est pas une surface du thème.

| Token | Value | Tailwind class | When to use |
|---|---|---|---|
| Scrim | `--scrim` = `#08070b` | `bg-scrim/60` / `from-scrim/75` | Voile sous un texte posé sur une image, overlay de dialogue |
| On scrim | `--on-scrim` = `#f1eff6` | `text-on-scrim` / `border-on-scrim/20` | Texte et bordures posés sur un scrim |

`text-white`, `bg-black` et leurs variantes sont interdits : le scrim les remplace.

## Ombres

L'interface est plate : surface et filet d'abord. Toute valeur `box-shadow` dans un composant référence un de ces tokens.

| Token | Intended use |
|---|---|
| `--shadow-overlay` | Dialogs, sheets, menus, popovers, toasts — `shadow-overlay` |
| `--shadow-raised` / `--shadow-cta` | Contrôles posés sur une image |
| `--shadow-lift` | Presets Framer Motion |

Il n'y a plus de tokens `--glow-*`. `.card-interactive` change la bordure au survol, sans halo.

## Rayons

| Token | Value | Tailwind class |
|---|---|---|
| `--radius-sm` | `calc(--radius - 4px)` → `0.5rem` (8 px) | `rounded-sm` |
| `--radius-md` | `calc(--radius - 2px)` → `0.625rem` (10 px) | `rounded-md` |
| `--radius-lg` | `--radius` → `0.75rem` | `rounded-lg` |
| `--radius-xl` | `calc(--radius + 4px)` → `1rem` | `rounded-xl` |

Évitez les `rounded-[12px]` arbitraires sauf justification design dans la PR.

## Typographie

| Token | Value | Tailwind class |
|---|---|---|
| `--font-sans` | `'Hanken Grotesk Variable', 'Hanken Grotesk', system-ui, -apple-system, sans-serif` | `font-sans` (default) |
| `--font-mono` | `'JetBrains Mono Variable', 'JetBrains Mono', ui-monospace, monospace` | `font-mono` |

Les deux polices sont auto-hébergées (`@fontsource-variable/*`, importées dans `main.tsx`). Aucune autre police n'est autorisée. Les échelles de graisse et de taille suivent les valeurs Tailwind par défaut.

## Animation — durée et courbe

| Token | Value | When to use |
|---|---|---|
| `--duration-fast` | `150ms` | Hover color flips, tooltip fade, button press |
| `--duration-normal` | `300ms` | Card hover, modal open, tab swap |
| `--duration-slow` | `500ms` | Tier reveal, score count-up, large transitions |
| `--ease-smooth` | `cubic-bezier(0.4, 0, 0.2, 1)` | Default for all transitions |
| `--ease-out` | `cubic-bezier(0, 0, 0.2, 1)` | Entry animations (fade-in, slide-in) |
| `--ease-bounce` | `cubic-bezier(0.68, -0.55, 0.265, 1.55)` | Achievement unlock, reward reveal only |

Tailwind ne génère pas d'utilitaire pour `--duration-*` : écrire `duration-(--duration-fast)`, pas `duration-fast` ni `duration-200`.

**Framer Motion :** préférez ces valeurs aux littéraux `duration: 0.3` codés en dur.

```tsx
transition={{ duration: 0.3, ease: [0.4, 0, 0.2, 1] }} // ← ease-smooth
```

Respectez `@media (prefers-reduced-motion: reduce)` — `index.css` neutralise déjà les durées globalement pour les utilisateurs sensibles. N'ajoutez pas de règles `!important` qui contournent ce comportement.

---

## Règles d'usage

### ✅ À faire

```tsx
<button className="bg-primary text-primary-foreground rounded-md">
  Play
</button>

<ul className="divide-y divide-border">{rows}</ul>

<motion.div
  transition={{ duration: 0.5, ease: [0.4, 0, 0.2, 1] }}
/>
```

### ❌ À éviter

```tsx
<div style={{ boxShadow: '0 0 20px rgba(168, 85, 247, 0.3)' }} />
<div className="bg-[#a855f7]" />
<div className="shadow-[0_0_20px_oklch(0.7_0.25_300)]" />
<div style={{ background: 'linear-gradient(to right, #a855f7, #ec4899)' }} />
```

---

## Gouvernance

1. **Aucune couleur ou ombre brute dans les composants.** Tout ce qui n'est pas listé ici nécessite un ajout de token et une revue de PR.
2. **Primitives Radix/shadcn d'abord.** Les nouveaux composants custom doivent composer `@/components/ui/*` sauf nouveau cas métier.
3. **Variantes CVA, pas de nouveaux composants.** Une déclinaison d'une primitive shadcn s'exprime via `class-variance-authority`, pas en forkant la primitive.
4. **Les migrations passent par la couche de tokens.** Lors d'un remplacement de composant, replier les couleurs/ombres ponctuelles dans un token et déprécier la valeur brute.

### Application via lint

Une règle ESLint locale, `design-tokens/no-raw-design-tokens` (source : `packages/frontend/eslint-local/no-raw-design-tokens.js`), applique les règles ci-dessus en CI. Elle signale :

- **Littéraux de couleur bruts** — `rgba(`, `oklch(`, `hsl(`, `#RRGGBB[AA]`, `#RGB[A]`.
- **Blanc et noir** — `text-white`, `bg-black/60`, `border-white/20` : utiliser `on-scrim`, `scrim` ou `primary-foreground`.
- **Utilitaires de palette Tailwind** — `bg-red-500`, `text-amber-400`, `border-cyan-600`, `from-green-500` (toutes les échelles de teintes brutes hors couche de tokens).
- **Valeurs Tailwind arbitraires avec couleurs brutes** — `shadow-[0_0_20px_rgba(...)]`, `bg-[#a855f7]`. Les valeurs arbitraires référençant une variable CSS (`shadow-[var(--shadow-overlay)]`) restent autorisées.

**Sévérité par périmètre** dans `packages/frontend/.oxlintrc.json` (la règle `eslint-local/no-raw-design-tokens.js` tourne comme plugin JS Oxlint) :

| Périmètre | Sévérité |
|-----------|----------|
| `src/**` | **error** — bloque la CI |

Chaque sprint de migration promeut un glob supplémentaire de warn → error. Ne jamais redescendre un glob déjà promu.

---

## Variantes des primitives

### `Card` (`@/components/ui/card`)

Propulsée par `class-variance-authority`. Préférez les variantes aux classes brutes border/shadow sur les surfaces gaming.

| `variant` | Quand l'utiliser |
|-----------|------------------|
| `default` | Surfaces génériques : lignes de classement, cartes de profil, panneaux admin |
| `success` | Résultat de bonne réponse, succès débloqué, retour positif |
| `warning` | Action disponible à durée limitée (rattrapages, fenêtre de jeu), avertissement non bloquant |
| `error` | Résultat de mauvaise réponse, série rompue, retour négatif |

```tsx
<Card variant={isCorrect ? 'success' : 'error'} className="p-6">…</Card>
<Card interactive>…</Card>
```

Pour ajouter une variante : mettre à jour `cardVariants` dans `src/components/ui/card.tsx`, documenter ici, et préférer la composition aux overrides inline.

### `Alert` (`@/components/ui/alert`)

| `variant` | Quand l'utiliser |
|-----------|------------------|
| `default` | Notices neutres génériques |
| `destructive` | Erreurs, confirmations d'actions destructrices |
| `warning` | Mise en garde, risque réversible |
| `success` | Confirmation positive |
| `info` | Encarts informationnels, prompts de tutoriel (accent `info`) |

Utilisez `AlertTitle` + `AlertDescription` pour la structure ; la bannière doit toujours afficher un titre visible pour l'accessibilité, même quand le titre porte le message principal.

### Toasts (`@/components/ui/sonner` + `@/lib/toast`)

Les toasts sont propulsés par `sonner`. Le `<Toaster />` thématisé est monté une seule fois dans `App.tsx`. Deux styles d'appel sont supportés :

1. **Toasts texte simples** via le shim `@/lib/toast` :
   ```ts
   import { toast } from '@/lib/toast'
   toast.success(t('admin.games.messages.saved'))
   ```
2. **Toasts riches custom** — utiliser `sonner.toast.custom((id) => <Body …/>)` directement. Voir `showAchievementToast` dans `@/components/achievement` pour l'exemple gaming canonique (Card + variante CVA + framer-motion).

L'ancien `ToastContainer` dans `@/components/ui/toast-container` a été supprimé. Ne pas réintroduire de système de toast parallèle — toutes les notifications passent par sonner pour rester pilotées par les tokens.
