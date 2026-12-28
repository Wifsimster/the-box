# Mécanique de jeu

Document destiné aux Product Owners et développeurs qui souhaitent comprendre les règles, le scoring et la progression d'une partie.

## Vue d'ensemble

Les joueurs identifient un jeu vidéo à partir d'une capture d'écran. Chaque défi quotidien comporte une série de captures à reconnaître.

```mermaid
graph LR
    A[Défi du jour] --> B[10 captures à identifier]
    B --> C[Score basé sur la vitesse]
    C --> D[Récompenses + classement]
```

## Phases d'une partie

```mermaid
stateDiagram-v2
    [*] --> idle
    idle --> tier_intro: démarrage
    tier_intro --> playing: début du palier
    playing --> result: réponse soumise
    result --> playing: capture suivante
    result --> tier_complete: palier terminé
    tier_complete --> challenge_complete: défi terminé
    challenge_complete --> [*]
```

| Phase | Description |
|-------|-------------|
| `idle` | En attente du démarrage |
| `tier_intro` | Présentation du palier et des règles |
| `playing` | Partie active, chronomètre en cours |
| `result` | Affichage de la bonne réponse |
| `tier_complete` | Bilan du palier |
| `challenge_complete` | Bilan global du défi |

## Chronomètre par capture

Chaque capture dispose d'un **compte à rebours de 45 secondes** (anneau circulaire affiché en haut à gauche). La durée provient du palier (`tiers.time_limit_seconds`, défaut 45) et est transmise au client via `ScreenshotResponse.timeLimitSeconds`.

```mermaid
stateDiagram-v2
    [*] --> en_cours: capture affichée
    en_cours --> trouvee: bonne réponse
    en_cours --> quittee: saut / navigation
    quittee --> en_cours: retour (reprise du budget)
    en_cours --> timed_out: budget épuisé (0 s)
    timed_out --> [*]: échec définitif
```

- **Échec définitif (`timed_out`).** À 0 seconde, la capture est **définitivement manquée** : elle est verrouillée (statut `timed_out`, non rejouable) et révélée comme non trouvée à la fin du défi. Contrairement à une capture *sautée*, on ne peut pas y revenir.
- **Budget de temps actif (anti-triche).** Le compte à rebours mesure le temps réellement passé **sur la capture**, pas le temps écoulé depuis sa première vue. Quitter une capture (saut, navigation, clic sur une pastille) met le décompte **en pause** ; y revenir le **reprend** là où il s'était arrêté. Il est donc impossible de réinitialiser le chronomètre en passant à la capture suivante puis en revenant.
- **Persistance.** Le temps déjà consommé par position (`PositionState.timeSpentMs`) est persisté, donc un rafraîchissement de page ne remet pas le budget à zéro.
- **Côté serveur.** Le serveur cumule lui aussi le temps passé par position (`tier_sessions.round_time_spent`). Le segment en cours démarre au chargement de la capture (hors préchargement `prefetch`) et se ferme au chargement d'une autre capture. Le temps de réponse retenu est `Math.max(temps serveur cumulé, temps client)` : l'aller-retour entre captures ne restaure donc pas le multiplicateur de vitesse.
- **Expiration côté serveur.** Au-delà du budget plus 30 secondes de marge (réseau lent), `POST /api/game/guess` répond `409 ROUND_TIME_EXPIRED` et rien n'est enregistré. Les parties commencées avant la migration `20261226_unique_tier_session_and_round_budget` ne sont pas concernées (`round_budget_enforced = false`).
- **Onglet fermé.** Le serveur ne voit pas la fermeture de l'onglet : le segment de la capture ouverte continue de courir. `ScreenshotResponse.timeSpentMs` donne le temps déjà consommé, à comparer au temps local (le plus grand des deux fait foi).
- **Limite connue.** Le préchargement ne démarre pas le chronomètre : une image préchargée peut être regardée avant que le serveur ne compte.
- **Partie sans aucune réponse.** `POST /api/game/end` accepte une partie sans réponse quand son âge permet que toutes les captures aient expiré (90 % de 10 × la limite, soit 405 s). Avant, il répond `400 SESSION_HAS_NO_PROGRESS`.

## Système de scoring

### Score basé sur la vitesse

Plus la réponse est rapide, plus le score est élevé.

| Temps de réponse | Points |
|------------------|--------|
| ≤ 3 secondes | 200 |
| 6 secondes | 193 |
| 10 secondes | 183 |
| 20 secondes | 160 |
| ≥ 45 secondes | 100 |

