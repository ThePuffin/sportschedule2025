# File: `frontend/app/(tabs)/index.tsx`

## Purpose

The **Game of the Day** tab (also called "Programme du jour") displays all games for a selected date, grouped by hour. It allows filtering by league, team, favorites, bookmarks, and supports live score updates.

For a date **strictly before today**, the day is grouped **by league only when every game of the day is finished**: the screen fetches `GET /games/league-day/:gameDate`, which returns one section per league. "Finished" includes `FINAL`, `FINISHED`, `DELAYED` (interrupted / delayed) and matches whose raw status is `POSTPONED` or `CANCELLED`. If some games are still in progress (e.g. US games played late in the day while the local date has already rolled over), or if no game has started yet (all scheduled), the screen falls back to the **hourly** grouping instead (`GET /games/hour/:gameDate`). Within each league section, games involving favorite teams appear first, bookmarked games next, and all remaining games last; each priority group is ordered from oldest to most recent. The star **FAVORITES** chip can still filter each section client-side. See `getGamesFromApi`, `visibleLeagueGroups` and `visibleSections`.

## Selection stability

The team selector uses the stable callback identifier `teamsOfDay`. `Selector` compares incoming selected IDs by content, preserving draft selection across games/live-score refreshes when the committed selection has not changed.


## Key Features

- **Date navigation** via `SliderDatePicker` (horizontal date slider)
- **Calendar picker** — an imperatively-controlled `DateRangePicker` (single-date mode) is rendered alongside the slider; its dropdown is opened by the magnifier icon in `SliderDatePicker` (`onSearch`) and writes the picked date back to `selectDate` via `handleDateChange`
- **Swipe gestures** to navigate between days (PanResponder)
- **League filter** via `FilterSlider` (ALL, star FAVORITES, BOOKMARKS, specific leagues)
- **Star FAVORITES chip** — filters the displayed day to favorite-team games, for **past, scheduled and in-progress** dates alike; positioned between ALL and BOOKMARKS, and dimmed/non-clickable when the displayed day has no favorite game
- **Team filter** via `TeamFilter` (search icon + slider)
- **Three score visibility modes** — show every score, hide every score behind each card's eye button, or show non-favorite scores while keeping favorite-team scores hidden until revealed; applies to live and past games, with reveals shared across tabs for the current app session
- **Live score updates** every 30 seconds via `fetchLiveScores`
- **Games grouped by hour** with status sections in a fixed order — **In Progress, Final, Scheduled (by hour), Ended** — for **today and upcoming** dates
- **Games grouped by league** — for **past dates where every game is finished** (`FINAL`, `FINISHED`, `DELAYED`, or raw status `POSTPONED`/`CANCELLED`) (league sections come from the API; games within each section prioritize favorite teams, then bookmarks, then remaining games, with each group ordered oldest to newest). When some games are still in progress, or no game has started yet, the day is displayed **grouped by hour** instead, exactly like today/upcoming dates.
- **Favorite teams sorting** — favorite-team games appear before bookmarked games and remaining games on past dates
- **Bookmark selection** — select up to 10 games
- **Retry mechanism** — auto-retries fetching when no games are found
- **Cache management** — caches games by day and removes persisted entries older than yesterday both when restoring the cache and before saving it

## State Variables

| Variable                  | Type                   | Description                                            |
| ------------------------- | ---------------------- | ------------------------------------------------------ |
| `games`                   | `GameFormatted[]`      | Games for the selected date                            |
| `selectDate`              | `Date`                 | Currently selected date                                |
| `selectLeagues`           | `League[]`             | Leagues to display                                     |
| `userLeagues`             | `League[]`             | User's selected leagues                                |
| `favoriteTeams`           | `string[]`             | Favorite team IDs                                      |
| `activeFilter`            | `string`               | Active filter: `ALL`, league, `FAVORITES`, `BOOKMARKS` |
| `scoreVisibility`         | `ScoreVisibility`      | Score mode: `show`, `hide`, or `hide-favorites`; persisted locally and to Firestore |
| `gamesSelected`           | `GameFormatted[]`      | Bookmarked games (max 10)                              |
| `teamSelectedId`          | `string`               | Selected team filter                                   |
| `dateLimits`              | `{ minDate, maxDate }` | Min/max selectable dates                               |
| `isLoading`               | `boolean`              | Loading state                                          |
| `retryCount`              | `number`               | Auto-retry counter                                     |
| `closestDates`            | `{ previousDate, nextDate }` | Closest days with games (from `closest` route) for the current filters |
| `closestRequestRef`       | `Ref<string>`          | Dedupe key (date + leagues + team + filter) of the last `closest` request |
| `dateAccordionExpanded`   | `boolean`              | Whether the date filter accordion is open. Defaults to `true` (open on every screen size) |
| `leagueAccordionExpanded` | `boolean`              | Whether the league filter accordion is open. Defaults to `width >= ACCORDION_MAX_WIDTH` — closed on medium screens (so only the date filter is open there), open on large screens |
| `leagueDayGroups`         | `LeagueDayGroup[]`     | League-grouped payload of a **past day** (from `/games/league-day`): one entry per league. Only populated when every game of that past day is finished (`FINAL`, `FINISHED`, `DELAYED`, or raw `POSTPONED`/`CANCELLED`); empty when some games are still in progress or none have started (the hourly view is used instead). |

