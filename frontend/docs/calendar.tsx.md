# File: `frontend/app/(tabs)/calendar.tsx`

## Purpose

The **Calendar** tab (also called "Agenda") displays games for multiple selected teams over a date range. It allows selecting up to 9 teams, reordering them, hiding/showing teams, and bookmarking games.

## Key Features

- **Multi-team selection** — select up to 9 teams via `TeamReorderSelector`
- **Team reorder modal** — reorder teams via drag-and-drop
- **Date range picker** — select a start and end date via `DateRangePicker`
- **Home/Away game toggle** — filter to home games, away games, or all
- **Score visibility** — follows the shared score mode (show all, hide all, or hide favorite-team scores); eye-button reveals are shared across tabs for the current app session
- **Swipe gesture** — swipe left/right on the page to cycle through home / all / away filters
- **Hidden teams** — hide specific teams from the display
- **Bookmarked games modal** — view and manage selected games, including past games retained in
  the selection. Past game cards are displayed with reduced opacity. Tapping a card opens the game
  details modal (`GameModal`), which offers a trash button (replacing "locate arena") to
  remove that single game from the favorites; the bookmark pill on the card removes it
  directly. Selection mode allows multiple cards to be selected and removed together; a separate
  labelled "delete selection" button removes those games, while the labelled "delete all favorites"
  button clears the entire bookmarked list. Its "Add to my calendar" action opens a second modal
  offering two separate actions: export all selected matches as `.ics`, or enable/disable automatic
  native calendar synchronization. The sync action is visible but disabled on web. The export warns
  that repeated imports may duplicate events in some calendar apps; individual game details retain
  their single-game `.ics` action.
- **Native calendar sync** — edits to the bookmarked list notify the app-wide sync service, which
  maintains the user's dedicated `Skedall games` calendar when enabled in the Connection tab.
- **Firestore sync** — teams, games, and date range synced to user account
- **Uniform top bar** — the `PageHeader` is rendered inside the sticky filter zone (the `ThemedView` painted with the page `backgroundColor`: `#F0F0F0` light / `#121212` dark), exactly like `index.tsx` and `schedule.tsx`. It previously sat directly on the root `ThemedView`, so the area behind the logo bar used the raw theme background (`#fff` / `#151718`) and looked lighter than on the other tabs.

## State Variables

| Variable              | Type                     | Description                       |
| --------------------- | ------------------------ | --------------------------------- |
| `games`               | `FilterGames`            | Games keyed by date               |
| `teams`               | `Team[]`                 | All teams from API                |
| `selectableTeams`     | `Team[]`                 | Teams pickable in the picker (`GET /teams?minGames=…`) |
| `teamsSelected`       | `string[]`               | Selected team IDs (max 9)         |
| `gamesSelected`       | `GameFormatted[]`        | Bookmarked games                  |
| `homeGameVisibility`  | `HomeGameFilter`         | `'all'`, `'home'`, or `'away'`    |
| `allowedLeagues`      | `string[]`               | Leagues the user has selected     |
| `hiddenTeams`         | `string[]`               | Team IDs hidden from display      |
| `dateRange`           | `{ startDate, endDate }` | Selected date range               |
| `reorderModalVisible` | `boolean`                | Team reorder modal visibility     |
| `gamesModalVisible`   | `boolean`                | Bookmarked games modal visibility |
| `calendarOptionsModalVisible` | `boolean`         | Add-to-calendar options modal visibility |
| `bulkSelectedGames`   | `GameFormatted[]`        | Bookmarked games selected for bulk removal |
| `isTeamAccordionOpen` | `boolean`                | Team filter accordion state. Defaults to `true` (open on every screen size) |
| `isDateAccordionOpen` | `boolean`                | Date range accordion state. Defaults to `true` (open on every screen size) |
| `datepickerOpen`      | `boolean`                | Whether the calendar datepicker modal is open |
| `focusCount`          | `number`                 | Incremented by `useFocusEffect` each time the tab gains focus to re-trigger auto-scroll |
| `isLoading`           | `boolean`                | Whether a `GET /games/filter` request is currently in flight |
| `stickyHeaderHeight`  | `number`                 | Measured pixel height of the sticky filter header passed to `Accordion` for mobile scroll offset |