Entre 3 s et 45 s, le score baisse en ligne droite : `200 − 100 × (t − 3) / 42`, arrondi. Il n'y a plus de palier.

> **Détail technique.** Calcul dans `calculateGuessScore` (`domain/services/guess-scoring.service.ts`), dans cet ordre : vitesse → titre partiel (× 0,5) → lettres révélées (%) → mauvaises réponses (−10 chacune, plancher 0) → plancher `second_chance` → bonus de série. Le détail est renvoyé dans `scoreBreakdown` et stocké dans `guesses.score_breakdown` ; sa somme vaut toujours `scoreEarned`.
>
> **Version des règles.** `game_sessions.scoring_version` vaut `1` pour les parties existantes lors de la migration `20261229_add_scoring_version` (y compris en cours) et `2` pour les nouvelles. La v1 (paliers 200/175/150/125/100, partiel × 0,4, mauvaises réponses gratuites) reste appliquée aux parties v1. Aucun score publié n'est recalculé. Pour les réponses antérieures, le détail est reconstitué à l'affichage seulement s'il redonne exactement le score stocké.

### Bonus de série dans la partie

Répondre juste du premier coup sur plusieurs captures **consécutives** rapporte des points en plus, en plus du score de vitesse.

| Série atteinte | Bonus (une fois, sur la réponse qui atteint la série) |
|----------------|-------------------------------------------------------|
| 3 bonnes réponses d'affilée | +25 points |
| 5 bonnes réponses d'affilée | +50 points |
| 10 bonnes réponses d'affilée | +100 points |

Une partie parfaite rapporte donc 25 + 50 + 100 = **175 points de bonus**. Après une série cassée, le compteur repart de 1 et les paliers peuvent être atteints à nouveau.

Ce qui compte dans la série :

- **Captures consécutives par position.** La série est la suite de positions résolues du premier coup qui se termine sur la capture résolue, en remontant (positions 5, 4, 3…). Le serveur ne voit ni les sauts ni les temps écoulés (côté client), mais il voit qu'une position précédente n'est pas résolue : sauter une capture casse donc la série au lieu de cacher un échec. Comme le calcul ne remonte que vers l'arrière, répondre dans le désordre ne rapporte jamais plus que répondre dans l'ordre.
- **Du premier coup.** Une mauvaise réponse sur la capture casse la série (la capture résolue ensuite vaut 0 dans la série).
- **Réponse partielle.** Une réponse `partial` (licence seule) résout la capture et compte dans la série.