## Key Functions

### `formatDateLocal(date)`

Formats a `Date` to `YYYY-MM-DD` string.

### `groupGamesByHour(games)`

Groups games by hour (`"HH:00"` format) based on `startTimeUTC`.

### `gameIdentity(game)` / `dedupeGames(games)` / `refreshLeagueGroups(groups, updatedGames)` (module-level)

Helpers for the league-grouped past-day view:

- `gameIdentity(game)` — stable key of a game (`uniqueId`, else `_id`, else teams + start time).
- `dedupeGames(games)` — safety net dropping duplicates from the league-grouped payload (the backend may repeat a game through its optional favorites section); the flat `games` state (bookmarks, team list, live scores) must contain each game once.
- `refreshLeagueGroups(groups, updatedGames)` — applies refreshed live scores (matched by `gameIdentity`) into the existing league groups without rebuilding them: the grouping and its order always come from the backend.

### `getNextGamesFromApi(date)`

Fetches games for the next 5 days (used for prefetching/caching).

### `pruneOldGamesCache(cache)`

Removes cached games older than yesterday. The restored `gamesDay` cache is pruned during initialization and saved back only if stale date entries were removed; updates to the cache are pruned before being persisted.

### `fetchAndMergeLiveScores(currentGames)`

Fetches live scores for games that started within the last 15 minutes and are not final. Chunks requests by 6 game IDs.

### `getGamesFromApi(dateToFetch, signal?)`

Fetches games for a specific date:

- **Past date** (`YYYYMMDD < today`): drops any cached flat games for that day and calls `fetchGamesByLeagueDay(YYYYMMDD, 1000, undefined, signal)` (no `favoriteTeams` param: favorites are filtered client-side by the star chip) → sets `leagueDayGroups` from the returned sections and `games` from `dedupeGames(groups.flatMap(g => g.games))`. On failure both are reset to empty.
- Checks cache first (`gamesDayCache`)
- For today: merges recent yesterday games (within 3 hours, no score)
- Fetches from API if not cached
- Updates live scores immediately for today's games
- Prefetches next 5 days for today

Accepts an optional `AbortSignal`. When aborted, all subsequent state updates are skipped so a superseded request cannot overwrite a newer one.

### `handleDateChange(startDate, endDate)`

Called when the user changes the date. Aborts any in-flight request from the previous date before starting a new one (via `abortControllerRef`), updates URL params, scrolls to top, fetches games.

## Request cancellation on navigation / parameter change

When the user changes the date, switches tabs, or triggers a retry, any in-flight HTTP request from the previous call is cancelled via `AbortController` (`abortControllerRef`). A `fetchSequenceRef` guard ensures responses from superseded requests are ignored before every state update. On component unmount the controller is aborted so no state update can happen after unmount.

### `handleFilterChange(filter)`

Called when the user changes the league/filter:

- `ALL`: resets to all user leagues
- `FAVORITES` / `BOOKMARKS`: shows all leagues
- Specific league: filters to that league

### `handleScoreToggle(value)`

Sets and persists the index score display mode. `show` displays all scores, `hide` hides all scores until revealed on each card, and `hide-favorites` shows non-favorite scores while requiring the eye button to reveal favorite-team scores. The mode applies equally to in-progress and past games and is shared with the favorites modal and other tabs. Dispatches `scoresUpdated` so already-mounted cards refresh immediately.

### `handleTeamSelectionChange(teamId)`

Called when the user changes the team filter. Olympic hockey and basketball ids for the same country and gender are treated as one selection, so the day view filter follows that country across Olympic years.

When both Olympic sports are represented, their team entries are grouped by country/gender and displayed as a single option using the country name only.

### Empty day → `closest` date navigation

When `visibleGroupCount` is 0 (no section to display for the day + current filter) and loading is finished, the screen calls `fetchClosestDates` with the displayed date as boundary (`date: YYYY-MM-DD`):

- specific team selected → `teamSelectedIds` = **already resolved uniqueId** stored in `selectedTeamUniqueId` (slider: label → resolved through the `teams` cache at selection time; modal: uniqueId passed directly) — works even when the day is empty (`games` empty);
- otherwise (team filter set to "ALL") → `leagues` = the filtered league (e.g. MLB).

