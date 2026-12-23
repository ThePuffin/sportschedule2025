# File: `frontend/components/CardLarge.tsx`

## Purpose

The **CardLarge** component displays a single game as a card with team logos, scores, time, arena, and interactive elements (favorites, bookmarks, live badge, modal).

## Key Features

- **Team display** — home/away team logos, names, abbreviations, records. The record / series label (`seriesStatus` or `seriesSummary`) is rendered with `height: 'auto'`, so a long round label (e.g. `Milano Cortina 2026 Men's Hockey…`) is no longer truncated to a single fixed line and can wrap onto several lines.
- **Score display** — shows scores with reveal button for hidden scores; the per-card
  "revealed" state is shared module-wide (`revealedGameKeys` set + `scoreRevealed`
  window event, same pattern as `scoresUpdated`), so revealing a score on one card
  also reveals it on its duplicate (FAVORITES + league accordions on past days).
  `hideFavoriteScores` can hide favorite-team scores (including live scores) while
  leaving other scores visible; changing to a mode that hides a card resets its reveal.
  Cards without an explicit score prop also read the persisted `scoreVisibility` preference
  and refresh it when they receive the `scoresUpdated` event. Revealed game keys stay in
  module memory for the app session, keyed by the unordered team pair and UTC start
  hour rather than provider game ID, so the reveal is shared across tabs and restored
  when a card remounts after navigation.
- **Game end type badge (`OT`, `SO`, `AET`, `PEN`, `11 INN`, …)** — for finished games whose
  score is visible (never when hidden/revealable and never while live), renders the label from
  `getGameEndType(data)` centered above the score using `position: 'absolute'` inside the fixed
  `height: 80` `centerScoreVs` container (`top: 2`, or `top: 6` in `verticalMode`), guaranteeing zero
  vertical shift of the score between regulation and extra-time games.
- **Live badge** — pulsing red dot for live games
- **Game status** — displays period, clock, final, postponed, etc.
- **Favorite stars** — add/remove favorite teams
- **Bookmark** — select/deselect games (max 10), including games that have already started or finished
- **Native calendar sync** — bookmark changes publish a cross-platform selection event so enabled
  calendar sync immediately creates or removes the corresponding native calendar event
- **Arena link** — clickable Google Maps link
- **Game modal** — opens `GameModal` on card press
- **Entry animation** — fade/scale/slide with IntersectionObserver
- **Selection pulse** — subtle scale animation when selected
- **Adaptive colors** — team colors adapt to light/dark theme
- **Home/Away visibility** — hides cards based on `homeGameVisibility`
- **Vertical stacked ordering** — in `verticalMode`, the card stacks as away → `@`/score → home, with the date/time (center column `centerTime`) placed at the very bottom (order 4), keeping the `@` between the two logos. The gap below the bottom logo equals the gap above the footer separator (`marginTop: 20`, `marginBottom: 0`, combined with `mainRow` bottom padding and `footer` top margin).
- **Two-line date/time** — when `showDate + showTime` are both true (Schedule tab) on a
  scheduled game, date and time are computed separately via `Intl` (`dateLine` /
  `timeLine`) and rendered stacked (date above, time below), so two games the
  same day (doubleheaders) are distinguishable by hour. Locale-independent: no
  string splitting on commas.
- **Favorites details mode** — when `onRemoveFromFavorites` is provided (cards inside the
  FAVORIS modal), pressing the card **opens the game details modal** (instead of removing
  the bookmark) and the details modal exposes a trash button that removes the game from the
  favorites. The bookmark pill in the top-right corner still removes the game directly
  (with the exit animation).
- **Bulk favorites selection** — when `onToggleBulkSelection` is provided, a checkbox appears
  beside the league logo in the top-left header, with an enlarged icon and touch target, and
  toggles selection; tapping elsewhere on the card continues to open game details.
  `isBulkSelected` controls the checkbox shape. Its color matches the game bookmark beside it
  (`#0f172a` in light mode and `#ffffff` in dark mode).

## Props