## Key Functions

### `storeTeamsSelected(teamsSelectedIds, teamsList?, syncToDB?)`

Persists selected teams to cache and Firestore. Prunes bookmarked games that no longer involve selected teams.

### `getSelectedTeams(allTeams, shouldSyncDB?)`

Restores team selection from cache, favorites, or opens the reorder modal if empty.

### `getStoredGames()`

Reads cached games and filters to dates >= today.

The separately stored bookmarked-game selection (`gameSelected`) is restored without removing
past games, so past bookmarks remain available in the FAVORIS modal.

### `getStoredTeams()`

Restores teams and games from cache on load.

### `getTeamsFromApi()`

Fetches all teams from the API and caches them.

Olympic hockey and basketball teams are grouped into one selector option per country/gender, labelled with the country name only.

### `getGamesFromApi(startDate?, endDate?, signal?)`

Fetches games for the selected teams within the date range from the API:

```
GET /games/filter?startDate=...&endDate=...&teamSelectedIds=id1,id2,...
```

Olympic teams are offered once per country/gender. The request expands each selected Olympic id
to its hockey and basketball ids; returned rows are matched to the selected country regardless
of which sport-specific id the game uses.

Accepts an optional `AbortSignal`. When aborted, the fetch is cancelled and no state update occurs.

### `handleDateChange(startDate, endDate)`

Called when the user changes the date range. Aborts any in-flight request from the previous date range before starting a new one (via `abortControllerRef`), fetches games, prunes bookmarked games outside the range, syncs to Firestore.

## Request cancellation on navigation / parameter change

When the user changes the date range, any in-flight HTTP request from the previous call is cancelled via `AbortController` (`abortControllerRef`). On component unmount the controller is aborted so no state update can happen after unmount.

### `handleGamesSelection(game)`

Toggles a game in the bookmarked selection (max 10). Matches games by teams + exact UTC date/time.

### `handleRemoveGameSelection(game)`

Unconditionally removes a single game from the bookmarks (used by the FAVORIS modal's card
details: the `GameModal` trash button and the card bookmark pill). Uses the module-level
`isSameGame(a, b)` helper (same teams + same UTC year/month/day/hour, so doubleheaders remain
distinguishable), then updates the state, saves the `gameSelected` cache, dispatches
`gamesSelectedUpdated` and syncs to Firestore. No-op when the game is not bookmarked.

### `handleToggleBulkSelection(game)` / `handleRemoveBulkSelection()`

Every favorite card has a checkbox beside its league logo. Clicking that checkbox builds a
bulk-removal selection, while clicking elsewhere on the card continues to open game details.
The selected-games trash removes only that selection from cache and Firestore; the separate
all-games trash continues to clear every bookmark.

### `handleOpenReorder()`

Opens the team reorder modal with the current valid team selection.

### `handleSaveReorder()`

Saves the reordered team selection.

### `handleClearGamesSelection()`

Clears all bookmarked games and notifies the native calendar sync service to remove their events.

### `openCalendarOptions()` / `handleExportAllFavorites()`

Replaces the direct export action with an "Add to my calendar" options modal. The modal can export
all bookmarks to one `.ics` file or enable/disable automatic sync using a separate action button.
The sync action shares its state with the Connection tab and is disabled on web.

### ICS export

The options modal exports the full stored bookmark list as one `.ics` file. On iOS and Android it
uses the native share sheet; on web it downloads the file. Stable event UIDs may help calendar apps
recognize repeated imports, but deduplication is app-dependent. Automatic native sync is the
reliable option for keeping events up to date. The Game Details modal continues to export a single
game.