**Fallback inside the effect**: when `selectedTeamUniqueId` is empty but `teamSelectedId` is a label (contains a space), it resolves through `fetchTeams()` (24h cache) before the call. Covers the case where the `teams` cache was not loaded yet at click time.

If the response contains a `previousDate` and/or `nextDate`, navigation buttons are rendered **inside** `NoResults` above the text (props `previousAvailableDate` / `nextAvailableDate` / `onGoToDate`). Tapping a button calls `goToClosestDate`, which navigates via `handleDateChange` to that day.

### `selectedTeamUniqueId`

Dedicated state holding the resolved uniqueId of the selected team:
- **Slider** (`handleTeamFilterChange`): the slider sends a label → resolved via `getCache<Team[]>('teams')` (24h cache, day-independent) → stores the uniqueId;
- **Modal** (`handleTeamSelectionChange`): receives the uniqueId directly → stores it as-is.

Lets the `closest` effect filter by team even when the displayed day is empty (where `games` and `teamsOfTheDay` are empty → no way to resolve from those sources).

### Cache `teams` preload

On mount, `fetchTeams()` is called to guarantee the `teams` cache (24h) is available before any user interaction, so that the label → uniqueId resolution inside `handleTeamFilterChange` always succeeds.

## Key Memoized Values

### `isPastDay`

`true` when the selected date (local `YYYY-MM-DD`) is strictly before today. Selects the grouping mode: league sections for a past day, hour sections otherwise.

### `visibleGamesByHour`

Filters and groups games **for today / upcoming dates**:

1. Filters by `isActive`, `selectLeagues`, `teamSelectedId`, `activeFilter` (the BOOKMARKS chip keeps only bookmarked games through `gamesSelected`, which is part of the memo dependencies — the list reacts immediately to a bookmark toggle)
2. Sorts by `startTimeUTC`
3. Categorizes games: `inProgress`, `scheduled`, `final`, `finished`
4. Groups scheduled games by hour, keeping those sections chronological (by first game start time)
5. Sorts favorite team games first inside every section
6. Assembles the sections in a fixed order: **In Progress → Final → Scheduled (by hour) → Ended** (always last); empty sections are omitted

The `activeFilter` is applied **before** the status categorization, so the star `FAVORITES` chip shows favorite games in every section — In Progress, Final, Scheduled and Ended — on today and upcoming dates too.

Olympic favorites match hockey and basketball ids for the same country/gender, so a favorite saved from one sport also highlights and filters the other sport's games.

### `visibleLeagueGroups`

Filters the **past-day** sections returned by the backend (`leagueDayGroups`) with the client-side filters (`isActive`, `selectLeagues`, `teamSelectedId`, favorites/bookmarks `activeFilter`), then sorts games inside every league and drops empty sections. The league grouping and league order come from the API; game order within a league is:

1. Games involving a favorite team
2. Bookmarked games that do not already match a favorite team
3. All remaining games

Games within each priority are ordered by `startTimeUTC` from oldest to most recent.

When `activeFilter === 'FAVORITES'` (star chip), each league section keeps only favorite-team games (`getFavoriteGameIndex`), so favorites are displayed grouped by league. When `activeFilter === 'BOOKMARKS'`, each section keeps only bookmarked games; favorite-team games remain first within that subset.

### `visibleSections`

Normalizes the sections actually rendered as `{ key, label, games }`:

- **past day** → `visibleLeagueGroups`, keyed/labelled by the league code;
- **otherwise** → `visibleGamesByHour`, keyed/labelled by the hour label.

### `visibleGroupCount`

`visibleSections.length`. Used by the retry effect, the `closest` effect and `displayContent` instead of `visibleGamesByHour.length`, so an empty day is detected identically in both grouping modes.

### `teamsOfTheDay`

Builds a unique list of teams from today's games, keyed by `uniqueId`.

### `isAnyGameSelectedToday`

`true` when at least one bookmarked game (`gamesSelected`) is scheduled for the **selected date**
(compared through `gameDate`, falling back to the local date of `startTimeUTC`). It drives both the
bookmark chip icon (`bookmark` when filled, `bookmark-o` when outlined) and its enabled state.

### `hasFavorites`

`true` when at least one game of the displayed day involves a favorite team, computed with `getFavoriteGameIndex(game, favoriteTeams) !== -1` so Olympic favorite ids match their games in both sports. It drives the star FAVORITES chip: filled (`star`) when `true`, outlined (`star-o`) when `false`, and included in `disabledFilters` when `false`.

### `disabledFilters`

Leagues with no active games today + `BOOKMARKS` while no bookmarked game is scheduled for the selected date (`!isAnyGameSelectedToday`) + `FAVORITES` while no game of the displayed day involves a favorite team (`!hasFavorites`). The concerned chip is dimmed and **not clickable** (`FilterSlider` `disabledValues`), so an empty list can never be opened — each chip follows the same condition as its outlined icon. Note the bookmark rule no longer keys off `gamesSelected.length === 0` only: bookmarks from other dates are invisible for the displayed day.

