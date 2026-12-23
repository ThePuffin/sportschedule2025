# File: `frontend/components/Accordion.tsx`

## Purpose

The **Accordion** component displays a collapsible section with a title, an event count badge, and a grid of game cards. It's used across all tabs to group games by date, hour, or month.

## Key Features

- **Collapsible** — expand/collapse via chevron icon
- **Event count badge** — shows the number of games; can be hidden (along with the divider bar under the title) via the `hideEventCount` prop
- **Responsive grid** — 3 columns on desktop, 1 column on mobile
- **Game cards** — renders `CardLarge` for each game
- **Past favorites** — when `onRemoveFromFavorites` is provided, cards for games whose start time
  has passed are shown at 55% opacity
- **Bulk selection** — optional selection callback and predicate are forwarded to favorite cards;
  the checkbox toggles selection without changing the card's normal press behavior
- **Scroll offset** — accounts for the sticky filter header height. `getScheduleScrollOffset` is called with the **accordion** breakpoint (`width < ACCORDION_MAX_WIDTH`, i.e. phones *and* tablets), not the `isSmallDevice` card-layout breakpoint, because the sticky filter band is an accordion on both
- **Selection support** — highlights selected games
- **No results** — shows `NoResults` component when empty

## Props

| Prop                  | Type              | Default | Description                            |
| --------------------- | ----------------- | ------- | -------------------------------------- |
| `i`                   | `number`          | `0`     | Index (used for default open state)    |
| `filter`              | `string`          | `''`    | Title text (uppercased)                |
| `gamesFiltred`        | `GameFormatted[]` | `[]`    | Games to display                       |
| `open`                | `boolean`         | `false` | Whether expanded                       |
| `showDate`            | `boolean`         | `false` | Show date on cards                     |
| `disableToggle`       | `boolean`         | `false` | Disable collapse                       |
| `showScores`          | `boolean`         | —       | Show scores on cards                   |
| `hideFavoriteScores`  | `boolean`         | `false` | Hide favorite-team scores while showing other scores |
| `gamesSelected`       | `GameFormatted[]` | —       | Bookmarked games                       |
| `onSelection`         | `(game) => void`  | —       | Selection callback                     |
| `onRemoveFromFavorites` | `(game) => void` | —      | Favorites modal: card press opens details |
| `onToggleBulkSelection` | `(game) => void` | —      | Enables a card to be selected for bulk removal |
| `isBulkSelected`        | `(game) => boolean` | —   | Reports whether a card is bulk-selected |
| `showTime`            | `boolean`         | `false` | Show time on cards                     |
| `forceShowScores`     | `boolean`         | `false` | Always show scores                     |
| `filtersHeaderHeight` | `number`          | `0`     | Sticky header height for scroll offset |
| `homeGameVisibility`  | `HomeGameFilter`  | `'all'` | Home/away filter                       |
| `hideEventCount`      | `boolean`         | `false` | Hide the count badge and divider bar   |

## Key Functions

### `makeCards()`

Renders the game cards grid:

- Returns `NoResults` if no games
- Maps each game to a `CardLarge` with:
  - `id="game-{uniqueId}"` for scroll targeting
  - `scrollMarginTop` based on sticky header height
  - Score visibility options forwarded to each card
  - Selection state detection (matches by teams + UTC date/time)
  - Entry animation with staggered delay
  - `onRemoveFromFavorites` forwarded (wrapped with the current game) when provided, which
    switches the card to favorites-details mode (press opens `GameModal`)

## Data Flow

1. Receives games and display options via props
2. `useEffect` syncs `expanded` state with `open` prop
3. Renders `ListItem.Accordion` with title + badge
4. Renders game cards in a responsive flex grid