### `swipePanResponder`

A `PanResponder` created with `useMemo` that detects horizontal swipes on the page. It cycles through the `['home', 'all', 'away']` filter order:

- **Swipe left** (`dx < -30`) → next filter
- **Swipe right** (`dx > 30`) → previous filter

Only horizontal swipes are captured (ignores vertical scroll) via `onMoveShouldSetPanResponder`. It also checks `isScrollingHorizontallyRef` (mirroring `isScrollingHorizontally` from `HorizontalScrollContext`) and refuses to capture the gesture when the user is scrolling horizontally inside a `FilterSlider`, preventing accidental filter changes. IMPORTANT: `swipePanResponder.panHandlers` are attached ONLY to the `View` wrapping the games cards (`displayAccordions()`), NOT to the root view — so swipes starting in the filter zone (team slider, date picker, buttons) can never change the home/away filter. Only swipes starting on the cards count.

## Key Memoized Values

### `visibleGamesByDate`

Sorted list of `{ date, gamesForDate }` entries within `dateRange` whose games are active (`isActive !== false`), match `filteredTeamsSelected`, and are not excluded by `hiddenTeams`. Shared by `displayAccordions()` and `scrollTargetId` so auto-scroll only targets rendered cards.

### `scrollTargetId`

Returns the `uniqueId` of the closest visible game to the current date, filtering `visibleGamesByDate` by `homeGameVisibility` before calling `getClosestCalendarGameId`:
- The upcoming game with the earliest start time at or after now
- Falls back to the most recent past game if no upcoming game exists
- Returns `null` if no valid visible games are available

### `filteredTeamsSelected`

Teams selected that are in the user's allowed leagues.
Olympic sport-specific ids are treated as one country/gender identity when filtering returned
games and hidden teams.

### `filteredGamesSelected`

Bookmarked games that are active and in allowed leagues.

### `teamsAvailableForReorder`

Teams filtered by allowed leagues, then narrowed to the **selectable** ones
(`restrictToSelectableTeams(inAllowedLeagues, selectableTeams, teamsSelected)`): only teams with
more than `selectableMinGames` official (non-preseason) games can be newly added. The
**already-selected** teams always stay in the list, so a selection made in another season never
disappears from the reorder modal. Games display is unaffected — a game always shows both of its
teams.

## Data Flow

1. On mount (after `firestoreReady`), restores date range and teams from cache
2. Fetches all teams from API, plus the selectable-teams list used to restrict the picker
3. Fetches games for selected teams within the date range
4. Displays accordions per date, filtered by hidden teams and home/away visibility
5. **Auto-scroll to nearest date**: After `isLoading` becomes `false` and whenever `scrollTargetId` changes or the tab gains focus (`focusCount`), waits for the target card to have non-zero layout dimensions (retrying briefly if the tab or layout is still settling) and scrolls it into view below the measured `stickyHeaderHeight` (`filtersHeaderHeight` on `Accordion`)
6. Game cards read the shared score visibility preference; hidden scores remain concealed until the card's eye button is pressed, and a revealed game's state is restored across tab navigation for the current session
6. Team changes, date changes, and game selections sync to Firestore. Bookmark changes also notify
   native calendar sync immediately when it is enabled.

## Accordion Label Behavior

Like `index.tsx` and `schedule.tsx`, the Calendar accordions show dynamic filter labels **only when the accordion is closed**:

- **Team accordion** (`teamAccordionLabel`): lists the selected teams by their **short name** (`abbrev`) joined by commas (e.g. `NJD, CHC, DEN, SEA`). Hidden teams are excluded.
- **Date accordion** (`dateAccordionLabel`): shows the selected period as `start - end` (e.g. `Aug 22, 2026 - Sep 5, 2026`).

When the text is too long for the screen width, it is truncated with ellipses (`...`) using CSS `text-overflow: ellipsis`.