| Prop                    | Type                    | Default | Description                                             |
| ----------------------- | ----------------------- | ------- | ------------------------------------------------------- |
| `data`                  | `GameFormatted`         | —       | Game data                                               |
| `showDate`              | `boolean`               | `false` | Show date in time text                                  |
| `showScores`            | `boolean`               | —       | Show scores (overrides cache)                           |
| `hideFavoriteScores`    | `boolean`               | `false` | Hide favorite-team scores while showing other scores   |
| `forceShowScores`       | `boolean`               | `false` | Always show scores                                      |
| `onSelection`           | `(game) => void`        | —       | Selection callback                                      |
| `onRemoveFromFavorites` | `(game) => void`        | —       | Favorites mode: card press opens details, removal button |
| `onToggleBulkSelection` | `(game) => void`        | —       | Shows a checkbox for bulk selection                       |
| `isBulkSelected`        | `boolean`               | `false` | Whether this game is selected for bulk removal            |
| `isSelected`            | `boolean`               | —       | Override selection state                                |
| `animateExit`           | `boolean`               | `false` | Animate on exit                                         |
| `animateEntry`          | `boolean`               | `false` | Animate on entry                                        |
| `verticalMode`          | `boolean`               | `false` | Vertical layout                                         |
| `showTime`              | `boolean`               | `false` | Show time in time text                                  |
| `delay`                 | `number`                | `0`     | Entry animation delay                                   |
| `homeGameVisibility`    | `HomeGameFilter`        | `'all'` | Home/away filter                                        |

## Key Functions

### `revealScore()`

Marks the game revealed in the module-level `revealedGameKeys` set and dispatches
a `scoreRevealed` window event (detail: the sorted team IDs plus UTC date and
start hour), then sets the local `scoreRevealed` state. Every card listens for
the event and initializes from the set, so copies of the same game stay in sync
even when their provider game IDs differ. Called by the eye reveal button, the live-score link, the card
press handler and the details opener. The module-level set retains reveals across
tab navigation for the current app session; it is not persisted between sessions.
Entering a different hidden policy for the same mounted card clears its previous
reveal, while mounting the card in the same hidden mode restores its session reveal.

### `internalHandleSelection()`

Toggles the game in the bookmarked selection:

- Matches games by teams + exact UTC date/time
- Max 10 games
- Available for past games as well as scheduled games
- Saves to cache, dispatches `gamesSelectedUpdated`, syncs to Firestore

### `animateExitThen(action)`

Plays the exit animation (`fadeAnim` + `scaleAnim`, 300 ms) when `animateExit` is enabled and
then runs `action` in the completion callback; when `animateExit` is false it runs `action`
immediately. Shared by the card press handler and the bookmark pill so both use the exact
same exit behavior.

### `getAdaptiveColor(c1, c2)`

Picks the darkest color in light mode, lightest in dark mode.

### `getBrightness(hexColor)`

Computes perceived brightness of a hex color.

### `formatColor(c)`

Ensures a color starts with `#`.

## Time Text Logic

The `timeText` is determined by game status:

1. **Finalization** (no score, live status, expected end passed **and** the feed gives nothing more: no time left on the clock or a feed frozen since `dataChangedAt`) → `"Finalisation"`
2. **Postponed** → `"Match reporté"`
3. **Interrupted/Delayed** (rain delay, suspended) → `"Match interrompu"` (translated `delayedGame`)
4. **Finished/Final with score** → date/time or `"Détails du match"`
5. **Started 4h+ ago** → game status (raw status keywords like `SCHEDULED` are translated and capitalized via `displayGameStatus`, e.g. `Programmé`; live clock/period text like `"20:00 - 2nd Period"` passes through unchanged) / period
6. **Live** → `"{clock} - {period}"` when a clock/period is available (match in progress shows its time, e.g. `"20:00 - 2nd Period"`), otherwise the translated/capitalized status keyword or `"En cours"` as fallback
7. **Has score** → `"Final"` or translated/capitalized status keyword + period info
8. **Scheduled** → start time

Interrupted/delayed games (`GameStatus.DELAYED`) are excluded from the live badge (no pulsing dot) since they aren't actively in progress.

## Data Flow

1. Receives game data via props
2. Computes display state (live, final, selected, favorite, favorites-details mode)
3. Renders card with team logos, scores, time, arena
4. Handles user interactions (favorite, bookmark, modal). In favorites-details mode
   (`onRemoveFromFavorites` set) a card press opens `GameModal` whose trash button removes the
   game, while the bookmark pill removes it directly. When bulk selection is enabled, only the
   checkbox toggles the selection; the rest of the card still opens details.
5. Syncs selections to cache and Firestore
6. Notifies the native calendar sync service after a bookmark change