> **Détail technique.** Calcul côté serveur uniquement (anti-triche), dans `calculateStreakBonus` (`domain/services/guess-scoring.service.ts`), à partir des positions résolues sans mauvaise réponse (`sessionRepository.getFirstTrySolvedPositions`). Le client ne transmet aucune donnée de série ; la réponse de `POST /api/game/guess` expose `streak` (longueur de la série) et `streakBonus` (points ajoutés) pour l'affichage. Le bonus est inclus dans `scoreEarned` et stocké à part dans `guesses.streak_bonus`.
>
> **Plafond.** Le plafond de 200 points s'applique toujours au score de vitesse. Le bonus de série s'ajoute **après** le plafond, la pénalité de lettres et le plancher `second_chance`, sans être réduit par eux (étape 6 du pipeline). Un bonus sous le plafond ne récompenserait personne parmi les joueurs rapides, déjà à 200. Nouveau maximum : **300 points par capture** (la 10ᵉ d'une partie parfaite) et **2 175 points par défi**.
>
> **Pas d'effet rétroactif.** `game_sessions.streak_bonus_enabled` vaut `false` pour toutes les parties existantes au moment de la migration `20261010_add_streak_bonus` (y compris celles en cours) et `true` pour les nouvelles. Aucun score publié n'est recalculé.
>
> **Partie parfaite.** Une partie parfaite totalise désormais de 2 000 à 2 175 points selon ses séries. Le succès `perfect_score`, le compteur `perfect_score_count` et la statistique « parties parfaites » du profil se basent donc sur le score de vitesse : `total_score - streak_bonus_total = 2000` (`game_sessions.streak_bonus_total` cumule les bonus de la partie).

### Pénalités

- **Mauvaise réponse :** −10 points par mauvaise réponse sur la capture, seulement si le jeu est trouvé ensuite (jamais sous 0) ; essais illimités
- **Indice utilisé :** −20 % du score gagné sur la capture concernée
- **Capture non trouvée :** aucune pénalité (arrêt anticipé ou **temps écoulé** — la capture `timed_out` est révélée comme non trouvée à la fin)

### Réponses acceptées (`fuzzy-match.service.ts`)

Le vérificateur raisonne **mot à mot** (et non plus sur une similarité globale de chaîne) : chaque mot de la réponse doit être expliqué par le titre, et la réponse doit couvrir une des *formes* complètes du titre pour valoir le score plein. Une seule règle, quelle que soit la forme du titre (numéroté, `Série : Sous-titre`, suffixe nu comme « Far Cry Primal », extension après un tiret) :

| Réponse | Précision | Exemples |
|---------|-----------|----------|
| Titre complet, nom propre de l'épisode (sous-titre, extension, nom alternatif entre parenthèses, alias), ou licence complète + bon numéro | `exact` (score plein) | « breath of the wild », « skyrim », « witcher 3 », « gta 5 », « far cry primal », « assassins creed black flag », « blood and wine », « ff7 », « zelda botw », « tlou2 », « csgo » |
| Licence seule, licence incomplète + numéro, ou des mots du titre sans ce qui distingue l'épisode | `partial` (× 0,5) | « far cry » (Far Cry 5 **et** Far Cry Primal), « halo », « zelda », « tomb raider », « gta », « witcher », « the last of us » pour Part II, « red dead », « star wars », « sonic 2 » pour Sonic the Hedgehog 2, « half life 2 » pour Half-Life 2: Episode Two, un acronyme de deux lettres seul (« re », « ds ») |
| Mauvais numéro, mot étranger au titre, mot générique seul, chiffres seuls, une lettre + numéro, réponse sans rapport | `none` | « witcher 2 », « portal 2 » pour Portal, « black ops 3 » pour Black Ops II, « call of duty 2 » pour Modern Warfare 2, « pokemon red » pour Pokémon Blue, « dead space » pour Dead Cells, « pokemon diamond » pour Pokémon X/Y, « dark », « super », « 2018 », « p2 » |

Ce que le vérificateur comprend :

- **Normalisation** : accents repliés (« pokemon » = « Pokémon »), apostrophes et ponctuation ignorées (« assassins creed », « half life », « nier automata »), `&`/`+`/« et » = « and », « vs »/« versus », majuscules indifférentes, article de tête (the/le/la/les/l') et élision française optionnels (« les sims 4 » = « The Sims 4 », « l'ombre du mordor »).
- **Numéros** : chiffres romains (I–XX), mots-nombres et ordinaux (« episode two », « the 2nd runner », « rainbow six ») sont équivalents aux chiffres ; « x » vaut aussi 10 (« final fantasy x » = « Final Fantasy 10 »). Chaque numéro de la réponse doit répondre d'un numéro du titre (« half life 2 episode 2 » n'est pas Episode One) et un numéro placé après la licence est celui de la licence (« call of duty 2 » n'est pas Modern Warfare 2). « 1 » est accepté pour un premier épisode sans numéro ni sous-titre (« half life 1 », « doom 1 » pour Doom (1993)). Un « Part I »/« I » final peut être omis (« the last of us » = « The Last of Us Part I »). Un sous-titre « Episode N » numérote un épisode du jeu de base : « half life 2 » vaut `partial` sur Half-Life 2: Episode Two.
- **Raccourcis** : acronymes dérivés de la licence, du sous-titre ou du titre entier (« gta », « cod », « mgs », « tlou », « botw », « totk », « csgo », « l4d », « hzd », « ffvii », « ww2 »), y compris collés à un numéro (« ff7 », « re4 », « kh2 », « mk11 », « fe3h », « ffx-2 »), initiales des licences en un mot composé (« bf1 », « sc2 », « wc3 », « ow2 »), mots collés ou coupés (« halflife », « eldenring », « star craft »), « civ » pour Civilization, « ep »/« pt » pour episode/part, nombres en français (« gta cinq »). Un acronyme de deux lettres seul vaut au plus `partial`. Une lettre + un numéro (« p5 », « w3 », « tw3 ») ne vaut rien : c'est exactement ce que révèle l'indice lettres (« P_____ 2 »), sauf licence épelée en lettres accompagnée d'un autre mot (« r6 siege »).
- **Fautes de frappe** : une édition (ajout, suppression, substitution, inversion) par mot de 5 à 8 lettres, deux au-delà ; les mots de 4 lettres ou moins et tout ce qui contient un chiffre doivent être exacts (« rime » ≠ « rome », « 2k22 » ≠ « 2k23 »). Une troncature n'est jamais une faute de frappe (« unb » ≠ « unbound »).
- **Éditions et préfixes** : les suffixes d'édition en fin d'unité sont optionnels des deux côtés (« remastered », « remake », « definitive edition », « <mot> edition », « HD », « 3D », « royal », « golden », « plus », « deluxe », « final mix », « trilogy », « collection »…), ainsi que les préfixes de marque (« Marvel's », « Sid Meier's », « Tom Clancy's », « Super » devant un vrai nom) et « Bros. » dans un nom long (« mario wonder »). Un « 3D » au milieu du titre reste requis (« super mario world » ≠ « Super Mario 3D World »). Le jeu de base nommé pour une extension après un tiret (« dark souls » pour « Dark Souls - Artorias of the Abyss ») vaut `partial`.
- **Versions jumelées** : « Pokémon X, Y », « Pokémon Sword and Shield », « Pokémon Red/Blue » acceptent chaque version seule (« pokemon y », « pokemon shield »), y compris via un alias français (« Pokémon Épée et Bouclier »).
- **DLC** : le jeu de base seul pour une extension au sous-titre explicite (« cuphead » pour « Cuphead: The Delicious Last Course ») reste `none` ; avec son numéro (« witcher 3 » pour « … – Blood and Wine ») il vaut `exact`.
- Les **alias** (titres alternatifs, dont les titres français) valent le titre complet quand ils apportent une identité propre (« Pokémon Épée », « GTA 5 », « TW3 ») ; un alias qui ne reprend qu'une partie du titre (« Les Sims » sur The Sims 4, « Portal » sur Portal 2) vaut la licence (`partial`), un alias portant un autre numéro (« GTA 4 » sur GTA V) est ignoré, l'extension d'un alias (« … – Blood and Wine » listé sur le jeu de base) ne vaut pas le jeu de base, et un alias abrégé (« BotW », « TW3 ») doit être tapé exactement. Les imports RAWG et la synchro remplissent les alias depuis `alternative_names` (alphabet latin uniquement, alias curés conservés, plafond 20 — `game-aliases.service.ts`). Pour les jeux déjà en base, le job admin **Mettre à jour les alias** (`refresh-game-aliases`) parcourt tout le catalogue par identifiant/slug RAWG sans rien importer d'autre. Un admin peut aussi en ajouter à la main.
- `isMatch` (contrat strict) équivaut désormais à `precision === 'exact'`. Le garde-fou anti-fuite des lettres (`effectiveMaxReveals`) est vérifié contre **tout crédit** (`evaluateMatch(...).matched`, `partial` compris) : aucun fragment révélé ne peut rapporter de points.
- Le texte de la réponse est borné à 200 caractères (schéma Zod de `POST /api/game/guess`).

### Score maximal

- 200 points par capture au titre de la vitesse (vitesse parfaite, sans indice), jusqu'à 300 avec le bonus de série
- 2 175 points pour un défi de 10 captures (théorique : 2 000 de vitesse + 175 de série)

## Bonus et indices

| Bonus | Effet | Obtention |
|-------|-------|-----------|
| `x2_timer` | Double le temps restant | Toutes les 6 bonnes réponses |
| `hint` | Révèle la première lettre | Tour bonus aléatoire |

Des tours bonus peuvent apparaître après les positions 6, 12 et 18 et offrir un bonus.

### Catalogue des power-ups (`item_type='powerup'`)

| `item_key` | Effet | Sources d'obtention |
|---|---|---|
| `hint_year` | Révèle l'année de sortie | Daily-login (jours 1, 4, 7), parrainage |
| `hint_publisher` | Révèle l'éditeur | Daily-login (jours 2, 5, 7), parrainage |
| `hint_developer` | Révèle le développeur | Daily-login (jour 7), parrainage |
| `hint_genre` | Révèle le tag de genre principal | Daily-login (jour 7), parrainage |
| `hint_letter` | Révèle une lettre du titre masqué (voir ci-dessous) | Daily-login (jour 7) |
| `streak_freeze` | Préserve la série lorsqu'un jour est manqué | Octroi mensuel automatique uniquement |
| `second_chance` | Garantit un score plancher (FLOOR) de 70 points sur la prochaine bonne réponse à la position | Daily-login (jour 7), parrainage |

### Révélation de lettres (titre masqué)

Le titre reste **entièrement caché** avant la première révélation payante : le serveur envoie un masque vide, donc même le nombre de mots et de lettres n'est pas visible (ni dans l'UI, ni dans la réponse réseau). La première révélation dévoile à la fois le squelette (espaces, chiffres, ponctuation et articles initiaux The/A/Le/La/Les/L' visibles d'office, ex. `E____ R___`) et la première lettre ; chaque révélation suivante dévoile la lettre masquée suivante, de gauche à droite.

| Règle | Contrat |
|---|---|
| Côté serveur | `POST /api/game/reveal-letter` est la seule source du masque — le titre complet ne quitte jamais le backend avant résolution. Le masque est une fonction pure de `(gameName, letters_revealed)` (table `position_letter_reveals`), donc idempotent au refresh. |
| Porte d'entrée | La première lettre payante exige **au moins une mauvaise réponse** sur la position (avant cela, même le squelette reste caché). |
| Plafond anti-fuite | `min(2, ceil(lettres_masquables × 0.3))`, **vérifié dynamiquement contre le fuzzy matcher** (`effectiveMaxReveals`, tout crédit `partial` compris) : aucun fragment révélé ne peut rapporter de points. Test unitaire bloquant (`letter-reveal.service.test.ts`). Un titre dont deux lettres plus le chiffre libre forment un acronyme (« Re 4 » pour Resident Evil 4) ne révèle qu'une lettre. |
| Coût | Convexe : -15 % puis -20 % (cumul -35 %) du score de la position, verrouillé au moment de la révélation, appliqué après le plafond de 200 et **avant** le plancher `second_chance`. Le coût en score s'applique **même si l'objet vient de l'inventaire**. |
| Défi du jour (classé) | Chaque révélation **consomme un item `hint_letter`** ; sans inventaire → 402 `NO_INVENTORY` (upsell). |
| Catch-up | Pas d'inventaire requis (hors classement). Premium : révélations **gratuites** (pénalité 0) en catch-up uniquement — jamais sur le défi du jour. |
| Anti-fuite (réponse) | La réponse d'une mauvaise tentative n'expose **ni `correctGame` ni `availableHints`** — sinon une seule mauvaise réponse offrirait le nom du jeu en devtools. |

### Invariants de l'économie de récompense

- **`streak_freeze` n'est jamais achetable.** L'unique chemin d'acquisition est l'octroi mensuel automatique (worker BullMQ `streak-freeze-grant`, plafonné à 2 par utilisateur). Vendre cet objet recréerait le piège de coût irrécupérable qu'il a été conçu pour désamorcer. Toute future boutique doit explicitement exclure `streak_freeze` de son catalogue de SKU.
- **L'auto-consommation du `streak_freeze`** ne couvre **qu'un seul jour manqué**. Plusieurs jours d'absence consécutifs réinitialisent la série normalement, indépendamment du stock de protections.
- **L'usage d'un indice** (year / publisher / developer / genre) coûte soit un item d'inventaire (gratuit), soit -20 % du score gagné sur la position.
- **`second_chance` est un PLANCHER, pas un plafond.** Le PRD initial évoquait littéralement « score plafonné à 70 % », mais cette interprétation rendrait le power-up punitif dans le modèle actuel (les essais multiples sont déjà permis, l'objet ne peut donc pas accorder une chance qui n'existe pas déjà). Implémenté comme : une activation pour une position garantit `max(scoreEarned, 70)` sur la prochaine bonne réponse à cette position. C'est la seule lecture qui rend le power-up à valeur positive pour le joueur. Toute évolution future de cette sémantique doit être discutée dans une réunion design avant d'être codée.
- **Activation `second_chance` réactive (modale)** déclenchée après une mauvaise réponse, dismissable. Refuser ne consomme pas l'inventaire. Une activation au plus par couple `(tier_session, position)`.

### Payout mensuel du classement

Le worker BullMQ `leaderboard-payout-monthly` s'exécute le 1er de chaque mois à 00:30 UTC et accorde un cadre cosmétique au top 100 du **mois précédent**.

| Aspect | Décision |
|---|---|
| Récompense | Cadre cosmétique horodaté `frame_top100_YYYY_MM` (ex. `frame_top100_2026_05`) |
| Type d'item | `cosmetic` dans `user_inventory` (jamais des points ni de l'argent virtuel) |
| Bénéficiaires | Top 100 mensuel uniquement (pas de top quotidien dans cette première itération) |
| Idempotence | `reward_grants` UNIQUE sur `(user_id, leaderboard_payout, leaderboard_payout:monthly:YYYY-MM)` — relancer le cron est sûr |
| Échangeable | **Non** — l'inventaire n'a aucun mécanisme de transfert |
| Port du cadre | Profil → Personnaliser ; un seul cadre porté à la fois, visible dans les classements, l'en-tête et le profil public. Il remplace l'anneau Premium |
| Cadence | Une SKU distincte par mois ; un cadre obtenu en mai 2026 reste un témoignage historique |
| **UI à bannir** | **Aucun countdown** sur la page leaderboard (« plus que 3 jours pour entrer dans le top 100 ! »). Per la réunion (veto Nour) : la rareté est *historique* (datée), pas *manufacturée* (FOMO). Le badge se découvre comme une reconnaissance silencieuse, pas comme une carotte de pression temporelle. |