## Data Flow

1. On mount (after `firestoreReady`), restores cached games and fetches from API
2. `getGamesFromApi()` fetches games for the selected date — hours payload for today/upcoming, `/games/league-day` sections for a past date
3. `visibleSections` holds the rendered sections: `visibleLeagueGroups` for a past day, `visibleGamesByHour` otherwise
4. Live scores update every 30 seconds while the tab is focused (past days: refreshed inside `leagueDayGroups` via `refreshLeagueGroups`)
5. UI renders one accordion per section
6. The selected score visibility mode is passed through each accordion to its game cards, saved to cache / Firestore, and broadcast to mounted cards on other tabs

## Star FAVORITES Chip (client-side, no refetch)

The `FAVORITES` filter is a star chip in the league `FilterSlider`, sorted between ALL and BOOKMARKS (filled `star` while at least one game of the displayed day involves a favorite team, outlined `star-o` otherwise). When active it keeps only favorite-team games (`getFavoriteGameIndex`, Olympic-aware) on **any** date:

- **today / upcoming dates** → inside `visibleGamesByHour`, before the status categorization, so past (Final/Ended), in-progress and scheduled favorite games are all shown;
- **past dates** → inside each league group of `visibleLeagueGroups`, so favorites stay grouped by league.

Because filtering is client-side, changing the favorite teams never refetches the day (leagues, team and bookmarks already worked that way). The chip follows the same availability rule as BOOKMARKS: it is dimmed and non-clickable (`disabledFilters`) when the displayed day has no favorite game.

## Loading State on Date Change

`isLoading` is raised as soon as a date is selected, before any request:

- `handleDateChange()` (slider, calendar, swipe) and the `date` route-param effect set
  `isLoading = true` when the target day is missing from `gamesDayCache` **or is a past day** (a past
  day is always fetched, since the backend builds its league groups).
- For a past target day, `leagueDayGroups` and `games` are **cleared immediately**: otherwise the
  sections of the day being left (or an empty section list) stayed on screen during the request, which
  produced a brief "no results" flash instead of the loader.
- `displayContent()` returns `LoadingView` whenever `isLoading` is true, including when `games` is
  non-empty but `visibleGroupCount === 0` — `NoResults` (and its closest-date navigation) is only
  rendered once the request has completed.

## Date Accordion Label Behavior

The date filter accordion's label shows the formatted date whenever the accordion is closed (`dateAccordionExpanded` is `false`) at any screen size. When open, it displays the plain translated "Date" label. The `onExpandedChange` callback updates `dateAccordionExpanded` whenever the accordion toggles. The date accordion defaults to **open** on every screen size (`defaultOpen={true}`, `dateAccordionExpanded` initialised to `true`).

## League Accordion Label Behavior

The league filter accordion's label (`leagueAccordionLabel`) dynamically reflects the current filter state, but **only when the accordion is closed** (`leagueAccordionExpanded` is `false`):

- If a **team** is selected (`teamSelectedId` is set), the label shows `"Filter by league / team : <LEAGUE>/<team short name>"` (e.g. `MLB/CHC` for the Chicago Cubs).
- If a **specific league** is selected (`activeFilter` is not `ALL`, `FAVORITES`, or `BOOKMARKS`), the label shows `"Filter by league / team : <league name>"`.
- Otherwise, the default translated combined "League / Team" label is shown at every screen size.

The league and team filters are contained in this same accordion at every screen size. When it is open, the default translated label is shown. The `onExpandedChange` callback updates `leagueAccordionExpanded` whenever the accordion toggles. The accordion is parent-controlled (`expanded={leagueAccordionExpanded}`) and defaults to **closed on medium screens** / **open on large screens** (`leagueAccordionExpanded` initialised to `width >= ACCORDION_MAX_WIDTH`).

Olympic country entries in the day team selector are grouped by gender across hockey and basketball. The selected country matches the corresponding sport-specific team id in both upcoming and past-day payloads.

## Date / Calendar Datepicker Behavior

When the user opens the **calendar datepicker** (via the magnifier/loupe in `SliderDatePicker`), the calendar renders in a **centered modal** (outside the page layout), so the league/team accordion is **left in its current state** (open or closed):

```ts
const openCalendarDatepicker = useCallback(() => {
  dateRangePickerRef.current?.open();   // open the calendar datepicker
}, []);
```

`openCalendarDatepicker` is wired to `SliderDatePicker` `onSearch` (the loupe button that displays the calendar). The date accordion's `onExpandedChange` (`handleDateAccordionExpanded`) only updates `dateAccordionExpanded` and does **not** collapse anything.
