# File: `frontend/utils/types.tsx`

## Purpose

The **types** file defines all shared TypeScript interfaces used across the frontend application.

## Shared Types

### `ScoreVisibility`

The score visibility preference: `show` (all scores), `hide` (no scores until revealed per card), or `hide-favorites` (show non-favorite scores and conceal favorite-team scores).

## Interfaces

### `GameFormatted`

Represents a formatted game object returned by the API:

| Field                     | Type             | Description                              |
| ------------------------- | ---------------- | ---------------------------------------- |
| `_id?`                    | `string`         | MongoDB ID                               |
| `uniqueId`                | `string`         | Unique game identifier                   |
| `awayTeamId`              | `string`         | Away team ID                             |
| `awayTeam`                | `string`         | Away team name                           |
| `awayTeamShort`           | `string`         | Away team abbreviation                   |
| `awayTeamLogo`            | `string`         | Away team logo URL                       |
| `awayTeamLogoDark?`       | `string`         | Dark mode logo URL                       |
| `awayTeamScore`           | `number \| null` | Away team score                          |
| `awayTeamRecord?`         | `string`         | Away team record (playoff games display the series label instead — filled by the backend enrichment) |
| `homeTeamId`              | `string`         | Home team ID                             |
| `homeTeam`                | `string`         | Home team name                           |
| `homeTeamShort`           | `string`         | Home team abbreviation                   |
| `homeTeamScore`           | `number \| null` | Home team score                          |
| `homeTeamLogo`            | `string`         | Home team logo URL                       |
| `homeTeamLogoDark?`       | `string`         | Dark mode logo URL                       |
| `homeTeamRecord?`         | `string`         | Home team record (playoff games display the series label instead — filled by the backend enrichment) |
| `arenaName`               | `string`         | Arena name                               |
| `placeName`               | `string`         | City/place name                          |
| `gameDate`                | `string`         | Game date (YYYY-MM-DD)                   |
| `teamSelectedId`          | `string`         | Team ID used for selection               |
| `startTimeUTC`            | `string`         | Start time in UTC                        |
| `selectedTeam`            | `boolean`        | Whether the team is selected             |
| `league`                  | `string`         | League name                              |
| `updateDate?`             | `Date`           | Last update timestamp                    |
| `dataChangedAt?`          | `string`         | Last time the clock/scores/status actually **changed value** (absent on documents synced before it existed); drives the "Finalisation" staleness rule |
| `isActive?`               | `boolean`        | Whether the game is active               |
| `urlLive?`                | `string`         | Live stream URL                          |
| `awayTeamColor`           | `string`         | Away team color                          |
| `awayTeamBackgroundColor` | `string`         | Away team background color               |
| `homeTeamColor`           | `string`         | Home team color                          |
| `homeTeamBackgroundColor` | `string`         | Home team background color               |
| `gameStatus?`             | `string`         | Game status (e.g., "FINAL", "1st", "OT") |
| `gameClock?`              | `string`         | Game clock                               |
| `gamePeriod?`             | `number`         | Game period                              |
| `gameEndType?`            | `string`         | Normalized extra-time ending type for finished games (e.g., `"OT"`, `"2OT"`, `"SO"`, `"AET"`, `"PEN"`, `"11 INN"`) |
| `seriesSummary?`          | `string`         | Series/doubleheader note (ESPN headline) |
| `seriesStatus?`           | `string`         | Series status summary                    |

### `League`

```typescript
interface League {
  label: string;
  value: string;
  uniqueId: string;
}
```

### `Team`

Represents a team with metadata:

| Field                      | Type     | Description      |
| -------------------------- | -------- | ---------------- |
| `uniqueId`                 | `string` | Unique team ID   |
| `id`                       | `string` | Team ID          |
| `label`                    | `string` | Display label    |
| `teamLogo`                 | `string` | Logo URL         |
| `teamCommonName`           | `string` | Common name      |
| `league`                   | `string` | League name      |
| `abbrev`                   | `string` | Abbreviation     |
| `updateDate`               | `string` | Last update      |
| `record?`                  | `string` | Team record      |
| `color?`                   | `string` | Team color       |
| `backgroundColor?`         | `string` | Background color |
| `awayTeamColor?`           | `string` | Away color       |
| `awayTeamBackgroundColor?` | `string` | Away background  |
| `homeTeamColor?`           | `string` | Home color       |
| `homeTeamBackgroundColor?` | `string` | Home background  |
| `teamLogoDark?`            | `string` | Dark mode logo   |
| `wins?`                    | `number` | Wins             |
| `losses?`                  | `number` | Losses           |
| `ties?`                    | `number` | Ties             |
| `otLosses?`                | `number` | OT losses        |

### `FilterGames`

```typescript
interface FilterGames {
  [date: string]: GameFormatted[];
}
```

### `LeagueDayGroup`

One section of the league-grouped day payload returned by `GET /games/league-day/:gameDate`
(used for past dates):

```typescript
interface LeagueDayGroup {
  key: string; // league code (`NHL`, `NBA`, …)
  games: GameFormatted[];
}
```

The route never returns a favorites section: no `favoriteTeams` param exists anymore (neither in the request nor in the API), and favorite games are filtered client-side by the star favorites chip, inside each league section.

### `AccordionProps`

Props for the `Accordion` component. `onRemoveFromFavorites?: (game: GameFormatted) => void` is
forwarded to each `CardLarge` (bound to the current game) and switches the cards to
favorites-details mode for the FAVORIS modal. `onToggleBulkSelection` and `isBulkSelected` render
and control the independent bulk-selection checkbox.

### `ButtonsProps`

Props for the buttons component.

### `DateRangePickerProps`

Props for the date range picker. `onOpenChange(open: boolean)` is an optional callback fired whenever the calendar dropdown opens or closes (imperatively, on date selection, or on click-outside).

### `IconButtonProps`

Props for icon buttons (extends `ButtonProps`).

### `GamesSelectedProps`

Props for the games selected component. `onRemoveFromFavorites?: (game: GameFormatted) => void`
puts every card in favorites-details mode (card press opens `GameModal`, which offers the
removal button). `onToggleBulkSelection` and `isBulkSelected` optionally enable the independent
bulk-selection checkbox.

### `SelectorProps`

Props for the selector component.

### `CardsProps`

Props for the card components. `onRemoveFromFavorites?: (game: GameFormatted) => void` enables
favorites-details mode: the card press opens `GameModal` instead of toggling the bookmark, and
the game is removed through the modal's trash button. `onToggleBulkSelection` enables a checkbox
that toggles bulk selection without overriding the card press, while `isBulkSelected` controls its
indicator.