### Clôture quotidienne

Le job `create-daily-challenge` (00:00 UTC) crée le défi du jour dans une seule transaction, puis clôt les journées passées. Le relancer est sûr :

- seules les parties commencées **avant** 00:00 UTC du jour sont terminées, jamais celles du jour ;
- une partie avec au moins une réponse est finalisée comme un abandon : score cumulé, succès et série, créditée au jour où la partie a commencé. Une partie sans réponse est simplement fermée ;
- les succès de rang (`leaderboard_rank`) sont attribués à ce moment, sur le classement définitif du jour (hors rattrapages, invités et scores nuls). Les 7 derniers jours sont revérifiés à chaque passage.

## Boucle de jeu

```mermaid
graph TD
    A[Affichage de la capture] --> B[Reprise du chronomètre 45 s]
    B --> C[Le joueur saisit le nom]
    C --> D[Suggestions auto-complétées]
    D --> E[Soumission de la réponse]
    E --> F{Correct ?}
    F -->|Oui| G[Calcul du score, indice appliqué si utilisé, bonus de série]
    F -->|Non| H[Aucune pénalité, nouvel essai possible]
    B --> T{Temps écoulé ?}
    T -->|Oui| U[Capture manquée définitivement timed_out]
    G --> I[Affichage du résultat]
    H --> I
    U --> I
    I --> J{Capture suivante ?}
    J -->|Oui| A
    J -->|Non| K[Défi terminé]
```

## Flux API

> **Détail technique.** Les endpoints suivants supportent un cycle complet de partie. Voir [Référence API](./api.md) pour les schémas complets.

### Récupérer le défi du jour

```http
GET /api/game/today
```

```json
{
  "challengeId": 1,
  "date": "2025-01-10",
  "totalScreenshots": 10,
  "hasPlayed": false,
  "userSession": null
}
```

### Démarrer une session

```http
POST /api/game/start/:challengeId
```

```json
{
  "sessionId": "uuid",
  "tierSessionId": "uuid",
  "totalScreenshots": 10,
  "sessionStartedAt": "2025-01-10T14:30:00.000Z",
  "resumed": false
}
```

`resumed` vaut `true` quand une partie existait déjà : elle reprend avec la même `tierSessionId`. Un défi futur répond `404 CHALLENGE_NOT_FOUND`.

### Récupérer une capture

```http
GET /api/game/screenshot?sessionId=xxx&position=1
```

```json
{
  "screenshotId": 1,
  "position": 1,
  "imageUrl": "/api/game/image/1",
  "bonusMultiplier": 1.0,
  "timeLimitSeconds": 45,
  "timeSpentMs": 0
}
```

### Soumettre une réponse

```http
POST /api/game/guess
```

Requête :

```json
{
  "tierSessionId": "uuid",
  "screenshotId": 1,
  "position": 1,
  "gameId": 42,
  "guessText": "The Witcher 3"
}
```

Réponse correcte :

```json
{
  "isCorrect": true,
  "correctGame": { "id": 42, "name": "The Witcher 3: Wild Hunt" },
  "scoreEarned": 175,
  "totalScore": 475,
  "streak": 3,
  "streakBonus": 25,
  "nextPosition": 4,
  "isCompleted": false
}
```

## État côté frontend

> **Détail technique.** Le store Zustand `gameStore` conserve l'état de la session.

```typescript
interface GameState {
  sessionId: string | null
  challengeId: number | null
  currentPosition: number
  sessionStartedAt: string | null
  totalScore: number
  screenshotsFound: number
  correctPositions: number[]
  guessResults: GuessResult[]
  availablePowerUps: PowerUp[]
}
```
