# Architecture & Recent Changes

> **📚 Per-file documentation:** For detailed AI-readable documentation of each file, see the [`frontend/docs/`](./docs/) directory. Each file has a corresponding `.md` file explaining its purpose, features, state, functions, and data flow.

## Added: Minor college league logo support in `UniversityLogos.tsx` (NAIA, NCAA D2, NCCAA)

Lower-division college team logos are now merged into `UniversityLogos.tsx` during `POST /teams/refresh`, without storing those teams in MongoDB. This allows their logos to display correctly in the UI.

- **`frontend/constants/UniversityLogos.tsx`** — merged with minor-league logos (additive-only, never overwrites existing non-empty values).
- **`backend/src/utils/enum.ts`** — added `NAIA`, `NCAAD2`, `NCCAA` to the `League` enum.
- **`backend/src/teams/teams.service.ts`** — `getTeams()` skips MongoDB storage for minor-league teams; `mergeMinorLeagueLogos()` writes logos to frontend mirror.
- **`updateLeagues.js`** — filters out minor-league teams from Teams.tsx and merges their logos into `UniversityLogos.tsx`.

## Added: Extra-time ending badge (`OT` / `SO` / `AET` / `PEN` / extra innings) on cards and modal

Finished games that went beyond regulation now show their ending label (distinguishing `OT`,
multi-OT, `SO`, `AET`, `PEN`, and baseball extra innings across all sports) centered above the
score on both `CardLarge` and `GameModal`. The badge uses `position: 'absolute'` so the score never
shifts vertically between regulation and extra-time games, and it stays hidden on `CardLarge` when
the score itself is hidden to avoid spoilers.

### Changes

- **`frontend/utils/types.tsx`** — added optional `gameEndType?: string` to `GameFormatted`.
- **`frontend/utils/date.ts`** — added `getGameEndType(game)` (persisted `gameEndType` first, then
  legacy finished status suffix parsing, then unambiguous per-league `gamePeriod` fallback).
- **`frontend/components/CardLarge.tsx`** — rendered `gameEndTypeLabel` with `position: 'absolute'`
  inside the fixed `height: 80` `centerScoreVs` box (`top: 2`, `top: 6` in `verticalMode`) only when
  scores are visible and the game is finished.
- **`frontend/components/GameModal.tsx`** — rendered `gameEndTypeLabel` with `position: 'absolute'`
  (`top: -16`) inside `scoreContainer` for finished games.
- **`frontend/utils/date.test.ts`** and **`frontend/components/__tests__/GameModal-test.tsx`** —
  added unit tests for `getGameEndType` and modal badge rendering.
- **`frontend/docs/types.tsx.md`**, **`frontend/docs/date.ts.md`**,
  **`frontend/docs/components/CardLarge.tsx.md`**, **`frontend/docs/components/GameModal.tsx.md`** —
  updated documentation.

## Fixed: League-grouped past-day view only when every game is finished

On the Game of the Day tab, a past date was always rendered grouped by league (`GET /games/league-day`). When some games of that day were still in progress (e.g. US games played late in the day while the local date had already rolled over), the in-progress games disappeared because the league-grouped payload replaced the hourly view entirely. The screen now falls back to the **hourly** view for a past day unless every game of that day is finished (`FINAL`, `FINISHED`, `DELAYED`/interrupted, or raw `POSTPONED`/`CANCELLED`), so in-progress games remain visible. If no game has started yet (all scheduled), the hourly view is also used.

- **`frontend/app/(tabs)/index.tsx`** — `getGamesFromApi()` checks whether every game of a past day is finished (including `DELAYED`, `POSTPONED`, `CANCELLED`) before showing the league grouping; otherwise it fetches and renders the hourly view. `visibleSections` uses league grouping only when `leagueDayGroups` is non-empty, otherwise the hourly groups.
- **`frontend/docs/index.tsx.md`** — documented the conditional league grouping and the `leagueDayGroups` state.

## Fixed: Calendar auto-scroll to the nearest game on focus and mobile layout

Arriving on the Calendar tab (especially in mobile layout) could stay at the top or scroll behind
the sticky filter header for four reasons: `useFocusEffect` unconditionally reset `ScrollView` to
`y: 0` while the auto-scroll effect never re-ran on tab focus, `scrollTargetId` was computed from
unfiltered `games` instead of currently visible games, `getGamesFromApi()` did not gate auto-scroll
on request completion, and `<Accordion>` did not receive the sticky header height for mobile
`scrollMarginTop`.

### Changes

- **`frontend/app/(tabs)/calendar.tsx`** — replaced the focus scroll-to-top reset with a
  `focusCount` counter, tracked `isLoading` with a request sequence guard in `getGamesFromApi()`,
  shared `visibleGamesByDate` between `displayAccordions()` and `scrollTargetId` (including
  `homeGameVisibility`), measured `stickyHeaderHeight` via `onLayout` and passed it to `<Accordion>`,
  and retried `scrollIntoView` briefly until the target card is laid out.
- **`frontend/docs/calendar.tsx.md`** — documented `focusCount`, `isLoading`, `stickyHeaderHeight`,
  `visibleGamesByDate`, filtered `scrollTargetId`, and the focus/layout-aware auto-scroll flow.

## Added: Device calendar sync and bookmark ICS export

Users can enable local calendar synchronization from the Connection tab. Bookmarked Agenda matches
are reconciled into a dedicated `Skedall games` calendar using Expo Calendar, with AsyncStorage-backed
calendar/event mappings, iOS 17 full-access permission handling, and Android local-calendar
configuration. Bookmark additions/removals are delivered immediately; launch and foreground
reconciliation is throttled to five minutes. Users can also share/export the existing single-game
ICS action or all bookmarked games as one ICS file without enabling sync. The Agenda's
"Add to my calendar" modal offers both export and the same automatic-sync button shown on the
Connection page; it presents separate export and sync action buttons. The preferences modal and
signed-in profile page also expose ICS export and native-sync controls through two separate action
buttons — one to export all bookmarks to `.ics`, another to enable/disable automatic device-calendar
sync — so the user can choose between the two distinct behaviors. Export buttons are disabled
when no matches are bookmarked. The export warns that repeated `.ics` imports are not deduplicated
consistently by calendar apps.

The current backend does not provide a favorite-matches list endpoint. `gameSelected` bookmarks
(local cache, mirrored through Firestore) are therefore the synchronization source of truth;
individual bookmark records are refreshed from the existing `GET /games/:uniqueId` route. The
frontend match model has no end-time field, so calendar and ICS events use a three-hour fallback
duration.

### Changes

- **`frontend/utils/nativeCalendarService.ts`** and
  **`frontend/hooks/useNativeCalendarSync.ts`** — implement native calendar creation, reconciliation,
  permissions, lifecycle sync, and the settings provider.
- **`frontend/utils/gameSelectionEvents.ts`**, **`frontend/components/CardLarge.tsx`**,
  **`frontend/app/(tabs)/calendar.tsx`**, and **`frontend/app/(tabs)/_layout.tsx`** — notify the
  app-wide service about bookmark changes on all platforms.
- **`frontend/utils/icsExportService.ts`** — generates standards-compliant single-game and
  all-favorites ICS exports with deterministic UIDs and RFC 5545 line folding.
- **`frontend/utils/utils.tsx`**, **`frontend/components/GameModal.tsx`**, and
  **`frontend/app/(tabs)/calendar.tsx`** — preserve existing ICS actions via shared service aliases;
  add the Agenda's export/sync options modal and localized duplicate-import warning.
- **`frontend/components/FavModal.tsx`** and **`frontend/app/(tabs)/connection.tsx`** — expose
  selected-match ICS export and shared native-sync controls in the preferences modal and signed-in
  profile page.
- **`frontend/app.json`** — configure calendar usage descriptions and Android read/write permissions.
- **`frontend/docs/`** — document sync behavior and platform setup.
- **`frontend/utils/nativeCalendarService.test.ts`** and
  **`frontend/utils/icsExportService.test.ts`** — cover native cleanup and ICS validity edge cases.

## Added: Translated league labels (Olympic men/women)

League chips and the refresh screen now display short translated league labels instead of the raw code. `OLYMPICS-MEN` and `OLYMPICS-WOMEN` are rendered as the commonly used abbreviation per language (e.g. French `JO H` / `JO F`, English `OG M` / `OG W`, Spanish `JJOO M` / `JJOO W`, etc.), so users no longer see `OLYMPICS-MEN` / `OLYMPICS-WOMEN` verbatim. Any other league keeps its previous display format (code with dashes replaced by spaces, uppercased), and an unsupported device language falls back to English.

### Changes

- **`frontend/utils/utils.tsx`** — `translateLeague(league)` now returns short per-language abbreviations for `OLYMPICS-MEN` / `OLYMPICS-WOMEN` (JO, OG, OS, JJOO, GO, 五輪, 올림픽, OS, JO, ОИ, 奥运 + gender initial); other leagues fall back to `code.replace('-', ' ').toUpperCase()`.
- **`frontend/app/(tabs)/schedule.tsx`** — league `FilterSlider` now passes `data` with `label: translateLeague(l)` instead of the raw `availableLeagues` codes.
- **`frontend/app/refresh.tsx`** — per-league refresh buttons now render `translateLeague(league)` instead of `league.replace('-', ' ').toUpperCase()`.
- **`frontend/docs/utils.tsx.md`** — documents `translateLeague()`.

## Changed: Revealed scores persist across tab navigation for the session

The shared revealed-game set now survives a card remount instead of being cleared
when the user navigates between tabs. Revealing a game on the index, Schedule, or
Calendar therefore reveals that same game on the other pages during the current
app session. Reveals remain in memory only and are not persisted across sessions.
The shared key uses the unordered team pair and UTC start date/hour rather than
the provider's match ID, so pages can recognize the same game even when their
IDs differ.

### Changes

- **`frontend/components/CardLarge.tsx`** — restores a game's revealed state from
  the session-level set when the card mounts and keeps duplicate cards synchronized.
- **`frontend/utils/scoreVisibility.ts`** and
  **`frontend/utils/scoreVisibility.test.ts`** — define and test the shared
  team/date/hour game identity and when a hidden-mode change resets a reveal.
- **`frontend/docs/components/CardLarge.tsx.md`**, **`frontend/docs/scoreVisibility.ts.md`**,
  **`frontend/docs/index.tsx.md`**, **`frontend/docs/schedule.tsx.md`**, and
  **`frontend/docs/calendar.tsx.md`** — document session-wide reveal behavior.

## Fixed: Shared score visibility on Schedule and Calendar

Schedule's game cards explicitly forced every score to show, bypassing the
shared score preference. Those overrides are removed so Schedule cards use the
same hide-all and hide-favorites behavior as the index. The index now broadcasts
score preference changes so already-mounted cards on Calendar and other tabs
update immediately. In hidden modes, each card's eye button still reveals its
score.

### Changes

- **`frontend/app/(tabs)/schedule.tsx`** — lets game cards use the persisted score
  visibility preference rather than forcing scores visible.
- **`frontend/app/(tabs)/index.tsx`** — dispatches `scoresUpdated` when the user
  changes the score preference.
- **`frontend/docs/schedule.tsx.md`**, **`frontend/docs/calendar.tsx.md`**,
  **`frontend/docs/index.tsx.md`**, and **`frontend/docs/components/CardLarge.tsx.md`**
  — document score-mode propagation and per-card reveal behavior.

## Changed: Schedule auto-scroll follows the nearest matching game

After changing the selected team, league, or opponent, Schedule now waits for the
matching games to load and scrolls to the chronologically nearest upcoming game.
If there is no upcoming game in the displayed results, it targets the most recent
past game instead.

### Changes

- **`frontend/app/(tabs)/schedule.tsx`** — defers selection-triggered scrolling until
  the new games are ready.
- **`frontend/utils/scheduleScrollTarget.ts`** — selects the closest upcoming game,
  falling back to the latest past game.
- **`frontend/utils/scheduleScrollTarget.test.ts`** — covers upcoming, past fallback,
  and invalid-date cases.
- **`frontend/docs/schedule.tsx.md`** and **`frontend/docs/scheduleScrollTarget.ts.md`**
  — document the selection and fallback behavior.

## Added: Favorite-only score hiding on the index

The index score selector now offers three modes: show every score, hide every score
until its card's eye button is pressed, or show non-favorite scores while keeping
favorite-team scores hidden until revealed. The favorite-only mode applies to
in-progress games as well as past games. The same three choices are available in
the favorites modal, and the preference is persisted locally and synchronized to
Firestore. Existing binary score toggle consumers remain supported.

### Changes

- **`frontend/app/(tabs)/index.tsx`** — adds the three score visibility choices and
  persists and forwards the selected mode through each game accordion.
- **`frontend/components/ScoreToggle.tsx`** and **`frontend/components/FavModal.tsx`**
  — expose the same three modes in the favorites modal while retaining binary-toggle compatibility.
- **`frontend/components/Accordion.tsx`** and **`frontend/components/CardLarge.tsx`**
  — support hiding a favorite game's score until explicitly revealed.
- **`frontend/utils/types.tsx`** and **`frontend/utils/syncService.ts`** — define,
  persist, and synchronize the score visibility preference with legacy boolean fallback.
- **`frontend/utils/scoreVisibility.ts`** — applies the favorite-only concealment rule
  only to games that actually involve a favorite team, with tests for live and past games.
- **`frontend/docs/index.tsx.md`**, **`frontend/docs/components/Accordion.tsx.md`**,
  **`frontend/docs/components/CardLarge.tsx.md`**, **`frontend/docs/components/FavModal.tsx.md`**,
  **`frontend/docs/components/ScoreToggle.tsx.md`**, **`frontend/docs/syncService.ts.md`**,
  **`frontend/docs/types.tsx.md`**, and **`frontend/docs/scoreVisibility.ts.md`** —
  document the new behavior.

## Fixed: Instant search filtering in Selector and Olympic deduplication

When searching in the `Selector` modal, filtering previously waited 700ms for a debounce timer before updating the list, causing the entire unfiltered list (showing unrelated teams) to remain visible while typing. The search now applies exact substring matches immediately on every keystroke, while the 350ms debounce is reserved exclusively for the heavier fuzzy search fallback when no exact matches exist. Additionally, `fetchTeams()` deduplicates merged regular and Olympic entries by `uniqueId` to prevent duplicate team cache entries.

### Changes

- **`frontend/components/Selector.tsx`** — filters exact matches immediately on `search` input and reduces debounce to 350ms for fuzzy search.
- **`frontend/utils/fetchData.ts`** — deduplicates background-fetched teams by `uniqueId` when merging regular and Olympic datasets.
- **`frontend/docs/components/Selector.tsx.md`** — document immediate search and debounced fuzzy fallback.

## Changed: Web export uses client-side rendering

The web export now uses Expo Router's single-page output instead of statically rendering every route. This avoids rendering React Navigation's layout-effect-based screens on the server and prevents React Native Web's deprecated `pointerEvents` prop warning during static prerendering. Web hosting must serve the generated `index.html` for app routes.

### Changes

- **`frontend/app.json`** — sets `expo.web.output` to `"single"` to disable static route prerendering.

## Added: Fuzzy team search in Selector (typo-tolerant search)

When searching for a team or league in the `Selector` modal, typing a typo or omitting spaces (e.g. `"new jerzey"`, `"nou jersey"`, `"newjersey"`, `"jarz"`, or `"mlf"`) now returns the closest matches instead of showing nothing. A fuzzy search based on Levenshtein distance (`frontend/utils/fuzzySearch.ts`) finds the nearest options and displays a localized message explaining that no exact match was found. The search respects any currently selected league filter. League chips exclude the special "All" option and any league named "all", showing only one localized global "All" chip when multiple leagues exist.

Fuzzy ranking compares query words against label words and compact substrings, so a close word match such as `"jarsey"` → `"Jersey"` is ranked ahead of unrelated full labels.

### Changes

- **`frontend/utils/fuzzySearch.ts`** — new file: Levenshtein distance computation + `fuzzySearchOptions()` helper returning closest matches sorted by edit distance.
- **`frontend/components/Selector.tsx`** — when no exact substring match is found, falls back to fuzzy search and shows the closest results with an informational message.
- **`frontend/utils/utils.tsx`** — adds a localized closest-matches label in all supported languages.
- **`frontend/docs/components/Selector.tsx.md`** — documents the fuzzy search behaviour.
- **`frontend/docs/utils/fuzzySearch.ts.md`** — documents the new utility.

## Changed: Priority order for past-day league games

Past-day game sections now put games involving favorite teams first, bookmarked
games second, and all remaining games last. Within each priority, games are
ordered by start time from oldest to newest. The API-provided league grouping
and league order are unchanged.

### Changes

- **`frontend/app/(tabs)/index.tsx`** — `visibleLeagueGroups` applies the
  client-side priority and chronological sorting after filtering each league.
- **`frontend/docs/index.tsx.md`** — documents the past-day game ordering.

## Fixed: Frontend React hook dependency warnings

Corrected the remaining React hook dependency warnings across the frontend.
Effects and callbacks now use their required dependencies or current callback
references, and date-list effects settle when their current range is valid.
This keeps initialization and selection refreshes responsive without repeated
state-update loops.

### Changes

- **`frontend/app/(tabs)/_layout.tsx`**, **`frontend/app/(tabs)/calendar.tsx`**,
  **`frontend/app/(tabs)/schedule.tsx`**, **`frontend/components/CardLarge.tsx`**,
  and **`frontend/components/SliderDatePicker.tsx`** — corrected hook dependencies
  and stabilized callbacks/initialization where appropriate.


## Added: stale-while-revalidate for results on the Schedule screen

When many games are in progress simultaneously, fetching results used to block the UI (`isLoading` stayed `true` until `fetchResultsByTeam` / `fetchResultsByLeague` completed). The Schedule screen now follows a stale-while-revalidate strategy:

- **Cached results are displayed immediately** — the last known results stored under `scheduleResults_<team|league>` in localStorage are shown right away when `showPreviousScores` is enabled, with no network wait
- **Games load normally** — remaining/upcoming games are fetched from the API with the loading indicator
- **Results refresh in the background** — a fire-and-forget fetch updates scores without blocking; when it settles, the UI and the localStorage cache are replaced with the freshest results

### Changes

- **`frontend/app/(tabs)/schedule.tsx`** — `getGamesFromApi()` now reads cached results (`scheduleResults_<team|league>`) and calls `setResults()` synchronously before any network call; the inline `await fetchResultsByTeam` / `fetchResultsByLeague` + `setResults` was removed from both the `"all"` and team branches and replaced with a non-blocking background refresh (`void refreshResults()`) that updates state and cache once the fetch settles
- **`frontend/docs/schedule.tsx.md`** — `getGamesFromApi()` and Data Flow sections updated to describe the stale-while-revalidate results behavior



## Reduced: leagues cache on the index page (stale-while-revalidate: 72 h valid, background refresh after 6 h)

The `leagues` cache used by the index page now follows a stale-while-revalidate strategy:
- The cached value is returned immediately for up to **72 h** (no network call at all).
- If the cached value is older than **6 h**, a background refresh is triggered so
  the list stays in sync (e.g. after a timezone change) — the UI is never blocked,
  the cached value is returned right away and the cache is updated once the
  background fetch settles.
- If the cache is missing or older than 72 h, the call fetches synchronously
  and waits for the response.

### Changes

- **`frontend/utils/fetchData.ts`** — `fetchLeagues()` implements stale-while-revalidate
  with `LEAGUES_CACHE_TTL_HOURS = 72` and `LEAGUES_BACKGROUND_REFRESH_HOURS = 6`,
  plus a new internal `fetchLeaguesData()` helper used for both foreground and
  background fetches.
- **`frontend/docs/fetchData.ts.md`** — `fetchLeagues()` strategy updated.

## Added: request cancellation (AbortController) on navigation / parameter change across all screens

Every front-to-back API call can now be cancelled when the user changes page, date, or filter parameters, preventing useless backend calls from piling up.

### Changes

- **`frontend/utils/fetchData.ts`** — `fetchWithTimeout()` and `fetchWithCacheStrategy()` accept an optional `signal?: AbortSignal` as their last parameter and forward it to the underlying `fetch`. When the signal aborts, the error propagates immediately: no cache fallback and no retry, so a superseded request can never write stale data into the cache. All game-fetching helpers (`fetchGamesByHour`, `fetchGamesByLeagueDay`, `fetchGames`, `fetchLiveScores`, `fetchRemainingGamesByTeam`, `fetchResultsByTeam`, `fetchResultsByLeague`, `fetchRemainingGamesByLeague`, `smallFetchRemainingGamesByLeague`, `fetchDateRangeFromApi`, `fetchClosestDates`) now support cancellation.
- **`frontend/app/(tabs)/schedule.tsx`** — the `getGamesFromApi(seq?, signal?)` chain forwards the signal to every helper it calls (`smallFetchRemainingGamesByLeague`, `fetchRemainingGamesByLeague`, `fetchResultsByLeague`, `fetchResultsByTeam`, `fetchRemainingGamesByTeam`). The 300 ms debounce on a team switch aborts the previous request, and the `fetchSequenceRef` guard ignores stale responses.
- **`frontend/app/(tabs)/index.tsx`** — added `abortControllerRef` + `fetchSequenceRef` to `getGamesFromApi(dateToFetch, signal?)`. Any in-flight request is aborted when the date changes (slider, calendar, swipe, route param), on league update, on retry, and on unmount. Stale responses are ignored before every state update.
- **`frontend/app/(tabs)/calendar.tsx`** — added `abortControllerRef` to `getGamesFromApi(startDate?, endDate?, signal?)`. The raw `fetch()` now passes `{ signal }`. Any in-flight request is aborted when the date range changes, when the team selection changes, on the `dateRangeUpdated` event, on mount re-initialization, and on unmount.
- **Refresh screen untouched** — `frontend/app/refresh.tsx` (manual league/teams/scores refresh) intentionally keeps its long-running POST requests: aborting them would cancel a refresh the user explicitly asked for. `refreshGamesLeague()` and `refreshTeams()` therefore accept no `AbortSignal`.
- **Docs** — `frontend/docs/fetchData.ts.md`, `frontend/docs/index.tsx.md`, `frontend/docs/calendar.tsx.md`, `frontend/docs/schedule.tsx.md` updated (signal parameters + abort flow).


## Reverted: league-results bounds on the Schedule "All" selection (performance issues)

The successive bounds added on the league-results route (`GET /games/league/:league/results`) — a frontend `startDate` ("N years" window), then a backend default ("5000 results or 4 years", then "2500 results, no date bound, newest-first") — caused performance issues. They are fully reverted on both sides:

- the frontend no longer sends any `startDate` (the `yearsBeforeCurrentYear` helper and its tests are gone);
- the backend is back to its historical contract: `findResultsByLeague()` defaults to `startDate = maxYearBeforeDelete` years ago and `maxResults = 5000` (oldest-first), `filterGames()` always applies the `gameDate` lower bound, and the `sortDirection` / `leagueResults*` additions are gone.

### Changes

- **`frontend/app/(tabs)/schedule.tsx`** — `getGamesFromApi()` "All" branch calls `fetchResultsByLeague` without `startDate` again; the team branch is unchanged.
- **`frontend/utils/date.ts`** / **`frontend/utils/date.test.ts`** — `yearsBeforeCurrentYear` helper and tests removed.
- **`backend/src/games/games.service.ts`** — `findResultsByLeague()` / `filterGames()` restored to the previous behaviour; `leagueResultsMaxResults` and `sortDirection` removed.
- **`backend/src/games/tests/games.service.spec.ts`** — `findResultsByLeague` suite back to the retention-window / 5000-cap assertions.
- **Docs** — `frontend/docs/schedule.tsx.md`, `backend/docs/games/games.service.ts.md`, `backend/docs/games/games.controller.ts.md` restored.

## Fixed: request storm on rapid team/league selection in Schedule

Every team/league change used to relaunch a chain of 2–3 sequential API calls without cancelling previous
in-flight requests, piling up HTTP calls on the backend.

### Changes

- **`frontend/app/(tabs)/schedule.tsx`** — added a 300 ms debounce (`debounceTimerRef`) on selection changes,
  an `AbortController` (`abortControllerRef`) that cancels the previous request before starting a new one,
  and a `fetchSequenceRef` guard so responses from a superseded selection are ignored before every
  `setGames`/`setResults`/`setIsLoading`.
- **`frontend/utils/fetchData.ts`** — `fetchWithTimeout()` and `fetchWithCacheStrategy()` accept an optional
  `signal?: AbortSignal`; when aborted the error propagates immediately (no cache fallback, no retry).
  `fetchRemainingGamesByTeam()`, `fetchResultsByTeam()`, `fetchResultsByLeague()` and
  `fetchRemainingGamesByLeague()` forward the signal.
- **Docs** — `frontend/docs/schedule.tsx.md`, `frontend/docs/fetchData.ts.md` updated (new refs + abort flow).

## Changed: Schedule screen no longer shows a blank screen for invalid league/team params

When the Schedule screen is opened with URL params that do not match any known league or team (e.g. `/schedule?league=NBL&team=NBL-TET`), it previously ended with an empty `games` state and a blank/loading screen because `getGamesFromApi()` was never triggered.

`getSelectedTeams()` now handles these cases:

- **Unknown league**: a random available league is selected and the team is set to `'all'`
- **Known league, unknown team**: the league is kept and the team is set to `'all'`

In both cases the screen renders the league's games (`team = 'all'`) instead of staying blank.

### Changes

- **`frontend/app/(tabs)/schedule.tsx`** — `getSelectedTeams()`: when `forcedLeague` is not found in the teams catalog, picks a random league and forces `team = 'all'`; when the league is known but the forced team does not belong to it, forces `team = 'all'` for that league.
- **Docs** — `frontend/docs/schedule.tsx.md` updated.

## Removed: legacy `FAVORITES` group handling from the day view

The day view no longer defensively drops a leading `FAVORITES` group from the `/games/league-day` payload: the backend route has been cleaned up in the same change (it no longer accepts a `favoriteTeams` query param nor returns such a group — see `backend/CHANGELOG_ARCHITECTURE.md`), so there is nothing left to drop. `FAVORITES_GROUP_KEY` and its `group.key !== FAVORITES_GROUP_KEY` filter in `visibleLeagueGroups` are gone. The star FAVORITES chip behavior is unchanged: it still filters favorite-team games client-side, on any date, inside each league group for past days.

Until the backend is redeployed, no stale payload can reintroduce the group either: the new frontend never sends `favoriteTeams`, and the group was only ever built when that param matched games of the day.

### Changes

- **`frontend/app/(tabs)/index.tsx`** — removed the `FAVORITES_GROUP_KEY` constant and its filter in `visibleLeagueGroups`; related comments updated.
- **`frontend/utils/types.tsx`** — `LeagueDayGroup` doc: `key` is only a league code, the route never returns a favorites section.
- **Docs** — `frontend/docs/index.tsx.md`, `frontend/docs/types.tsx.md`, `frontend/docs/fetchData.ts.md` no longer describe a legacy/dropped favorites group.

## Changed: star FAVORITES chip now sits before BOOKMARKS

The league filter of the day view now orders its pseudo-chips **ALL → ⭐ FAVORITES → BOOKMARKS → leagues**: the star chip moved from the right of BOOKMARKS to its left. The order comes from `FilterSlider`'s `sortedItems`, and the chip `data` array of `index.tsx` was reordered to match, so the position stays the same even when sorting is disabled.

### Changes

- **`frontend/components/FilterSlider.tsx`** — `sortedItems`: the `FAVORITES` item is assembled before the `BOOKMARKS` item.
- **`frontend/app/(tabs)/index.tsx`** — league-filter `data`: the star entry is now declared before the BOOKMARKS entry (comment updated).
- **Docs** — `frontend/docs/components/FilterSlider.tsx.md` (sort order) and `frontend/docs/index.tsx.md` (chip position) updated.

## Fixed: day view reacts immediately to bookmark toggles (missing `gamesSelected` dep)

`visibleGamesByHour` uses `gamesSelected` to apply the BOOKMARKS chip filter, but the memo's dependency array omitted it, so toggling a bookmark while the BOOKMARKS chip was active on today/an upcoming day did not refresh the sections until another dependency changed. `gamesSelected` (max 10 items, stable state reference) is now part of the dependencies, matching `visibleLeagueGroups` which already declared it. This also clears the last `react-hooks/exhaustive-deps` warning introduced by the day-view filter rework.

### Changes

- **`frontend/app/(tabs)/index.tsx`** — `visibleGamesByHour` dependency array: added `gamesSelected`.
- **`frontend/docs/index.tsx.md`** — `visibleGamesByHour` documents the `gamesSelected` dependency.

## Changed: day-view accordion order (In Progress → Final → Scheduled → Ended)

For the current/upcoming day, the status sections were rendered in the order In Progress → Scheduled (by hour) → Final → Ended. They now follow a fixed order: **In Progress → Final → Scheduled (by hour, chronological) → Ended** at the bottom. The groups are assembled in the new order directly (the chronological sort now applies only to the scheduled hour sections, so In Progress can never drift below a future hour section); empty sections are still omitted, and past-day (league) groups are untouched.

### Changes

- **`frontend/app/(tabs)/index.tsx`** — `visibleGamesByHour` builds the chronological `scheduledSections` list first, then pushes In Progress, Final, the scheduled sections, and Ended.
- **`frontend/docs/index.tsx.md`** — Key Features and `visibleGamesByHour` document the new fixed section order.

## Changed: star FAVORITES chip in the league filter (client-side, any date)

The day view's `FAVORITES` filter is now a **star chip** in the league `FilterSlider`, sorted right after BOOKMARKS (filled `star` while at least one game of the displayed day involves a favorite team, outlined `star-o` otherwise). Like BOOKMARKS, it is only available when it has something to show: `disabledFilters` dims it and blocks taps when the displayed day has no favorite game.

When active, it keeps only favorite-team games on **any** date: for today/upcoming dates the filter runs in `visibleGamesByHour` *before* the status categorization (so past, in-progress and scheduled favorite games all show), and for past dates it runs client-side *inside each league group* (`visibleLeagueGroups`), replacing the former dedicated favorites section of the past-day view. The backend `FAVORITES` group is always dropped defensively, `/games/league-day` no longer receives `favoriteTeams`, and the past-day refetch-on-favorites-change effect is gone (filtering no longer needs a request).

### Changes

- **`frontend/app/(tabs)/index.tsx`** — new `hasFavorites` memo (via `getFavoriteGameIndex`, Olympic-aware) driving the star icon and the `disabledFilters` entry; `visibleLeagueGroups` always drops `FAVORITES_GROUP_KEY` and filters favorites per league section; `visibleSections` labels past-day groups by league only; removed `favoriteTeamsRef`, `leagueDayFavoritesKeyRef` and the favorites refetch effect; past-day fetch calls `fetchGamesByLeagueDay(YYYYMMDD, 1000)`.
- **`frontend/components/FilterSlider.tsx`** — stable sort position for the `FAVORITES` chip: after ALL and BOOKMARKS, before league items.
- **`frontend/utils/fetchData.ts`** — `fetchGamesByLeagueDay(date, limit?, skip?)` no longer accepts/sends `favoriteTeams`.
- **`frontend/utils/fetchData.test.ts`** — asserts the league-day request carries no `favoriteTeams` param.
- **`frontend/utils/types.tsx`** — `LeagueDayGroup` comment: the `FAVORITES` group is legacy and dropped by the day screen.
- **Docs** — `frontend/docs/index.tsx.md`, `frontend/docs/components/FilterSlider.tsx.md`, `frontend/docs/fetchData.ts.md`, `frontend/docs/types.tsx.md` updated to match.

## Changed: match-card status is translated (lowercase) and live games show their time

Raw backend status keywords (e.g. `SCHEDULED`) no longer render verbatim on the match cards. The pre-existing `displayGameStatus()` helper in `CardLarge.tsx` (keyword → `translateWord()` + first letter uppercase, e.g. `SCHEDULED` → `Programmé`) is now actually applied at every point where the raw `gameStatus` could reach the center pill (`timeText`), in all places where the card appears (calendar, schedule, favorites…). A match in progress keeps showing its time (`"{clock} - {period}"`, e.g. `"20:00 - 2nd Period"`), which takes priority over the keyword translation.

### Changes

- **`frontend/components/CardLarge.tsx`** — `displayGameStatus()` applied in the *started 4h+ ago*, *live* (period-only fallback) and *has score today* branches of the `timeText` computation.
- **`frontend/docs/components/CardLarge.tsx.md`** — Time Text Logic documents the keyword translation and live-time priority.

## Changed: GameModal status text and close (X) share one line

In the game popup, the status/date line and the close button used to be two separate blocks, so the (X) appeared **below** the text. They now sit on a single header row at the top of the card.

### Changes

- **`frontend/components/GameModal.tsx`** — `{renderStatusText()}` and the close button are wrapped in a new `styles.statusRow` (`flexDirection: 'row'`, `alignItems: 'center'`, `width: '100%'`). The text keeps the exact center of the card: `styles.dateText` now has `flex: 1` with `textAlign: 'center'` and is framed by an invisible `styles.statusSpacer` (30×30) on the left and the button on the right. `styles.closeButton` changed from `alignSelf: 'flex-end'` + `padding: 5` (a column-flow rule) to a fixed **30×30 centered box** mirroring the spacer, and the button gained `accessibilityRole="button"` / `accessibilityLabel="Close"`. `dateText`'s `marginBottom: 20` moved to `statusRow` — kept inside the row it would have pushed the text out of alignment with the icon.
- **`frontend/docs/components/GameModal.tsx.md`** — new "Status text and close (X) on one line" feature bullet; `renderStatusText()` section describes the header row.
- **`frontend/docs/components/DatePicker.tsx.md`** — removed the now-stale "identical to `GameModal`'s `closeButton` style" claim.

## Fixed: Olympic teams display and deduplication in team selectors

Olympic teams were mishandled in the league-based team selector and silently dropped from favorites:
- The `league` of an Olympic team derived from its id (`uniqueId.split('-')[0]` → `OLYMPICS`) never matched any league chip (`OLYMPICS-MEN` / `OLYMPICS-WOMEN`), so Olympic teams were hidden when a selector was filtered to the Olympics chip and shown regardless of the selected league otherwise.
- `FavModal.handleSave()` filtered favorites with `team.split('-')[0]`, which yields `OLYMPICS` for Olympic ids — absent from the selected leagues — so Olympic favorites were silently excluded on save.

- **`frontend/utils/fetchData.ts`** — `getTeamLeagueFromId(uniqueId)` collapses `OLYMPICS-HOCKEY/BASKETBALL-(MEN|WOMEN)-PAYS` to `OLYMPICS-MEN` / `OLYMPICS-WOMEN` (any other id keeps its first segment). `teamsEnumToTeamArray()` (now exported) uses it for the `league` field. `getOlympicTeamGroupKey(teamId)` now also accepts the unified backend display ids (`OLYMPICS-{GENDER}-{COUNTRY}`, e.g. `OLYMPICS-WOMEN-USA`) and groups them by gender/country, so selectors, favorites and match requests keep working once `GET /teams` returns unified ids.
- **`frontend/components/Selector.tsx`** — `getOptions()` derives each option's `league` via `getTeamLeagueFromId()`.
- **`frontend/components/FavModal.tsx`** — `handleSave()` filters favorites with `getTeamLeagueFromId(team)` so Olympic ids match their `OLYMPICS-MEN` / `OLYMPICS-WOMEN` chip and are no longer dropped.
- **`frontend/utils/fetchData.test.ts`** — covers `getTeamLeagueFromId` and `teamsEnumToTeamArray` Olympic league derivation.

## Changed: instant team catalog on cold start (session storage + Teams.tsx fallback)

`fetchTeams()` no longer waits for the network before showing teams. On app start it returns:

1. the **session-storage** copy if still fresh (< 24 h, key `teams_session`);
2. otherwise the static `TeamsEnum` constant from `frontend/constants/Teams.tsx` **instantly** — this file is generated backend-side and only contains teams that actually play (≥10 active games for regular leagues, ≥1 for Olympic teams);
3. then `GET /teams?minGames=10` (regular teams) and `GET /teams?minGames=1` (Olympic teams) run in the background, the results are merged, the session-storage copy is replaced, and a `teamsSessionUpdated` window event is dispatched so already-mounted screens (Schedule, Calendar, Favorites) re-render with real metadata (logos, colors, …).

The catalog behind `fetchTeams()` and `Teams.tsx` only lists teams with enough active games — opponents with fewer games may not have metadata available in the catalog. Only the *selection* surfaces are further narrowed by `selectableMinGames` / `isActive`.

- **`frontend/utils/fetchData.ts`** — `fetchTeams()` now checks session storage first, falls back to `Teams.tsx`, and refreshes from the API in the background; new helpers `isSessionCacheValid()`, `saveSessionCache()`, `getSessionCache()` and `teamsEnumToTeamArray()`.
- **`frontend/app/(tabs)/_layout.tsx`** — loads teams via `fetchTeams()` and keeps the `localStorage` `teams` copy warm.
- **`frontend/app/(tabs)/schedule.tsx`**, **`frontend/app/(tabs)/calendar.tsx`**, **`frontend/components/FavModal.tsx`** — listen for `teamsSessionUpdated` and refresh their local teams state.

## Changed: team selectors only offer teams that actually play

The three **selection** surfaces — the global favorites modal, the Calendar team picker and the main team filter of the Schedule screen — now only offer teams having more than `selectableMinGames` official games (`frontend/constants/Constants.js`, currently `4`) **and still active** (teams marked `isActive: false` are retired/historical and never pickable), so the long tail of franchises that never plays (or only plays preseason exhibitions) can no longer be picked.

- **`frontend/utils/fetchData.ts`** — new `fetchSelectableTeams()` (calls `GET /teams?minGames=…`, which also excludes retired teams, 24 h-cached under `teams_selectable_v3`, versioned so any change to the selection rules invalidates stored lists, returns `[]` on failure) and `restrictToSelectableTeams(teams, selectableTeams, keepIds)`, which narrows a roster while **always keeping the ids in `keepIds`**: an existing favorite or current selection stays visible and removable instead of rendering as a blank row, and an empty selectable list (fetch failed / not loaded) leaves the roster untouched so a failed request can never lock the user out of every selector.
- **`frontend/components/FavModal.tsx`** — the static `TeamsEnum` constant is gone; the modal builds `teamsForFavorites` from `fetchTeams()` (full catalog, for labels/logos) narrowed by `fetchSelectableTeams()`. Existing favorites are passed as `keepIds`.
- **`frontend/app/(tabs)/calendar.tsx`** — `teamsAvailableForReorder` is narrowed the same way, with `teamsSelected` as `keepIds`.
- **`frontend/app/(tabs)/schedule.tsx`** — new `selectableTeamsForSelector` memo narrows the team chips and the search selector (`keepIds = [teamSelected, 'all']`, so the `'all'` pseudo-team is pinned). `teamsForSelector` stays the **full** roster on purpose: it resolves the metadata of the **opponents** listed by `uniqueTeamsFromGames`, and the opponent (VS) filter remains unrestricted — a game always displays both of its teams.

Only selection is restricted; display never is. The backend-side threshold (and its preseason exclusion) lives in `backend/CHANGELOG_ARCHITECTURE.md`.

Updated `fetchData.ts`, `FavModal.tsx`, `calendar.tsx`, `schedule.tsx`, `Constants.js`, and their documentation.

## Changed: missing team palettes

Replaced the supplied university and professional-team placeholder palettes,
reusing each university's colors across its sport-specific team keys. Added
PWHL Detroit, Hamilton, Las Vegas, and San Jose palettes to the frontend map.

## Changed: Calendar favorites support bulk selection and removal

The FAVORIS modal now has a checkbox next to each card's league logo so users can select individual games without changing the normal card press behavior. The two delete buttons are explicitly labelled as deleting the selection or all favorites, and all new action labels are translated in the supported languages.

Updated Calendar, `CardLarge`, `GamesSelected`, shared component types, and their documentation.

The bulk-selection checkbox icon and touch target have been slightly enlarged for easier tapping.
Its color now matches the game's bookmark icon in both light and dark themes.

## Changed: past games can be bookmarked from game cards

The card's top-right bookmark control is now available for past games too, so users can add or remove a past game from favorites using the same interaction as an upcoming game.

Updated `frontend/components/CardLarge.tsx` and its documentation.

## Changed: Calendar favorites retain and dim past games

Calendar no longer deletes bookmarked games from its persisted selection simply because their date is before today. Past games remain in the FAVORIS modal and their cards are rendered at reduced opacity.

Updated `calendar.tsx`, `GamesSelected.tsx`, `Accordion.tsx`, and their documentation.

## Fixed: stale past days are pruned from the Game of the Day cache

The persisted `gamesDay` cache is now pruned on restore and before cache updates are saved. Days older than yesterday no longer remain stored just because the user did not trigger the prefetch path.

Updated `frontend/app/(tabs)/index.tsx` and its documentation.

## Changed: long team names scale down consistently in the game modal

On compact screens, the two team names share a font size determined by the longer name in the matchup. Wider screens keep the normal font size and the centered names with symmetric favorite-star side slots.

Updated `frontend/components/GameModal.tsx`, its tests, and component documentation.

## Fixed: favorite stars sit beside both second name lines

In GameModal, both teams' favorite stars now sit immediately beside the last word on the second name line. Compact screens retain the matchup-based smaller font size; wider screens keep the normal size.

## Changed: restore responsive team-name and favorite-star layout

Compact screens place each favorite star below its team name, with both names sharing a font size based on the longer name and using the available team-column width. Text scales down as needed to stay within two lines. Wider screens restore the prior inline star placement beside the team name.

Updated `frontend/components/GameModal.tsx`, its tests, and component documentation.

Updated `frontend/components/GameModal.tsx`, its tests, and component documentation.

## Fixed: Schedule requests include both Olympic sports

Schedule team-game and team-result requests now send both hockey and basketball team ids for an Olympic country selection. This avoids relying on the deployed backend to expand a single sport-specific id. The remaining-games cache is keyed by the full ID set, so an older hockey-only cache entry cannot mask basketball games.

Updated `frontend/utils/fetchData.ts`, its tests, and `frontend/docs/fetchData.ts.md`.

## Fixed: Olympic favorites include both sports in the day view

The index screen now matches Olympic favorites by country/gender identity when sorting and filtering games. Past-day favorite requests also send both sport-specific ids so the backend's FAVORITES section includes both hockey and basketball games.

Updated `frontend/app/(tabs)/index.tsx`, `frontend/utils/fetchData.ts`, their documentation, and fetchData tests.

## Changed: Olympic team filter labels

Olympic team options remain grouped by country and gender, and display the country name only.

## Fixed: Olympic team filters group countries across hockey and basketball

Olympic hockey and basketball have separate provider team ids, which made a country selection
show only one sport and produced duplicate country choices. The Schedule, Game of the Day, and
Calendar screens now treat ids for the same Olympic country/gender as one identity. Schedule
and Calendar selectors group the roster into one country entry, while game and closest-date
filters include the matching hockey and basketball ids. The backend performs the same expansion
for team-based upcoming, result, date-range, and closest-date queries, so available sports are
found across Olympic years; the Olympic gender and country are retained, but the sport does not
restrict the result. Non-Olympic league behavior is unchanged.

Updated the Schedule, Game of the Day, Calendar and fetchData documentation, plus backend
`games.service` documentation.

## Fixed: burger-menu scroll buttons showed as disabled after opening a page

`ActionButton` kept `canScrollToTop` / `canScrollToBottom` in sync only through `onScroll` events, both initialized to `false`. Opening a page at the top never emits a scroll event (the focus `scrollTo({ y: 0 })` is a no-op there), and the page content is often still being fetched at that moment: when the fetch completes, the content grows without emitting an event either. The scroll-to-top / scroll-to-bottom buttons in the burger menu therefore stayed dimmed and disabled even though the page could scroll — most visible right after opening a page.

`ActionButton` now re-measures the scroll view directly from the scrollable node (`getScrollableNode()` on web) when the burger menu opens, and on every render while the menu stays open, so the buttons always reflect the current scrollability.

Updated `frontend/components/ActionButton.tsx` and `frontend/docs/components/ActionButton.tsx.md`.

## Fixed: calendar top bar background now matches the other tabs

On the calendar screen, the `PageHeader` was rendered directly on the root `ThemedView`, so the area behind the logo bar was painted with the raw theme background (`#151718` dark / `#fff` light). On `index.tsx` and `schedule.tsx`, the `PageHeader` sits **inside** the sticky `ThemedView` that uses the page background (`#121212` dark / `#F0F0F0` light). Result: the calendar's top bar looked lighter than the other tabs (and slightly different from its own filter bands below).

The `PageHeader` is now the first child of that sticky zone on `calendar.tsx`, exactly like the other two screens, so the header and the filter bands share one uniform background.

Updated `frontend/app/(tabs)/calendar.tsx` and `frontend/docs/calendar.tsx.md`.

## Changed: floating actions menu

The bottom-right floating button now opens a burger menu with separate scroll-to-top, scroll-to-bottom, and favorites actions stacked above it. The burger becomes a close button while the actions are expanded. Scroll actions are dimmed and disabled at their respective ends, and scrolling the screen closes the menu. All menu buttons use the shared `Colors` palette for their theme-aware background, border, and icon colors.

Updated `frontend/components/ActionButton.tsx`, its per-file documentation, and the burger/close icon mappings in `frontend/components/ui/IconSymbol.tsx`.

## Changed: combined league and team filter accordions

The index and schedule screens now place the league and team filters inside one accordion at every viewport size. On the schedule screen, team and opponent selectors remain side by side on wide screens.

Updated `frontend/app/(tabs)/index.tsx`, `frontend/app/(tabs)/schedule.tsx`, and their per-screen documentation.

## Removed: obsolete non-accordion filter branches

Removed the leftover screen-size checks that assumed filters were not accordions on wide screens. Dynamic date labels now work on all screen sizes, and the schedule sticky-header offset accounts for accordions everywhere.

Updated `frontend/app/(tabs)/index.tsx`, `frontend/app/(tabs)/schedule.tsx`, and their per-screen documentation.

## Fixed: all pre-existing TypeScript errors (`tsc --noEmit` now clean)

`npx tsc --noEmit` went from **20 errors** to **0** (the project builds with Metro/Babel, so these never blocked bundling, but they are now resolved). Changes are type-level only, except where noted:

1. `utils/utils.tsx` — typed the implicit-`any` parameters: `randomNumber(max: number)`, `brightenColor(color: string, amount?)` and its inner `.map((c: string) => …)`.
2. `utils/dateRange.ts` + `utils/fetchData.ts` — **implemented the league-scoped date-range feature that the test and `docs/dateRange.ts.md` already described** but which was never written:
   - `getDateRangeLimits(leagues?)` / `fetchDateRangeLimits(leagues?, force?)` accept an optional leagues array and use a scoped cache key (`dateRangeLimits` globally, `dateRangeLimits_<LEAGUES>` otherwise).
   - `fetchDateRangeFromApi(leagues?, force?)` sends `?leagues=…` and, when `force = true`, bypasses the 24h API cache. Fully backward compatible (all args optional). `utils/dateRange.test.ts` (7 tests) passes against the real implementation.
3. `app/refresh.tsx` — replaced invalid RN string style values with numbers: `padding: '20px'` → `20`, and three `fontSize: '16px'` → `16` (React Native `ViewStyle`/`TextStyle` require numeric lengths).
4. `components/Accordion.tsx` — `homeGameVisibility` default `false` → `'all'` to match its `HomeGameFilter` type.
5. `components/ExternalLink.tsx` — cast `href` to `ComponentProps<typeof Link>['href']` (expo-router typed routes reject a plain `string`).
6. `components/FilterAccordion.tsx` — removed the invalid `underlayColor` prop (not part of `ListItemAccordionProps`).
7. `components/Selector.tsx` — removed the dead `styles.leagueChipText` reference (the style never existed; the inline `{ color }`/selected styles already cover it).
8. `components/SliderDatePicker.tsx` — `fontWeight: 'bolder'` → `'bold'` (`'bolder'` is not a valid RN `fontWeight`).
9. `components/ui/IconSymbol.tsx` — `style` prop type `StyleProp<ViewStyle>` → `StyleProp<TextStyle>` to match what `MaterialIcons` accepts.

### Verification

- `npx tsc --noEmit` → exit 0, 0 errors.
- `npx jest` → 8 suites, 105 tests, all passing.

### Files

- `utils/utils.tsx`, `utils/dateRange.ts`, `utils/fetchData.ts`, `app/refresh.tsx`, `components/Accordion.tsx`, `components/ExternalLink.tsx`, `components/FilterAccordion.tsx`, `components/Selector.tsx`, `components/SliderDatePicker.tsx`, `components/ui/IconSymbol.tsx`.
- Docs updated: `docs/dateRange.ts.md` (already described the feature), `docs/fetchData.ts.md` (`fetchDateRangeFromApi` signature), `docs/components/Accordion.tsx.md` (`homeGameVisibility` default).

## Changed: filter accordions on every screen size, all open on large screens

### Problem

Filter sections (`FilterAccordion`) only rendered as collapsible accordions on medium screens (`width < ACCORDION_MAX_WIDTH`, 1024px). On large screens they rendered as **static, always-expanded** labelled sections (`Separator` label + content), so there was no way to collapse a filter on desktop.

### Solution

`FilterAccordion` now always renders the collapsible accordion, on every screen size. The screen-size dependency moved entirely to the **default open state**, decided by each screen:

- **Large screens** (`width >= ACCORDION_MAX_WIDTH`): every filter accordion defaults to **open**.
- **Medium screens** (`width < ACCORDION_MAX_WIDTH`): only one relevant filter is open by default:
  - **index** (`Game of the Day`): only the **date** filter is open.
  - **schedule** (`Focus Team`): only the **team/league** filter is open.
  - **calendar**: both stay open (unchanged behaviour, both were already `defaultOpen`).

### Changes

1. `frontend/components/FilterAccordion.tsx` — removed the static-section branch (always renders the accordion), removed the now-unused `isSmallDevice` prop, and removed the `useWindowDimensions`/`Separator` imports that only served that branch. `ACCORDION_MAX_WIDTH` is kept as the medium/large threshold that screens use to pick their default open state.
2. `frontend/app/(tabs)/index.tsx` — `leagueAccordionExpanded` initialised to `width >= ACCORDION_MAX_WIDTH` (closed on medium / open on large); the date accordion's `defaultOpen` changed from `false` to `true` (open everywhere). Dropped the three `isSmallDevice` props.
3. `frontend/app/(tabs)/schedule.tsx` — `isDateAccordionOpen` initialised to `width >= ACCORDION_MAX_WIDTH` and the date/month accordion's `defaultOpen` changed from `false` to `width >= ACCORDION_MAX_WIDTH` (closed on medium / open on large). Dropped the four `isSmallDevice` props.
4. `frontend/app/(tabs)/calendar.tsx` — dropped the two `isSmallDevice` props (both accordions already default to open).
5. `frontend/components/Separator.tsx` — removed the now-unused `label` prop (its only caller was the deleted static branch of `FilterAccordion`); the component is now a plain full-width divider line.

Each screen keeps its responsive *content* layout (stacked on medium, side-by-side on large) — only the accordion chrome is now uniform.

### Files

- `frontend/components/FilterAccordion.tsx` — always-accordion, removed `isSmallDevice` prop and static branch.
- `frontend/components/Separator.tsx` — removed the now-unused `label` prop (docs: `docs/components/Separator.tsx.md`).
- `frontend/app/(tabs)/index.tsx`, `schedule.tsx`, `calendar.tsx` — default open state from `width >= ACCORDION_MAX_WIDTH`, removed `isSmallDevice` props.
- `frontend/docs/components/FilterAccordion.tsx.md`, `frontend/docs/index.tsx.md`, `frontend/docs/schedule.tsx.md`, `frontend/docs/calendar.tsx.md` — docs updated.

## Fixed: dependency vulnerabilities via non-breaking `npm audit fix`

`npm audit fix` (no `--force`) was run to avoid the breaking upgrades that `npm audit fix --force` would impose on an Expo/React Native project (it wants to jump `expo` 52 → 57 and `react-native` 0.76.7 → 0.75.5, which would break the Metro/babel toolchain).

Result: **120 → 94 vulnerabilities**, and **criticals 4 → 1**:

- ✅ removed criticals: `protobufjs` (arbitrary code execution), `shell-quote` (newline injection), `websocket-driver` (compression resource-limit bypass)
- ✅ removed a large batch of highs (brace-expansion, semver-reDoS, `@react-navigation/*`, `@typescript-eslint/*`, `@grpc/grpc-js`, `nanoid`, etc.)
- **no direct dependency version changed** (`expo ~52.0.38`, `react-native 0.76.7`, `react 18.3.1` all intact) — only transitive entries in `package-lock.json` were refreshed.

The one remaining critical is **`tar <=7.5.20`** (hardlink path traversal). Its only listed fix is a nonsensical `expo@44.0.6` downgrade, so it is intentionally **not** applied. It comes in transitively through the Expo/React Native native build tooling (dev-time, not shipped to the app bundle). It will be resolved by a future `expo`/`expo-template` upgrade rather than a forced install here.

> Note: `npx tsc --noEmit` reports ~21 pre-existing errors in `app/refresh.tsx`, `components/Accordion.tsx`, `components/Selector.tsx`, `utils/dateRange.test.ts`, etc. These are unrelated to this change (none reference `node_modules` or any package touched by the audit fix) and existed before it.

## Removed: `game.show`, `game.color`, `game.backgroundColor`, dead `Cards.tsx`, and `Team.value`

### Problem

A second field audit showed more dead code left behind by earlier refactors:

- **`GameFormatted.show`** — always written as `homeTeam.abbrev === teamId`, i.e. an exact duplicate
  of `selectedTeam`, and read by no component.
- **`GameFormatted.color` / `backgroundColor`** — per-game copies of the team colors, only ever read
  by the dead `Cards.tsx`; every live card uses `homeTeamColor`/`awayTeamColor` instead.
- **`components/Cards.tsx`** — the small card variant, superseded by `CardLarge` (rendered by
  `Accordion`/`GamesSelected`), was imported nowhere. Its 17 TypeScript errors were part of the
  pre-existing error count.
- **`Team.value`** — was always written as `value: uniqueId`, so it was a redundant alias of
  `uniqueId`; the only reader was `Selector.tsx`'s league fallback.

### Changes

- **`frontend/utils/types.tsx`** — dropped `show`, `color`, `backgroundColor` from `GameFormatted`
  and `value` from `Team` (`CardsProps` stays: it is the props interface used by `CardLarge`).
- **`frontend/app/(tabs)/schedule.tsx`**, **`frontend/app/(tabs)/index.tsx`**,
  **`frontend/components/FavModal.tsx`** — dropped the `value: …` initializers from the synthesized
  `Team` literals (the "All" option, teams derived from games, and the favorites list).
- **`frontend/components/Selector.tsx`** — the league fallback now uses `item.uniqueId` instead of
  `item.value` (same value, since `value` was always `uniqueId`).
- **`frontend/components/Cards.tsx`** — deleted (no importer). Its documentation file
  `docs/components/Cards.tsx.md` was deleted with it.
- **`frontend/components/__tests__/GameModal-test.tsx`** — fixture no longer sets `show`/`color`/
  `backgroundColor`.
- **`frontend/docs/types.tsx.md`**, **`frontend/docs/components/GameModal.tsx.md`** — table rows
  and the `Cards`/`CardLarge` placeholder mention updated accordingly.

**Impact:** none on behavior — `show` duplicated `selectedTeam`, `color`/`backgroundColor` were
never rendered, `Cards.tsx` was unreachable, and `value === uniqueId` everywhere. Existing cached
payloads may still carry the removed keys; they are simply ignored.

## Removed: unused fields `divisionName`, `conferenceName` (Team) and `venueTimezone` (Game)

### Problem

The type audit showed `Team.divisionName`, `Team.conferenceName` and `Game.venueTimezone` were never
read by any component: they were declared in `utils/types.tsx` and initialized to `''` in a few
object literals, but no UI or logic consumed them. They have been dropped from the backend schemas at
the same time.

### Changes

- **`frontend/utils/types.tsx`** — removed `conferenceName` and `divisionName` from `Team`, and
  `venueTimezone?` from `GameFormatted`.
- **`frontend/app/(tabs)/schedule.tsx`**, **`frontend/app/(tabs)/index.tsx`**,
  **`frontend/components/FavModal.tsx`** — dropped the `conferenceName: ''` / `divisionName: ''`
  initializers from the synthesized `Team` literals (the "All" option, teams derived from games, and
  the favorites list).
- **`frontend/docs/types.tsx.md`** — table rows removed accordingly.

**Impact:** none on behavior — the fields were never rendered or filtered on.

## Feature: Filter accordions on tablets (breakpoint raised to 1024px)

### Problem

On a tablet (typically 768–1024px wide in portrait), the filters were always fully expanded: the filter band (league slider, team filters, opponent filter, month slider) took a large part of the screen height, leaving too little room to see the games.

### Solution

`FilterAccordion` decided between accordion and static section from the `isSmallDevice` prop (`width < 768`), so anything wider than 768px got the always-expanded layout. The breakpoint has been raised to **1024px**, which covers tablets in portrait:

1. `frontend/components/FilterAccordion.tsx` — new exported constant `ACCORDION_MAX_WIDTH = 1024`. The component now reads the width itself with `useWindowDimensions` and renders the accordion when `width < ACCORDION_MAX_WIDTH`, regardless of the `isSmallDevice` prop (prop kept for API compatibility).
2. `frontend/app/(tabs)/schedule.tsx`, `index.tsx`, `calendar.tsx` — each screen now derives `useFilterAccordion = width < ACCORDION_MAX_WIDTH` from the imported constant and uses it for every filter-layout branch (padding, accordion vs static markup, separator visibility, accordion labels). `isSmallDevice` (`< 768`) is kept for the non-filter layouts (column counts, single-match accordion, sticky offset).

At 1024px and above nothing changes: filters stay expanded and labelled as before.

### Files

- `frontend/components/FilterAccordion.tsx` — `ACCORDION_MAX_WIDTH`, internal width check.
- `frontend/app/(tabs)/schedule.tsx`, `index.tsx`, `calendar.tsx` — `useFilterAccordion`.
- `frontend/components/Accordion.tsx` — scroll offset (`getScheduleScrollOffset`) now uses the accordion breakpoint instead of `< 768`, so anchor scrolling stays correct on tablets.
- `frontend/docs/components/FilterAccordion.tsx.md`, `frontend/docs/components/Accordion.tsx.md` — docs updated.

## Changed: "Finalisation" also covers a live feed that went silent (`dataChangedAt`)

### Problem

Once "Finalisation" became clock-based, one case was left uncovered: the expected end had passed, the
clock still read `"02:00"`, and the provider had simply stopped sending anything new for minutes. The
card kept showing a live-looking `02:00 - 3rd` for a match that was in fact over.

The obvious fix — using the existing `updateDate` — is wrong: `syncGameWithScore()` rewrites
`updateDate` on **every** live sync whether or not anything moved, so it means "last time we polled the
provider", not "last time the data changed". It can never detect a stuck feed.

### Changes

- **`backend/src/games/schemas/game.schema.ts`** — new optional `dataChangedAt` prop: ISO-8601 instant
  of the last actual **value change** of `gameClock` / `gamePeriod` / scores / `gameStatus`.
- **`backend/src/games/games.service.ts`** — `syncGameWithScore()` now captures the previous clock,
  period, both scores and the previous status before overwriting them, keeps writing `updateDate` every
  sync, and refreshes `dataChangedAt` **only** when one of those values differs (or when the field is
  still missing, so existing documents are backfilled on their first sync).
- **`backend/src/games/dto/create-game.dto.ts` / `update-game.dto.ts`** — `dataChangedAt?: string`.
- **`frontend/utils/date.ts`** — new `STALE_FEED_MINUTES` (`15`) and `isLiveFeedStale(dataChangedAt, now?)`.
  15 minutes is deliberate: past a game's expected end a live clock never legitimately stands still that
  long, and the app polls every 30 s, so a shorter threshold would fire on a slow provider rather than on
  a stuck one. A missing/unparsable `dataChangedAt` returns `false` — absence is not evidence, so the UI
  keeps trusting the clock instead of guessing (documents synced before this field existed).
- **`frontend/utils/date.ts` (`isGameAwaitingFinalization`)** — the second condition is now
  `hasNoTimeLeftOnClock(gameClock) || isLiveFeedStale(dataChangedAt)`, so a frozen clock past the
  expected end qualifies.
- **`frontend/components/CardLarge.tsx` / `GameModal.tsx`** — destructure `dataChangedAt` and forward it
  to `isGameAwaitingFinalization()`. `!hasScore` still gates everything, so a finished game **with** a
  score keeps its existing behavior (`"Score"` / `"Final"` / date) — unchanged.
- **`frontend/utils/types.tsx`** — `dataChangedAt?: string` on `GameFormatted`.
- **`frontend/utils/date.test.ts`** — 9 new tests: fresh vs. frozen feed at/beyond the threshold, an
  absent/invalid timestamp, a frozen clock past the expected end (`true`), the same clock inside the
  threshold or before the expected end (`false`), and the clock-less-sport case.
- Docs updated: `docs/date.ts.md`, `docs/types.tsx.md`, `docs/components/CardLarge.tsx.md`,
  `docs/components/GameModal.tsx.md`.

## Changed: "Finalisation" only appears once the match is really over

### Problem

The `"Finalisation"` fallback (shown when the provider never sent a score) was gated by a flat
elapsed-time rule — `diffHours > 4` in `CardLarge`, `> 3` in `GameModal` — which had nothing to do with
the state of the match itself. A game 4h01 in that was legitimately still running (a long overtime, a
rain delay, extra periods) was announced as "Finalisation" while it was being played, and the two
screens disagreed on when the label appeared.

### Changes

- **`frontend/utils/date.ts`** — two new exports:
  - `hasNoTimeLeftOnClock(gameClock?)`: a missing/empty/placeholder clock (a sport with no running
    clock at all) and a non-clock string such as `"Final"` count as "no time left"; an `M:SS` clock
    only when it is `"00:00"` / `"0:00"`.
  - `isGameAwaitingFinalization({ startTimeUTC, league?, gameClock? })`: `true` only when the
    **expected end of the match has passed** (`now > start + timeDurationEnum[league]`, the same
    duration table as `getGamesStatus()`) **and** the clock reports no time left. Invalid dates return
    `false`.
- **`frontend/components/CardLarge.tsx`** — `showFinalization` now uses
  `isGameAwaitingFinalization({ startTimeUTC, league, gameClock })` instead of `isStarted4hAgo`.
- **`frontend/components/GameModal.tsx`** — same replacement; the now-unused `diffHours` /
  `isStarted3hAgo` locals were removed.
- **`frontend/utils/date.test.ts`** — new suites for both helpers: zeroed/missing/placeholder clocks,
  a running clock, an overtime game past its duration, a match before its expected end, an
  invalid start time.
- Docs updated: `docs/date.ts.md`, `docs/components/CardLarge.tsx.md`,
  `docs/components/GameModal.tsx.md`.

## Changed: the GameModal "form" row draws bare icons instead of circles

### Problem

The last-5-results row told a win from a loss from a draw purely with circles: **filled** = win,
**hollow** = loss, **half-filled on the left** = draw. Filled vs. hollow is a shape difference you
have to zoom in on to read, it is the one distinction the row most needs to be instant, and it is
useless in monochrome or to a colorblind reader — nothing distinguishes the three at a glance. A
symbol has no such problem.

### Changes

- **`frontend/components/GameModal.tsx`**
  - `renderFormRow()` renders one **bare Ionicons glyph** per game instead of a bordered circle:
    `checkmark` = win, `close` = loss, `contrast` = draw. Both come from the new module-level
    `FORM_OUTCOME_ICONS: Record<GameOutcome, ...>`. Draw keeps a circle-ish glyph on purpose:
    "nothing happened" has no glyph of its own, and a half circle reads as a tie far better than a
    plain dash.
  - The icons carry **no background and no border** — only the modal's text color (`DOT_COLORS`),
    which is the neutrality already documented for this row, so the row still never borrows a team
    color.
  - Each glyph sits in a new `formIconSlot` (fixed 12×12 box): a checkmark and a cross have
    different natural extents, so without a fixed box they would not line up on the row.
  - The accessibility label is now spelled out (`FORM_OUTCOME_LABELS`: "Win" / "Loss" / "Draw")
    instead of the bare `"W"` / `"L"` / `"D"`, which VoiceOver read as a single letter. Plain English
    on purpose: `translateWord()` has no `win` / `loss` / `draw` key, and the icons are already
    self-explanatory for sighted users, so the label is only a screen-reader fallback.
  - `FormSkeleton`'s placeholders use a new `formSkeletonPlaceholder` (12×12, radius 3) instead of
    the old circle styles — **sized identically to `formIconSlot`**, so the loading row keeps the
    exact same layout and nothing shifts when the real icons land.
  - **Deleted styles** `formDot`, `formDotFill` and `formDotFillHalf`, which the circles needed (fill
    + half-fill) and the icons no longer use. `formRow` and its `height: 12` are unchanged.
- **Tests** (`components/__tests__/GameModal-test.tsx`): `@expo/vector-icons` is now mocked like
  `@rneui/themed` so the suite does not need the bundled icon font. The `formLabels` helper maps the
  new labels back to `W`/`L`/`D`, so all 33 existing form assertions keep testing the same outcomes
  and order.
- **Docs** (`docs/components/GameModal.tsx.md`): the "Recent form row" and "Loading skeleton"
  bullets and the `renderFormRow` section were rewritten; every mention of the filled/hollow/half
  circles is gone.

### Notes

No new dependency (`@expo/vector-icons` was already used by `HomeGameToggle`, `ScoreToggle` and
`calendar.tsx`) and no backend change — `GET /games/team/:id/form` is untouched.

## Fixed: a win could be rendered as a loss (score read from the wrong side)

### Problem

`getRecentForm()` decided which side of a match belonged to the queried team with:

```ts
const isHome = game.homeTeamId === teamId || game.teamSelectedId === teamId;
```

A finished match is stored **twice** — each upstream feed writes its own document for the team it was
asked about — and on one of the two copies `teamSelectedId === teamId` while `homeTeamId` shows the
team was actually the **away** side. That clause therefore inverted the score: a 3-2 win was read as
a loss, and a loss as a win.

Which copy survived the ordering was arbitrary (they share the same `startTimeUTC`), so the same
team could show opposite results on two screens — exactly the "a win or a loss is not necessarily
shown" symptom. Deduplicating the endpoint hid part of it, but the wrong clause still decided the
outcome of whichever copy was kept.

### Changes

- **`frontend/utils/date.ts`** — `getRecentForm()` now uses `homeTeamId === teamId` alone, plus a
  guard skipping any game the team does not play, and deduplicates on
  `${homeTeamId}-${awayTeamId}-${startTimeUTC}` so a payload cached before the endpoint started
  collapsing the twins (24 h TTL on past rows) still renders one dot per match.
- **`frontend/utils/date.test.ts`** — new suite (7 tests), the first dedicated to `getRecentForm`:
  reading order, reading the score from the team's own side, collapsing the two stored copies
  **regardless of which one comes first**, excluding the displayed game, ignoring unfinished games,
  and the empty-payload cases.
- **`frontend/docs/date.ts.md`** — the outcome and deduplication rules rewritten.

Verified against the live endpoint on three consecutive Anaheim games: `○○○○○` → `○○○○●` → `○○○●●`,
each modal adding exactly the previous game.

## Fixed: form cache kept serving the duplicated dots for up to 24 h

### Problem

`fetchRecentFormGames` caches the row of a **past** game for 24 h. The rows stored before the
backend started collapsing the double-stored copies of a match therefore survived the fix for a
whole day, so the dots could look unchanged even after the endpoint was corrected.

### Changes

- **`frontend/utils/fetchData.ts`** — the cache prefix is now versioned: `recent_form` →
  `recent_form_v2`, so the entries written with the duplicates are ignored. Bumping that constant is
  the way to invalidate this cache from the client side.
- **`frontend/docs/fetchData.ts.md`** — the cache-key bullet documents the version suffix.

## Changed: form dots use the modal's text color, not the team color

### Problem

The form dots were painted in the team color, with an opposite-tone border so they stayed legible on
the card. The row therefore read as team branding and, depending on the team, could clash with the
surrounding text instead of looking like a neutral W/L/D indicator.

### Changes

- **`frontend/components/GameModal.tsx`** — the module-level `getDotColors(isDark)` helper (card
  border + gray fallback) is replaced by `DOT_COLORS = { light: "#0f172a", dark: "#ffffff" }`, the
  exact colors the modal already passes to its `ThemedText` labels. That single value is used for
  both the fill and the border, so `W` stays filled, `L` hollow and `D` half-filled on the left.
  `renderFormRow(form, teamId?)` no longer takes a `teamColor` argument, and the now-unused
  `awayTeamColor` / `homeTeamColor` destructuring of `displayData` was removed.
- The loading skeleton keeps its neutral gray placeholders — it never painted team colors.
- **`frontend/docs/components/GameModal.tsx.md`** — the "Recent form row" feature bullet and the
  `renderFormRow` signature/behaviour were rewritten to match.

## Added: last-5 results ("form") dots in `GameModal`

> This entry describes the **current** design. An earlier revision reused the existing
> `GET /games/team/:id/results` payload, which proved unable to return a complete history (see
> "Why a dedicated endpoint" below); it has been replaced.

### Goal

Show at a glance whether a team is in form: the results of its last five games, as a row of colored
dots under each team in the game details modal.

### Why a dedicated endpoint

The first attempt derived the row from `GET /games/team/:id/results`, which filters on
`teamSelectedId`. That id is produced by whichever upstream feed created the document, and games are
**deduplicated by `uniqueId`**, so it is set on only **one** side of a match — the opponent's id never
lands on the document. A team's history therefore came back incomplete (and the row sometimes vanished
entirely). The new endpoint filters on `$or: [{ homeTeamId }, { awayTeamId }]` instead, which returns
every game of the team whichever side it was stored from.

### Solution

- **`backend/src/games/games.service.ts`** — new `findRecentFormGames(teamId, before?, limit = 5)`:
  - filters `{ isActive: true, $or: [{ homeTeamId: teamId }, { awayTeamId: teamId }] }`, sorted by
    `startTimeUTC` descending, capped at `limit`;
  - `before` is applied only when it parses, as a **strict** `startTimeUTC: { $lt: before }` bound, so
    the displayed game itself can never come back;
  - `limit` is clamped to `[1, 20]` (default 5, non-numeric → default);
  - games missing either score are dropped: only a game already played counts as a result. The status
    is returned untouched so the client stays the single source of truth for the overtime rule.
- **`backend/src/games/games.controller.ts`** — new `GET /games/team/:teamSelectedId/form` (public, like
  the other read routes), forwarding `before` and `limit`.
- **`backend/src/games/schemas/game.schema.ts`** — two new compound indexes,
  `{ isActive: 1, homeTeamId: 1, startTimeUTC: -1 }` and `{ isActive: 1, awayTeamId: 1, startTimeUTC: -1 }`.
  `homeTeamId` / `awayTeamId` are plain props with no index of their own, so without them the `$or`
  query was a **full collection scan** on every modal open.
- **`frontend/utils/date.ts`** — new `getRecentForm(results, teamId, limit = RECENT_FORM_LENGTH, excludeUniqueId?)`
  returning `('W' | 'L' | 'D')[]`, **oldest first**, from the endpoint's flat array.
  - Games are re-sorted by `startTimeUTC` descending, then sliced and reversed into the reading order.
  - The outcome is read **from the team's point of view** (`homeTeamId` decides which side is ours).
  - **An overtime / shootout loss is displayed as a draw.** Those leagues (`NHL`, `PWHL`, `NCAAMH`,
    `NCAAWH`) have no real tie, and an OT loss is the `otLosses` figure of the team's `"W-L-OTL"` record,
    so it is rendered as the same half-filled dot as a tie. Detection is done by `isOvertimeGame()`
    from two signals, since neither is always stored: `gamePeriod > 3` (the exact signal
    `GameService._nextRecord()` uses on the backend) or a raw status carrying `OT` / `SO` / `OVERTIME` /
    `SHOOTOUT` **as standalone words** (a bare `includes('OT')` would match unrelated statuses).
    The check is gated on those leagues, so a baseball game reaching a 5th period is never mistaken
    for an overtime loss.
  - `excludeUniqueId` drops the game being displayed. The endpoint already excludes it through the
    strict `before` bound; the id is still passed as a **defensive** measure, since an upcoming game is
    requested without any bound.
- **Form window = the games _before_ the displayed one.** `formBefore` (a `useMemo` on
  `data.startTimeUTC`) bounds the request so the API only returns what precedes the game shown:
  - game **upcoming** → `undefined`, i.e. the team's five most recent results. A `now` bound would carry
    milliseconds and change on every render, making the request URL — and the cache key derived from
    it — unique on each open, so no result could ever be reused;
  - game **already played** → its own `startTimeUTC`, i.e. the five results played just before it.
- **`frontend/utils/fetchData.ts`** — new `fetchRecentFormGames(teamSelected, before?, limit = 5)`:
  - calls `GET /games/team/:teamSelected/form`, sending `before` only when it parses as a date (an
    unparsable value is treated as no bound);
  - has its **own cache layer** (a stable key `recent_form_<team>_<limit>_<before|latest>`, on top of
    `saveCache` / `getCache` / `isCacheValid`): a past game's row is immutable and is kept for **24 h**,
    an upcoming game's row still gains results and is re-checked every **5 min**. An empty row is
    **never** cached, so a team without history is not stuck blank once its first result lands.
    `fetchWithCacheStrategy` is called with `cacheKey: null`: it only provides the fetch + retry.
- **`frontend/components/GameModal.tsx`**
  - `awayForm` / `homeForm` state + a `useEffect` keyed on `[visible, data.awayTeamId, data.homeTeamId]`
    that calls `fetchRecentFormGames()` for both teams in parallel. Each team is loaded through
    `loadTeamForm()`, which returns `[]` on a missing id **or on failure**, so one team without
    history (or a failing request) never hides the other row. The rows reset when the modal closes,
    and a `cancelled` flag drops a response that arrives after a close.
  - `renderFormRow()` draws one 10px dot per game: **filled = win, hollow = loss, half-filled (left
    half) = draw**, all in the modal's text color. Nothing is rendered when
    the team has no stored history, so a sparse team shows no empty row.
  - **Color**: every dot (fill _and_ border) uses the same color as the modal's own text —
    module-level `DOT_COLORS` (`#0f172a` light / `#ffffff` dark), the exact values the modal passes
    to its `ThemedText` labels — so the row stays a neutral indicator instead of borrowing a team
    color. **No text and no new translation** was added.
  - **Animated loading skeleton**: a `formLoading` state is set while the request is in flight and
    cleared once **both** teams have answered (including on failure, so a team with no stored history
    never leaves an endless loader). While set, each team's row shows five neutral gray placeholder
    dots through the new `FormSkeleton` component, which reuses the exact `formRow` / `formDot`
    styles so **nothing shifts** when the real dots land. A single `Animated.Value` (cheaper than one
    per dot) sweeps `0 → 1` over `LOADER_CYCLE_MS` (1400 ms) and each dot interpolates its own slice of
    that sweep, offset by `index * DOT_DELAY_MS` (220 ms, fade over 260 ms) — the dots light up one
    after the other. `Animated.loop` restarts the sequence when the value reaches 1, which is exactly
    the "all dots shown → start again" loader behaviour, and `stopAnimation()` on unmount keeps no
    timer running after the modal closes. A team with no id has nothing to load and shows no skeleton.
  - **Modal height**: the card is capped at `maxHeight: '92%'` and its content wrapped in a
    `ScrollView`, so the two added rows can never push the card past the viewport. The form row itself
    has a fixed 12px height so it never stretches the layout.

### Tests

- **`frontend/components/__tests__/GameModal-test.tsx`** — the `GameModal recent form` suite (15 tests):
  oldest → newest order, nothing rendered without history, fewer dots than the limit, a **live game
  with a partial score is ignored**, a game **stalled on `IN_PROGRESS` past its duration** is ignored,
  the outcome is read correctly for an **away** side, an **overtime loss renders as a draw** (both via
  `gamePeriod > 3` and via a `STATUS_FINAL_OT` status), a regulation loss stays a loss, and a
  non-hockey game reaching a 5th period is **not** treated as overtime. The home
  row survives a failing away request, and no request is made when a team has no id. Plus the form
  window: the **displayed game is never counted**, and the request is sent **without a bound** for an
  upcoming game and **with that game's own start** for one already played. A `loading skeleton`
  sub-suite covers the animated placeholders (shown while pending, gone once settled, never shown for a
  team without an id) and that a team with **no history at all** does not keep the loader running
  forever. `../../utils/fetchData` is mocked so no test hits the network.
- **`frontend/utils/fetchData.test.ts`** — new suite (8 tests) for `fetchRecentFormGames`' request and
  cache contract: no call for a missing team, the bound sent for a past game and omitted (or ignored
  when unparsable) for an upcoming one, a past and an upcoming row both served from cache on the second
  call, a separate entry per team / limit / bound, and an empty row never cached.
- **`backend/src/games/tests/games.service.spec.ts`** — new `findRecentFormGames` describe block: the
  `$or` filter on `homeTeamId`/`awayTeamId` with `isActive`, the **strict** `$lt` bound, an unparsable
  `before` producing no bound, the score-less games dropped, and the `limit` clamping (1–20, default 5,
  non-numeric → default). The block `afterEach` does `mockReset()` + `mockReturnThis()` because
  `jest.clearAllMocks()` does **not** reset `mockImplementation`, which let the `find` override leak into
  the sibling suites.

### Notes / limits

- `backend/src/games/tests/games.service.spec.ts` had to reset its `find` mock: `jest.clearAllMocks()`
  only clears calls, it does not restore implementations, so the override written for the new block was
  inherited by every other suite of the file.
- Draws only exist for leagues that can tie (soccer, college hockey); NHL/PWHL games never produce `D`.
- Storing a pre-computed form in the database was considered and **rejected**: the row is cheap to
  compute, and three existing jobs mutate past games retroactively — `purgeOldestMonth()` deletes the
  oldest month under disk pressure, `getOldiesGames({ addMissingOnly })` backfills historical games, and
  `fetchGamesScores()` fills null scores later — so a stored row would silently go stale. A compound
  index plus the client cache removes the real cost (the collection scan) without that risk.

### Files changed

- `backend/src/games/games.service.ts`
- `backend/src/games/games.controller.ts`
- `backend/src/games/schemas/game.schema.ts`
- `backend/src/games/tests/games.service.spec.ts`
- `backend/docs/games/games.service.ts.md`
- `backend/docs/games/games.controller.ts.md`
- `frontend/utils/date.ts`
- `frontend/utils/fetchData.ts`
- `frontend/utils/fetchData.test.ts`
- `frontend/components/GameModal.tsx`
- `frontend/components/__tests__/GameModal-test.tsx`
- `frontend/docs/date.ts.md`
- `frontend/docs/fetchData.ts.md`
- `frontend/docs/components/GameModal.tsx.md`

---

## Added: tappable team logos in the game modal linking to the team's Wikipedia page

### Problem

The two team logos in `GameModal` were purely decorative: no `onPress`, no accessibility affordance. Tapping the most recognizable element of a team gave no further information, while the modal already offered external links (live game, standings, arena).

### Changes

- **`frontend/utils/utils.tsx`** — two new exported helpers, placed next to the existing translation helpers since they resolve a locale the same way:
  - `getWikipediaLanguage()` — reads `navigator.language` (already the app's locale source in `translateWord()`, `translateFilterLabel()`, `CardLarge`, `DatePicker`), keeps the **primary subtag** (`fr-CA` → `fr`) and returns it only if Wikipedia publishes an edition for it, otherwise `en`.
    The check is an **explicit list**, not the raw locale: `SUPPORTED_WIKIPEDIA_LANGUAGES = ['en','fr','de','es','it','ja','ko','nl','pt','ru','zh']`. This is deliberately the exact set of the 11 languages the app is translated into — all of them have a Wikipedia edition, so **no translated language ever falls back**. Conversely a device set to a language the app does not support (`sv`, `pl`, `ar`) resolves to `en` rather than building a URL on a subdomain that may not exist.
  - `getTeamWikipediaUrl(teamName?)` — returns `https://{locale}.wikipedia.org/wiki/{team}`, replacing runs of spaces with underscores (Wikipedia's article-name convention) and `encodeURIComponent`-escaping the result so names with a dot, an apostrophe or a slash stay well-formed (`"St. Louis City SC"` → `St._Louis_City_SC`). Returns `null` when there is no team name, letting callers keep the interaction inert.
- **`frontend/components/GameModal.tsx`**:
  - new `openWikipediaTeam(teamName?)` — resolves the URL, opens it with `Linking.openURL()`, and swallows any failure with a `console.warn`: a device without a browser (or a cancelled prompt) must never crash the modal for a convenience link.
  - both `<Image>` logos (away and home) are now wrapped in `<TouchableOpacity activeOpacity={0.7}>` calling it. Each carries `accessibilityRole="link"` and an `accessibilityLabel` set to the team name, and is `disabled` when the team name is empty.
  - The logo `source` logic is untouched — `displayHomeLogo` / `displayAwayLogo` still fall back to the bundled `defaultLogo` require asset, which the existing regression test guards.

### Tests

- **`frontend/components/__tests__/GameModal-test.tsx`** — new `GameModal Wikipedia links` suite (9 tests): both logos are wrapped, the away and home articles open with underscores, `fr-CA` resolves to the `fr` edition, **all 11 translated languages each produce their own subdomain**, an untranslated language (`sv-SE`) falls back to `en`, special characters are escaped, a failing `openURL` does not throw, and a nameless team disables the link.
  The locale is overridden per test and restored afterwards, so no test depends on — or leaks into — the machine's language.

### Files

- `frontend/utils/utils.tsx`
- `frontend/components/GameModal.tsx`
- `frontend/components/__tests__/GameModal-test.tsx`
- `frontend/docs/utils.tsx.md`, `frontend/docs/components/GameModal.tsx.md`

## Fix: brief "no results" flash when selecting a past day

### Problem

Picking a day before today briefly rendered `NoResults` before the games appeared. Two causes:

1. `handleDateChange()` (and the `date` route-param effect) only raised `isLoading` when the day was
   missing from `gamesDayCache`. A past day is always fetched (`/games/league-day`), so the loader was
   often not raised at all.
2. Even with `isLoading = true`, `displayContent()` returned `NoResults` as soon as `games` was
   non-empty (still the previous day's games) while `visibleGroupCount === 0` for the incoming past
   day — the `isLoading` check only existed in the `games.length === 0` branch.

### Solution

- `handleDateChange()` and the `date` route-param effect now set `isLoading = true` when the target
  day is not cached **or is a past day**, and immediately clear `leagueDayGroups` + `games` for a
  past target so the sections of the day being left are not rendered during the request.
- `displayContent()` returns `LoadingView` when `isLoading` is true, before the
  `visibleGroupCount === 0` branch — `NoResults` (and the closest-date navigation) is only rendered
  once the request has completed.

### Files

- `app/(tabs)/index.tsx` — `handleDateChange()`, `date` param effect, `displayContent()`.
- `docs/index.tsx.md` — new "Loading State on Date Change" section.

## Fix: Revealing a score reveals it in both accordions (past-day league view)

### Problem

On past dates the same game appears twice (FAVORITES section + its league section)
as two separate `CardLarge` instances, each with its own local `scoreRevealed`
state — tapping the eye on one card left its duplicate hidden.

### Changes

- `frontend/components/CardLarge.tsx` — module-level `revealedGameKeys` set +
  `scoreRevealed` window event (same pattern as `scoresUpdated`): the new
  `revealScore()` helper (eye button, live-score link, card press, details opener)
  marks the game revealed for all instances; each card initializes from the set and
  syncs via the event; toggling scores off clears the game's entry.

### Docs

- `frontend/docs/components/CardLarge.tsx.md` — documented the shared reveal state
  and `revealScore()`.

---

## Added: League-grouped day view for past dates (favorites section first)

### Goal

On the **Game of the Day** tab, a date **strictly before today** is no longer grouped by
kick-off hour: it is grouped by **league**, with a dedicated **favorites** section rendered
first, and as much work as possible delegated to the backend (see the matching backend
changelog entry for `GET /games/league-day/:gameDate`).

### Changes

- `frontend/utils/fetchData.ts` — new `fetchGamesByLeagueDay(date, limit?, skip?, favoriteTeams?)`
  calling `GET /games/league-day/:gameDate`. Reads the `leaguesSelected` cache for the
  `leagues` param, forwards `maxResults` / `skip` / `favoriteTeams`, caches the raw
  `{ groups }` payload in sessionStorage (2-minute TTL, keyed on every param) and returns the
  unwrapped `LeagueDayGroup[]`.
- `frontend/utils/types.tsx` — new `LeagueDayGroup` interface (`{ key, games }`, where `key`
  is a league code or the special `FAVORITES` key).
- `frontend/app/(tabs)/index.tsx`:
  - `isPastDay` (selected date `< today`) selects the grouping mode.
  - `getGamesFromApi()` now fetches `/games/league-day` for a past date and stores the sections
    in `leagueDayGroups`; the flat `games` state (bookmarks, team list, live scores) is rebuilt
    with `dedupeGames(...)` because the `FAVORITES` section repeats games already listed in
    their league section.
  - `visibleLeagueGroups` applies only the client-side filters (selected leagues, team,
    favorites/bookmarks chips) to the backend sections and drops empty ones — the grouping,
    the section order and the favorites extraction stay server-side.
  - `visibleSections` normalizes what is rendered (`{ key, label, games }`): past days render
    the league sections (`FAVORITES` labelled via `translateWord('favorites')`), other days the
    hour sections. `visibleGroupCount` replaces the `visibleGamesByHour.length` checks in the
    retry effect, the `closest` effect and `displayContent`, so both modes detect an empty day
    identically.
  - Live scores are merged into `leagueDayGroups` by game identity (`refreshLeagueGroups`)
    instead of rebuilding the sections.
  - A new effect (declared after the Firestore init effect) refetches the displayed past day
    when `favoriteTeams` changes; `leagueDayFavoritesKeyRef` stores the favorites of the last
    past-day fetch so date navigation never triggers a redundant request. Leagues/team/bookmarks
    remain client-side and need no refetch.

### Docs

- `frontend/docs/index.tsx.md` — grouping modes, new state/refs/memos, favorites refetch.
- `frontend/docs/fetchData.ts.md` — documented `fetchGamesByLeagueDay`.
- `frontend/docs/types.tsx.md` — documented `LeagueDayGroup`.

---

## Fix: Default team logo missing in the game modal

### Problem

In `frontend/components/GameModal.tsx`, a missing team logo was resolved with
`homeTeamLogo || leagueLogos.DEFAULT` and the result was always rendered through
`<Image source={{ uri: displayHomeLogo }} />`. `leagueLogos.DEFAULT` is a
`require('../assets/images/DEFAULT.png')` value, i.e. a **number** — so the fallback silently
became `{ uri: <number> }`, an invalid source React Native renders as nothing. Any game whose
team logo is empty (`homeTeamLogo: ''` / `awayTeamLogo: ''`, produced by the backend when a
team has no logo) therefore showed **no logo at all** in the modal, even though the same team
correctly displayed the placeholder shield on its card. The same expression also prevented an
empty dark-mode logo (`homeTeamLogoDark`) from falling back to the light logo.

### Solution

- `frontend/components/GameModal.tsx` — `displayHomeLogo` / `displayAwayLogo` now hold the dark
  variant when available, otherwise the light logo (`null` when neither exists), and both
  `<Image>` use the same pattern as the cards:
  `source={displayLogo ? { uri: displayLogo } : defaultLogo}`, where `defaultLogo` is the
  module-level `require('../assets/images/default_logo.png')` asset (shared placeholder).
  The `<Image>` is now always rendered, so a team without a logo shows the shield instead of
  nothing. The then-unused `leagueLogos` import was removed.
- `frontend/docs/components/GameModal.tsx.md` — documented the fallback behaviour.
- `frontend/components/__tests__/GameModal-test.tsx` — new `react-test-renderer` suite (6 tests):
  the bundled shield is used when both logos are empty, no `uri` is ever a non-string (the exact
  regression), remote logos are preserved, dark variants win in dark mode, and the
  dark → light → default fallback chain. Firebase, AsyncStorage, `syncService` and `@rneui/themed`
  are stubbed (jest cannot transform their ESM), and `useColorScheme` is mocked through
  `react-native/Libraries/Utilities/useColorScheme`. The suite fails on the pre-fix code
  (3 tests), which is the regression proof.

### Problem

In the league slider of the **Today** tab (`frontend/app/(tabs)/index.tsx`), the favorites chip
(bookmark icon) stayed tappable as soon as a game was bookmarked for **any day**:
`disabledFilters` only tested `gamesSelected.length === 0`. Tapping the chip on a date without
favorites gave the user an empty list (no game to show for the displayed day).

### Solution

- `frontend/app/(tabs)/index.tsx` — `disabledFilters` now disables `BOOKMARKS` as soon as
  `!isAnyGameSelectedToday` (no favorite game scheduled for the **displayed date**) instead of
  `gamesSelected.length === 0`. The rule is now identical to the icon's: filled bookmark =
  tappable, outlined bookmark = dimmed chip (`opacity 0.4`, `disabled`) and not tappable.
  Favorites from other days, invisible for the displayed day, no longer keep the chip active.

### Files

- `frontend/app/(tabs)/index.tsx` — `disabledFilters` (deps `disabledLeagues`, `isAnyGameSelectedToday`).
- `frontend/docs/index.tsx.md` — `isAnyGameSelectedToday` (new) and `disabledFilters` sections updated.

### Note

`FilterSlider` behaviour is unchanged: `disabledValues` already dims the chip
(`styles.disabledChip`) and blocks `onPress`/`disabled`. No automatic reset of the `BOOKMARKS`
filter is added: if the user switches to a day without favorites, the chip becomes dimmed and
the "ALL" selector remains available.

## Feature: FAVORITES modal — tapping a card opens the details, trash button removes the favorite

### Problem

In the FAVORITES modal (`frontend/app/(tabs)/calendar.tsx`), tapping a card immediately removed
the game from the favorites (`onSelection` → `handleGamesSelection`): a destructive action,
without confirmation, which also made it impossible to view the details of a favorite game.

### Solution

- `frontend/components/CardLarge.tsx` — new "favorites details" mode, enabled as soon as
  `onRemoveFromFavorites` is provided (`detailsMode = !!onRemoveFromFavorites`): tapping the
  card opens `GameModal` instead of removing the favorite, and the bookmark badge (top-right
  corner) explicitly removes the game. The exit animation is factored into
  `animateExitThen(action)` (shared by the tap and the badge). `GameModal` receives
  `onRemoveFromFavorites={onRemoveFromFavorites}`.
- `frontend/components/GameModal.tsx` — new optional `onRemoveFromFavorites` prop.
  For an upcoming game, the **trash** button (`trash` icon) **replaces** the
  "Locate the arena" button; for a live/finished game, it is added to the actions row
  (Match details / Standings). `actionsRow` switches to `flexWrap: 'wrap'`.
- `frontend/app/(tabs)/calendar.tsx` — new `handleRemoveGameSelection(game)` (unconditional
  removal: state + `gameSelected` cache + `gamesSelectedUpdated` event + Firestore) wired to the
  `Accordion` (mobile, 1 game) and to `GamesSelected` inside the FAVORITES modal. The
  "same teams + same UTC time" matching is extracted into the module helper
  `isSameGame(a, b)`, reused by `handleGamesSelection`.
- `frontend/components/Accordion.tsx` / `frontend/components/GamesSelected.tsx` — forward
  `onRemoveFromFavorites` to `CardLarge` (bound to the current game).
- `frontend/utils/types.tsx` — `onRemoveFromFavorites?: (game: GameFormatted) => void` on
  `CardsProps`, `AccordionProps` and `GamesSelectedProps`.
- `frontend/utils/utils.tsx` — `removeFromFavorites` translation key ("Remove from favorites")
  in all 11 languages.
- Docs updated: `docs/calendar.tsx.md`, `docs/components/CardLarge.tsx.md`,
  `docs/components/GameModal.tsx.md`, `docs/components/Accordion.tsx.md`,
  `docs/components/GamesSelected.tsx.md`, `docs/types.tsx.md`.

### Note

The trash button in the FAVORITES modal header still clears the whole selection, and the modal
closes automatically once no favorite is displayed any more.

## Fix: Schedule — show all games of the same day (doubleheaders)

### Problem

The backend `GET /games/team/:id?clean=true` did return both MLB-CHC games of
2026-09-25 (doubleheader Game 1 + Game 2), but the Schedule page displayed only
one of them. Root cause: `visibleGamesByMonth` used `dayGames.find(...)` for the
team selection, which keeps only the FIRST game of the day.

### Solution

- Replaced `find` with `filter` + `push(...gamesOnDay)`: every game of the day
  for `gamesTeamId` is kept (cards are already sorted by
  `startTimeUTC` via `mergeGames`).

### Files

- `frontend/app/(tabs)/schedule.tsx` — `visibleGamesByMonth` keeps all day games.
- `frontend/docs/schedule.tsx.md` — documented doubleheader behavior.
- `frontend/components/CardLarge.tsx` — schedule cards (`showDate + showTime`)
  stack date above and time below on two lines (computed separately via `Intl`,
  locale-independent), so two games the same day are distinguishable by hour;
  `timeContainer` uses `minHeight` instead of fixed height to allow the second line.
- `frontend/utils/types.tsx` + `frontend/docs/types.tsx.md` — `GameFormatted`
  gains optional `seriesSummary`/`seriesStatus` (already sent by the API).
- `frontend/docs/components/CardLarge.tsx.md` — documented two-line date/time.

## Change: Calendar — home/away swipe only on the games cards (never from filters)

### Problem

On the Calendar tab, swiping left/right on the page cycles home/all/away, but a swipe starting on the team-filter chips (FilterSlider) also triggered the root-level `PanResponder`, changing the home/away filter unintentionally. The flag-based approach (`onTouchStart`/`onPointerDown` on the filter zone) didn't work because on native the parent `PanResponder` negotiates the gesture before the child touch handlers reliably set the flag.

### Solution

- Removed the root-level `{...swipePanResponder.panHandlers}` from `ThemedView` and the `isTouchOnTeamFilterRef` flag/handlers.
- `swipePanResponder.panHandlers` are now attached ONLY to the `View` wrapping `displayAccordions()` (the games cards). Swipes starting in the filter zone (team slider, date picker, buttons, header) can never reach the PanResponder, so they never change the home/away filter. Only swipes starting on the cards count.

### Files

- `frontend/app/(tabs)/calendar.tsx` — panHandlers moved from root view to games-cards wrapper.
- `frontend/docs/calendar.tsx.md` — documented that swipe is scoped to the cards container.

## Change: Display interrupted games with a translated "Match interrompu" status

### Problem

A temporarily interrupted game (rain delay / suspended) was conflated with a postponement on the backend and set `isActive = false`, so it never appeared with its own status. The frontend had no `DELAYED` handling and no translation.

### Solution

- Added `DELAYED` to the `GameStatus` enum (`constants/enum.tsx`).
- `getGamesStatus()` (`utils/date.ts`) returns `GameStatus.DELAYED` when `gameStatus` contains `DELAY`/`SUSPEND`/`RAIN`/`WEATHER`.
- `CardLarge.tsx` displays the translated `delayedGame` label ("Match interrompu") and excludes `DELAYED` games from the live badge (no pulsing dot).
- Added the `delayedGame` translation key in all 11 languages in `utils/utils.tsx`.

### Files

- `frontend/constants/enum.tsx` — `DELAYED` enum value
- `frontend/utils/date.ts` — `getGamesStatus()` returns `DELAYED`
- `frontend/components/CardLarge.tsx` — translated label + live-badge exclusion
- `frontend/components/GameModal.tsx` — translated `delayedGame` label + live exclusion (same as card)
- `frontend/utils/utils.tsx` — `delayedGame` translations (11 languages)
- `frontend/docs/date.ts.md`, `frontend/docs/components/CardLarge.tsx.md` — updated docs

## Change: Calendar — prevent swipe-to-filter from capturing horizontal scroll on the team filter

On the Calendar tab, swiping left/right on the page cycles through the home/all/away game filter. Previously, a horizontal swipe on the team `FilterSlider` was also captured by the page-level `PanResponder`, accidentally changing the filter.

- **Horizontal scroll guard** — `calendar.tsx` now reads `isScrollingHorizontally` from `HorizontalScrollContext` (via `useHorizontalScroll()`), mirrors it into `isScrollingHorizontallyRef`, and the `swipePanResponder`'s `onMoveShouldSetPanResponder` returns `false` while that ref is true — exactly the pattern already used in `index.tsx`. This prevents the swipe gesture from being claimed when the user is scrolling the team filter slider.

### Files

- `frontend/app/(tabs)/calendar.tsx` — imported `useHorizontalScroll`; added `isScrollingHorizontallyRef` + sync `useEffect`; guarded `onMoveShouldSetPanResponder`.
- `frontend/docs/calendar.tsx.md` — documented the horizontal-scroll guard on `swipePanResponder`.

## Change: FilterSlider — pinned selection outside the scroll (league / team / VS bars)

On the Game of the Day (index) and Schedule tabs, the filter bars no longer scroll the selected chip:

- **Pinned selection** — in single-selection sorted mode, `FilterSlider` renders the selected chip and its separator **outside** the ScrollView, pinned at the left. The scrollable area starts after them.
- **Label truncation (mobile)** — on mobile, a pinned chip whose label exceeds 12 characters is truncated in JS starting at the 9th character (first 9 chars + `…`) instead of CSS `text-overflow`, which react-native-web doesn't apply reliably on `Text`.
- **Left fade on the first scrollable chip** — the left edge fade is now a simple 40px ramp from the ScrollView's own left edge, so the first scrollable chip fades — the selection never fades and never scrolls.
- **TeamFilter simplified** — the ScrollView no longer extends under the loupe/VS button: `marginLeft: -50`, `scrollPaddingLeft={50}` and `fadeLeftInset={50}` were removed; the pinned chip takes that space.
- **Unchanged** — multi-selection bars (calendar team filter) and `disableSort` bars (month filter) keep the previous in-scroll behavior.

### Files

- `frontend/components/FilterSlider.tsx` — added `pinnedItem`/`scrollItems` memos; `renderChip` helper (chip + separator); pinned chip + separator rendered before the ScrollView (which gets `flex: 1` when pinned); `edgeMask` left ramp switches to `transparent 0px → black 40px` when pinned.
- `frontend/components/TeamFilter.tsx` — removed the negative-margin overlay (`marginLeft: -50`, `scrollPaddingLeft`, `fadeLeftInset`).
- `frontend/docs/components/FilterSlider.tsx.md`, `frontend/docs/components/TeamFilter.tsx.md` — documented the pinned-selection behavior.

## Change: Datepicker modal — title matching the filter accordion + fixed height + top-aligned position

## Change: Datepicker modal — title matching the filter accordion + fixed height + top-aligned position

The `DateRangePicker` modal is now aligned with the team/league filter (`Selector`) modal pattern:

- **Title header** — the modal card gained a header row (`styles.header`) with the **title on the left** (`styles.headerTitle`, `modalTitle`) and the **close (X) button on the right**. The title is taken from the new optional `title` prop, so each parent passes the **same label as its date filter accordion**: `index.tsx` passes `translateFilterLabel('date')` ("Filtrer par date"), `calendar.tsx` passes `translateWord('selectYourDates')` ("Filtrer par période"). When omitted, `modalTitle` auto-derives from the mode: single-date → `translateWord('selectYourDates')`, range → `translateWord('filterInterval')`.
- **Fixed / bounded height** — the calendar is wrapped in a `ScrollView` (`styles.scrollContent`, `maxHeight: 400`) so the content is always scrollable and never clipped, regardless of the page/viewport height.
- **Top-aligned position** — the modal backdrop now uses `justifyContent: 'flex-start'` with a `paddingTop` margin (web 60px, native 80px) instead of being vertically centered, so the whole card is always visible on the screen.

### Files

- `frontend/components/DatePicker.tsx` — added `title` prop; `modalTitle` computed from `title ?? (selectDate ? selectYourDates : filterInterval)`; `calendarCard` now renders a `styles.header` (title + ✕) and a `ScrollView` (`styles.scrollContent` / `scrollContentContainer`, maxHeight 400) around the calendar; the "Aujourd'hui" button moved into a **footer** (`styles.footer`) **always rendered below** the ScrollView — in single-date mode it hosts the button, in range mode it acts as an **empty ~10px bottom buffer** — so it never disappears when the calendar fills the scroll height; removed `calendarContainer` style (replaced by `modalContent`/`header`/`headerTitle`/`scrollContent`/`scrollContentContainer`/`footer`); modal backdrop top-aligned.
- `frontend/utils/types.tsx` — `DateRangePickerProps` gained `title?: string`.
- `frontend/utils/utils.tsx` — added `filterInterval` translation key across all languages.
- `frontend/app/(tabs)/index.tsx` — passes `title={translateFilterLabel('date')}` to the hidden `DateRangePicker`.
- `frontend/app/(tabs)/calendar.tsx` — passes `title={translateWord('selectYourDates')}` to the `DateRangePicker`.
- `frontend/docs/components/DatePicker.tsx.md` — documented the title header, `title` prop, bounded height, and top-aligned position.

## Change: Datepicker range mode — explicit "Valider" button (deferred commit)

In range mode (schedule tab), the datepicker no longer commits the selection and closes automatically after the second tap:

- **Staged selection** — picking days only updates the local `tempRange`; the parent's `dateRange` is untouched.
- **"Valider" footer button** — the selection is committed via `onDateChange` only when the user presses the new **"Valider" button** in the modal footer (same spot as the "Aujourd'hui" button on index). The button is disabled (greyed) until both bounds are picked.
- **Revert on dismiss** — closing the modal any other way (backdrop, ✕, outside click) keeps the previous selection: on next open, the `isOpen` effect re-syncs `tempRange` from the committed `dateRange` props.
- Single-date mode (index) is unchanged: tapping a day selects and closes immediately.

### Files

- `frontend/components/DatePicker.tsx` — `handleDayPress` (range mode) no longer commits/closes; new `handleValidateRange`; footer renders the "Valider" button in range mode; `isOpen` effect re-syncs `tempRange` from props on open.
- `frontend/utils/utils.tsx` — added `validate` translation key across all 11 languages.
- `frontend/docs/components/DatePicker.tsx.md` — documented the validation flow.

## Fix: Modal closed when picking the range end in another month

Presses inside the calendar (day cells, month-navigation arrows) bubbled up to the **parent** backdrop `TouchableOpacity` (RN-web propagation), closing the modal during the staged range selection. The dimmed backdrop is now a **sibling layer behind the card** (an `absoluteFill` TouchableOpacity underneath a `position: 'relative', zIndex: 1` card wrapper) on both web and native, so taps on the card can never reach the backdrop. Tapping outside the card still closes the picker.

### Files

- `frontend/components/DatePicker.tsx` — restructured the web overlay and native Modal: backdrop press-catcher as sibling `absoluteFill` layer, card in a `position: 'relative', zIndex: 1` wrapper above it.
- `frontend/docs/components/DatePicker.tsx.md` — documented the sibling-backdrop structure.

---

## Feature: Game of the Day — `closest` date navigation in `NoResults` when a day is empty

When the index tab shows `NoResults` for the displayed day, the screen now calls `GET /games/dates/closest` with only the displayed date as boundary plus the selected team when set (`teamSelectedIds`, no league filter), and renders navigation buttons inside `NoResults` above the text ("Date précédente disponible (12 mai 2026)" with `history` icon, "Date suivante disponible (...)" with `update` icon — dates localized to the browser locale). Tapping a button navigates to that day via `handleDateChange`. Requests are deduped per date+team via `closestRequestRef`.

**Fix** (team filter resolution) : the slider sends a **label** (ex. "New Jersey Devils"), not a uniqueId. Resolution from `games` failed on empty days (games empty). Fix : resolve label → uniqueId **at selection time** via `getCache<Team[]>('teams')` (24h cache, day-independent) and store in `selectedTeamUniqueId` state. The modal sends the uniqueId directly. The `closest` effect now uses `selectedTeamUniqueId` (works even on empty days). `handleTeamFilterChange` no longer calls `handleTeamSelectionChange` (which would overwrite the uniqueId with the label). **Fallback** in the effect: if `selectedTeamUniqueId` is empty but `teamSelectedId` is a label (contains a space), resolve via `fetchTeams()` before the call — covers the case where the cache was not loaded at click time. **Preload**: `fetchTeams()` called on mount to guarantee the cache is available before any user interaction.

### Files

- `frontend/app/(tabs)/index.tsx` — `closestDates` state + `selectedTeamUniqueId` state + `closest` effect (uses `selectedTeamUniqueId`) + `goToClosestDate` + `handleTeamFilterChange`/`handleTeamSelectionChange` updated + props passed to `NoResults`, `fetchClosestDates`/`fetchTeams` imports.
- `frontend/components/NoResults.tsx` — new props `previousAvailableDate`/`nextAvailableDate`/`onGoToDate`, navigation buttons above the text.
- `frontend/utils/utils.tsx` — new `previousAvailableDate`/`nextAvailableDate` translation keys in all 11 languages.
- `frontend/docs/index.tsx.md`, `frontend/docs/components/NoResults.tsx.md` — documentation updated.

---

## Feature: Schedule — "Enable history" button via `closest` route when no upcoming games

When the Schedule tab has no upcoming games (`visibleGamesByMonth` empty) and history is not already enabled, the screen now calls `GET /games/dates/closest` — with `teamSelectedIds=<team>` (or `leagues=<league>` when team selection is `all`) — and if the response contains a `previousDate`, renders an "Enable history" button (label `translateWord('enableHistory')`, `MaterialIcons` `history` icon, matching the provided image) above the "No results" (`NoResults`) text. Clicking it enables `showPreviousScores` via `handlePreviousScoreToggle(true)`. The button is hidden while loading or once history is enabled, and requests are deduped per selection via `closestRequestRef`.

### Files

- `frontend/app/(tabs)/schedule.tsx` — `hasPreviousHistory` state + `closest` effect + passes `showHistoryButton`/`onEnableHistory` to `NoResults`.
- `frontend/components/NoResults.tsx` — new props `showHistoryButton`/`onEnableHistory`, "Enable history" button (`MaterialIcons` `history`) above the text.
- `frontend/utils/fetchData.ts` — new `fetchClosestDates({ league?, teamSelectedId?, date? })` helper (`GET /games/dates/closest`).
- `frontend/utils/utils.tsx` — new `enableHistory` translation key (FR "Activer l'historique"; EN fallback "Enable history").
- `frontend/docs/schedule.tsx.md`, `frontend/docs/fetchData.ts.md` — documentation updated.

---

## Fix: Separator hidden before datepicker modal appears (Calendar tab)

The `<Separator />` below the date range filter accordion is now hidden **before** the calendar modal fades in. The `DateRangePicker` now has a `showModal` state that delays the visual rendering of the modal by 150ms after `isOpen` becomes true, giving the parent time to hide the separator (via `onOpenChange`) first. A 200ms fade animation plays on both web (CSS keyframes) and native (Modal `animationType="fade"`).

### Files

- `frontend/components/DatePicker.tsx` — added `showModal` state with 150ms delay, fade animation on modal appearance/disappearance.
- `frontend/components/css/DatePicker.css` — added `@keyframes datepickerFadeIn` for web fade-in.
- `frontend/app/(tabs)/calendar.tsx` — added `datepickerOpen` state, wired `DateRangePicker` `onOpenChange={setDatepickerOpen}`, and updated the separator condition to `!isSmallDevice || (isDateAccordionOpen && !datepickerOpen)`.
- `frontend/docs/calendar.tsx.md` — state variable documented.
- `frontend/docs/components/DatePicker.tsx.md` — `showModal` state and fade animation documented.
- `frontend/components/Separator.tsx` — added `opacity` prop with CSS transition for smooth opacity changes.
- `frontend/docs/components/Separator.tsx.md` — documentation created.

---

## Fix: Event count badge and divider hidden in the favorites modal (mobile)

In the FAVORIS modal (`frontend/app/(tabs)/calendar.tsx`), the mobile single-game branch renders an `Accordion` that now passes `hideEventCount={true}`, so the "1 EVENEMENTS" badge and the divider bar under the title are not shown. This is opt-in via a new `hideEventCount` prop on `Accordion` (`frontend/components/Accordion.tsx`, type added in `frontend/utils/types.tsx`); all other accordions (schedule, index, calendar page) keep the badge and bar in every breakpoint.

## Fix: Month navigation in the datepicker modal (calendar page)

The `Calendar`'s `current` prop is **controlled**: it was always recomputed from `selectDate` / `dateRange.startDate`, so tapping the month-navigation arrows snapped the calendar back to the initial month (visible on the calendar page in range mode, where no day is pressed to update the props). The component now keeps the visible month in internal state (`visibleMonth`), updates it via `onMonthChange`, and resets it to the selected date's month each time the dropdown opens.

### Files

- `frontend/components/DatePicker.tsx` — `visibleMonth` state + `onMonthChange` handler + reset on open.
- `frontend/docs/components/DatePicker.tsx.md` — state documentation updated.

---

Since the datepicker now renders in a centered modal (outside the page layout), it no longer needs extra vertical space: `openCalendarDatepicker` in `frontend/app/(tabs)/index.tsx` only calls `dateRangePickerRef.current?.open()` and the league/team accordion keeps its current state (open or closed).

## Fix: Datepicker opens in a centered modal (mobile clipping fixed)

### Symptom

On mobile (Game of the Day tab), the calendar dropdown was clipped by the page's `ScrollView` / sticky header / `height: 0` wrapper, and the close (X) button stayed partially hidden regardless of z-index.

### Solution

The datepicker no longer renders as an in-page absolutely-positioned dropdown. When opened, it renders in a **transparent `Modal` centered vertically and horizontally** over a dimmed backdrop (`rgba(0,0,0,0.5)`), completely outside the page layout, so nothing can clip it.

- Tapping the dimmed backdrop closes the picker; taps on the card do not propagate.
- Android back button (`onRequestClose`) closes the picker.
- **Web support:** the RN `Modal` is unreliable on react-native-web, so on web the same card renders inside a `position: fixed` full-screen overlay (dimmed backdrop, `zIndex: 10000`, centered both axes). The card markup is shared (`calendarCard` variable) to avoid duplication.
- The circular close (X) button is back at the **top of the modal card** (its own header row above the calendar), where it cannot overlap the month-navigation arrows. It then adopts `GameModal`'s `closeButton` style: a plain 20px `close` icon at the top-right (`alignSelf: 'flex-end', padding: 5`, no border).

### Files

- `frontend/components/DatePicker.tsx` — dropdown replaced by a centered `Modal`.
- `frontend/docs/components/DatePicker.tsx.md` — documentation updated.

---

## Fix (superseded): Close (X) button of the datepicker was partially hidden

> **Superseded** by the centered-modal fix above: the close button no longer sits at the bottom of an in-page dropdown.

### Symptom

On the Game of the Day tab, the circular close (X) button of the calendar dropdown was partially masked — first by the `react-native-calendars` month-navigation header (it was absolutely positioned at `top: 4 / right: 4`), then even after moving it into a dedicated top bar it remained clipped.

### Root cause

In `showInput={false}` mode (`index.tsx`), the `DateRangePicker` sits inside a `position: relative; height: 0` wrapper inside the screen's `ScrollView`, below a `position: sticky` header. The top edge of the opened dropdown can therefore be clipped by the scroll container / sticky area, hiding whatever is rendered at the very top of the card (z-index alone cannot fix clipping).

### Solution

The close (X) button now lives **at the bottom of the calendar card**, centered under the "Aujourd'hui" button. The bottom of the dropdown is always within the visible area, so the button is guaranteed to be tappable.

### Files

- `frontend/components/DatePicker.tsx` — close button moved to the bottom of the dropdown card.
- `frontend/docs/components/DatePicker.tsx.md` — documentation updated.

---

## Fix: Open the date selector collapses the league/team filter (mobile height)

### Symptom

On mobile, opening the **calendar datepicker** (via the `SliderDatePicker` magnifier) could sometimes leave insufficient vertical space to fully see the calendar and the "Today" button.

### Solution

`FilterAccordion` initially kept its expanded state **internally**, so setting the parent's `leagueAccordionExpanded` had no visual effect. To allow forcing a collapse from the parent:

1. `frontend/components/FilterAccordion.tsx` — added an optional **controlled** `expanded` prop. When provided, the accordion renders from that value and calls `onExpandedChange` on toggle (previous behavior is preserved when the prop is omitted).
2. `frontend/app/(tabs)/index.tsx` — the league/team accordion now passes `expanded={leagueAccordionExpanded}` and is therefore parent-controlled. The collapse is triggered only when the **calendar datepicker actually displays** (the magnifier `onSearch` → `openCalendarDatepicker`), **not** when the date filter accordion is merely toggled open. `handleDateAccordionExpanded` (date accordion `onExpandedChange`) only updates `dateAccordionExpanded`. Closing the calendar does not change league accordion state.

### Files

- `frontend/components/FilterAccordion.tsx` — `expanded` controlled prop.
- `frontend/app/(tabs)/index.tsx` — league accordion controlled by `leagueAccordionExpanded`; `openCalendarDatepicker` (wired to `SliderDatePicker` `onSearch`) collapses the league accordion when the calendar displays.
- `frontend/docs/components/FilterAccordion.tsx.md`, `frontend/docs/index.tsx.md` — docs updated.

## Feature: Close (X) button on the calendar datepicker (loupe kept on index)

### Goal

Let the user close the calendar datepicker on the Game of the Day tab, while keeping the magnifier (loupe) button. The loupe **opens** the calendar; a close (X) button rendered **inside the calendar dropdown** closes it.

### Changes

- `frontend/components/SliderDatePicker.tsx` — keeps the `Ionicons` `search` (loupe) icon; pressing it calls `onSearch` (which opens the calendar).
- `frontend/components/DatePicker.tsx` — added a circular close (X) button in the top-right corner of the calendar dropdown (rendered while `isOpen`); tapping it calls `setIsOpen(false)`, which also fires `onOpenChange(false)`.
- `frontend/utils/types.tsx` — `DateRangePickerProps` gained optional `onOpenChange?: (open: boolean) => void` (kept for future parent-driven sync).
- `frontend/app/(tabs)/index.tsx` — reverted to `openCalendarDatepicker` (opens the calendar and collapses the league/team filter); removed the `calendarOpen` toggle state and the `onOpenChange` wiring (closing is handled by the X inside the calendar).

---

## Feature: Always-visible close (X) button for the calendar datepicker (Game of the Day)

### Goal

Provide a way to close the calendar datepicker on the Game of the Day tab. Instead of a magnifier only, the floating button always shows a **close (X)** icon and toggles the calendar open/close.

### Changes

- `frontend/components/SliderDatePicker.tsx` — the floating overlay button now always renders an `Ionicons` `close` icon (X). It still calls `onSearch` on press.
- `frontend/utils/types.tsx` — added `onOpenChange?: (open: boolean) => void` to `DateRangePickerProps`.
- `frontend/components/DatePicker.tsx` — added an `onOpenChange` effect that notifies the parent whenever the calendar opens/closes (imperatively, on date selection, or on click-outside).
- `frontend/app/(tabs)/index.tsx` — tracks the calendar state with `calendarOpen`, wired `DateRangePicker` `onOpenChange={setCalendarOpen}`, and replaced `openCalendarDatepicker` with `toggleCalendarDatepicker` (opens if closed, closes if open) bound to `SliderDatePicker` `onSearch`. When opened, it still collapses the league/team filter to free height.

### Files

- `frontend/components/SliderDatePicker.tsx`, `frontend/components/DatePicker.tsx`, `frontend/utils/types.tsx`, `frontend/app/(tabs)/index.tsx` — implementation.
- `frontend/docs/components/SliderDatePicker.tsx.md`, `frontend/docs/components/DatePicker.tsx.md`, `frontend/docs/types.tsx.md`, `frontend/docs/index.tsx.md` — docs updated.

---

## Fix: Selector loses selected teams on parent re-render (off-season API update)

### Symptom

When the teams data was updated (for example after `getTeamsFromApi` in `schedule.tsx` or a live-score refresh in `index.tsx`), an open team `Selector` could lose the user's selected/chosen teams. The selection was reset to an empty/unvalidated state at the moment of interaction, causing a click to miss its target.

### Root cause

`Selector` synchronizes its draft state when it becomes `visible` via:

```js
useEffect(() => {
  if (visible) {
    setTempSelectedIds(itemsSelectedIds || []);
    ...
  }
}, [visible, itemsSelectedIds, itemSelectedId]);
```

`itemsSelectedIds` is passed as a new `[]`-array literal on every render in the parent `display()` functions. Because of referential inequality, the effect re-ran whenever the parent re-rendered (e.g. after teams were loaded), resetting the draft selection to `[]`.

The earlier `randomNumber(999999)` value used in the `i` field was a red herring for this specific symptom: it generated a new `i` per render, but `i` is only read on validation, not used as a re-init dependency.

### Solution

Compare incoming selected IDs by content rather than by array reference:

1. `Selector.tsx` — serialize `itemsSelectedIds` (`JSON.stringify`) and use it as the effect dependency, so a parent render that passes an equal-but-new `[]`-array no longer re-initializes the draft:

```js
const selectedIdsKey = JSON.stringify(itemsSelectedIds);
useEffect(() => {
  if (visible) {
    setTempSelectedIds(JSON.parse(selectedIdsKey) as string[]);
    setTempSelectedId(itemSelectedId || '');
  }
}, [visible, selectedIdsKey, itemSelectedId]);
```

2. `schedule.tsx`, `index.tsx` — replaced `randomNumber(999999)` for the `i` field with stable callback identifiers (`'teams'`, `'teamsFilter'`, `'teamsOfDay'`) so the parent can identify which selector is reporting a change across re-renders.

3. Documentation updated: `frontend/docs/components/Selector.tsx.md`, `frontend/docs/schedule.tsx.md`, and `frontend/docs/index.tsx.md`.

## Fix: Infinite API call loop when no results (off-season with single league/team)

### Symptom

When selecting a single league in off-season with a single team selected, the site crashes with continuous `games/hour` API calls (7 calls per iteration: 1 for today + 6 for prefetch).

### Root cause

In `NoResults.tsx`, an auto-retry mechanism called `onRetry()` on mount. In `index.tsx` (Game of the Day), the `displayContent()` function shows `LoadingView` when `isLoading` is true, and `NoResults` when `isLoading` is false and there are no games. The sequence created an infinite loop:

1. `getGamesFromApi()` → `isLoading = true` → renders `LoadingView`
2. API returns empty (off-season) → `isLoading = false` → renders `NoResults`
3. `NoResults` auto-retry → `getGamesFromApi()` → `isLoading = true` → `NoResults` is **unmounted**
4. API returns empty → `isLoading = false` → `NoResults` is **remounted** (new instance, `hasRetried` ref reset to `false`)
5. Back to step 3 → infinite loop with 7 `games/hour` calls per cycle

The `hasRetried` ref was local to each component instance, so unmounting/remounting reset it.

### Solution

Modified file: `frontend/components/NoResults.tsx`

Removed the auto-retry `useEffect` and the `hasRetried` ref. The retry mechanism in `index.tsx` already handles retries with proper intervals. The manual retry button remains available for users.

```diff
- const hasRetried = useRef(false);
-
- useEffect(() => {
-   if (onRetry && !hasRetried.current) {
-     onRetry();
-     hasRetried.current = true;
-   }
-   ...
- }, [onRetry]);
+ useEffect(() => {
+   ...
+ }, []);
```

---

## Fix: Team selection missed due to debounce re-render

### Symptom

When typing in the search input and quickly clicking on a team, sometimes the selection doesn't register. The list re-renders (due to debounce firing) at the same time as the click, causing the tap to miss the target.

### Root cause

In `Selector.tsx`, the debounce timer (700ms) that filters the list was not cancelled when an item was selected. If the timer fired during the click, the FlatList would re-render and the tapped item could move or disappear before the press was registered.

### Solution

Modified file: `frontend/components/Selector.tsx`

1. Store the debounce timer in a ref (`debounceTimerRef`) so it can be cancelled
2. Cancel the pending debounce and immediately apply the current search value in `handleSelect()`
3. Changed `keyboardShouldPersistTaps` from `"handled"` to `"always"` on the FlatList to ensure taps are always processed even with keyboard open

```typescript
const cancelDebounce = () => {
  if (debounceTimerRef.current) {
    clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = null;
  }
};

const handleSelect = (id: string) => {
  // Cancel any pending debounce to prevent list re-render during selection
  cancelDebounce();
  setDebouncedSearch(search);
  // ... rest of selection logic
};
```

---

## Fix: Mobile filter accordion background now matches desktop

### Symptom

On mobile, the filter accordion (team/league and date/month) did not have the same background color as the filter content below it. On desktop, the separator band correctly used the `#F0F0F0` (light) / `#121212` (dark) background via `ThemedElements`, but on mobile the accordion wrapper was a plain `<div>` with no background, causing a visual inconsistency.

### Root cause

In `FilterAccordion.tsx`:

- Desktop mode: the `Separator` was wrapped in `<ThemedElements>` (correct)
- Mobile mode: the `ListItem.Accordion` was wrapped in a plain `<div style={{ width: '100%' }}>` (missing background)

### Solution

Modified file: `frontend/components/FilterAccordion.tsx`

Wrapped the mobile accordion in `<ThemedElements>` so both mobile and desktop modes share the same background color:

```tsx
return (
  <ThemedElements style={{ width: '100%' }}>
    <ListItem.Accordion ...>
      ...
    </ListItem.Accordion>
  </ThemedElements>
);
```

---

## Fix: Page background color now matches filter background

### Symptom

The page background had a visible color difference with the filter sections (`#F0F0F0`/`#121212`), creating a hard edge between the filter area and the rest of the page.

### Solution

Applied the filter background color (`#F0F0F0`/`#121212`) to the main container of each page:

- `frontend/app/(tabs)/index.tsx` - Added `backgroundColor` to root `ThemedView`
- `frontend/app/(tabs)/schedule.tsx` - Added `backgroundColor` to root `ThemedView`
- `frontend/app/(tabs)/calendar.tsx` - Added `backgroundColor` to root `ThemedView`

---

## Change: Smoother drag-to-scroll on the filter sliders (teams bar on schedule)

The drag listeners for `mousemove`/`mouseup` were attached to the slider element itself, so as soon as the cursor left the bar during a drag (very frequent on the teams bar, where chips fill the whole row) `mouseleave` cancelled the drag. `mousemove`/`mouseup` are now listened on `window` while dragging (drag continues outside the bar and ends wherever the button is released), text selection is disabled during the drag, and a click following a drag of more than 5px is swallowed so releasing over a chip no longer changes the filter. Applies to all `FilterSlider` instances (leagues, teams, VS, months).

## Change: Team filter fade now matches the date sliders (loupe & VS)

The fade was invisible on the teams slider because it was applied to the slider's outer container while the `ScrollView` (offset by the `paddingLeft: 50` compensation) hard-clipped its content right at the button's edge — there was nothing left to fade. The mask now lives **on the ScrollView itself**, exactly like `SliderDatePicker`: the ScrollView extends under the button via a negative margin, the compensating padding moved to `contentContainerStyle` (`scrollPaddingLeft`/`scrollPaddingRight` props), and the gradient runs from the ScrollView's left edge (under the button) to full opacity ~15px past it — the same progressive look as the dates, for the loupe, the VS button and the calendar teams row.

## Change: Edge fades repositioned into the visible area (they were hidden under the opaque buttons)

The dynamic fades were drawn in the zone covered by the opaque loupe/VS buttons, making them invisible. `FilterSlider` now takes `fadeLeftInset`/`fadeRightInset` (px) that shift each fade zone so the gradient is drawn **just outside** the button: `TeamFilter` passes `fadeLeftInset={40}`, the calendar teams row `fadeLeftInset={40}` / `fadeRightInset={50}`, and the `SliderDatePicker` days row uses a 40px left inset. Chips remain fully transparent while sliding under the buttons (no text peeking through), and the fade is clearly visible next to the button as soon as the slider is scrolled away from its start.

## Change: Edge fades are always applied from the initial render (left fade no longer waits for a first scroll)

The left edge fade used to wait until the slider was scrolled before appearing — meaning chips started abruptly and the fade felt "stuck" on the teams bar. The left fade is now **always** applied from the initial render; only the right fade remains conditional (shown while the end of the list is not yet reached). `FilterSlider` tracks a single `atEnd` boolean; `SliderDatePicker` tracks `monthAtEnd` / `dayAtEnd` independently for each row.

- `FilterSlider` now takes `fadeLeftInset`, `fadeRightInset`, `scrollPaddingLeft`, `scrollPaddingRight` props (see docs) and the mask lives on the ScrollView.

## Change: Chips fade under the loupe/VS buttons — buttons never masked, uniform right spacing

The edge-fade mask previously sat on the whole filter row, so the gradient visually bled onto the loupe/VS button and chips faded ~40px _before_ reaching it (inconsistent spacing). Now the fade is applied to the slider wrapper only, and the slider extends 50px underneath the button (`marginLeft: -50`, compensated by `paddingLeft: 50` on `FilterSlider`), so chips fade out **beneath** the opaque button and are fully visible immediately after its 10px gap. The buttons get `zIndex: 20` so they stay above the slider.

- `frontend/components/TeamFilter.tsx` (loupe & "VS" buttons — all tabs): mask moved from the row to the slider wrapper; wrapper `marginLeft: -50`; `FilterSlider style={{ paddingLeft: 50 }}`; icon button `zIndex: 20`.
- `frontend/app/(tabs)/calendar.tsx` (teams row: playlist-add + bookmarks buttons): same pattern with `marginLeft/Right: -50` and `FilterSlider style={{ paddingLeft: 50, paddingRight: 50 }}`; both buttons `zIndex: 20`.
- `frontend/components/SliderDatePicker.tsx` (magnifier over months/days): fade zone widened to `black 55px → calc(100% - 55px)` so chips fade under the loupe on both edges.

## Change: Date filter sections match the team filter background (calendar & schedule)

- `frontend/components/DatePicker.tsx` — the input/calendar background used `useThemeColor({}, 'background')` (default theme palette: `#ffffff` / `#151718`), which differed from the `ThemedElements` sections (`#F0F0F0` / `#121212`); it now uses the same explicit palette, so the "filter by period" accordion on the Calendar tab and the date-range picker everywhere match the surrounding filter sections.
- `frontend/app/(tabs)/schedule.tsx` — the month `FilterSlider` inside the "filter by date" accordion is now wrapped in `<ThemedElements style={{ width: '100%' }}>` (its own background stays transparent), so this section has the same background as the league/team filter sections instead of the page background.

---

## Change: Separator bands now match the filter sections' background (all tabs)

The padded `<div>` wrappers around `<Separator />` between filter sections (and the desktop label separator inside `FilterAccordion`) had **no background**, so the ~20px band around the line showed the page background while the filter section below it uses the `ThemedElements` background (`#F0F0F0` light / `#121212` dark). All these wrappers now use `ThemedElements`:

- `frontend/components/FilterAccordion.tsx` — desktop branch: the `Separator label` is wrapped in `ThemedElements` (padding 10 vertical), matching the filter content rendered under it (affects every tab using `FilterAccordion` on desktop).
- `frontend/app/(tabs)/schedule.tsx` — the separator between the league slider and `TeamFilter` (mobile accordion) and the trailing separator after the last filter accordion are wrapped in `ThemedElements`.
- `frontend/app/(tabs)/calendar.tsx` — the trailing separator after the date accordion is wrapped in `ThemedElements`.
- `frontend/app/(tabs)/index.tsx` — already correct from the previous change (its separators are inside the date/team `ThemedElements` wrappers).

---

## Change: Date filter section background + uniform month spacing

Three visual fixes on the Game of the Day tab filter stack:

- **Section background** — in `index.tsx` the "filter by date" `FilterAccordion` was the only one of the three filter sections **not** wrapped in `<ThemedElements>`, so its header ("FILTRER PAR DATE") and trailing `Separator` sat on the page background (visibly darker). It is now wrapped like the league/team sections.
- **Loupe alignment** — a consequence of the same missing wrapper: the whole date band (including the `SliderDatePicker` magnifier) now sits on the same `ThemedElements` background and left edge (`left: 15`, same 40px circle) as the `TeamFilter` loupe above.
- **Uniform month spacing** — month chips previously had a fixed `width: 150` with centered labels, so the visible gaps between labels varied with label length ("Juin 2026" vs "Septembre 2026"). Chips are now auto-width (`paddingHorizontal: 12`) with a uniform `marginHorizontal: 12`, so the gap between consecutive months is constant. The auto-centering scroll no longer uses `index * 150`: each chip's `{ x, width }` is measured via `onLayout` into a `monthLayouts` state array (reset whenever the `months` list changes) and the scroll target is `layout.x + layout.width / 2 - windowWidth / 2`.

### Files changed

- `frontend/app/(tabs)/index.tsx` — date `FilterAccordion` wrapped in `<ThemedElements>`.
- `frontend/components/SliderDatePicker.tsx` — auto-width month chips with uniform margins; `monthLayouts` measurement + scroll math update; `MONTH_ITEM_WIDTH` removed.
- `frontend/docs/components/SliderDatePicker.tsx.md` — month row and auto-centering behaviour updated.

---

## Change: SliderDatePicker — magnifier moved to a left-edge overlay aligned with the month row

The search (magnifier) button is an **overlay on the left edge, aligned with the month row** (not vertically centered on the whole component). Months start to the right of the button and are vertically centered on it; the day row spans the full width and scrolls underneath the button.

- `searchButton` is `position: 'absolute'` (`left: 15`, `top: 10`, `zIndex: 10`) — still a 40×40 circular button, visually identical to the `TeamFilter` magnifier. `top: 10` matches the container's `paddingVertical: 10`, so the 40px button is exactly centered on the 40px month row.
- `monthContainer` gained `paddingLeft: 55` (15 left offset + 40 button width) so month chips start right of the button.
- The rows wrapper is `flex: 1` with `paddingLeft: 15` / `paddingRight: 15` and keeps the web-only edge-fade mask; the day row is not padded, so days scroll under the button.
- The external wrapper in `index.tsx` no longer adds horizontal padding (it previously stacked `paddingLeft: 15` on top of the component's internal offsets, shifting the loupe to ~30px instead of 15px). `monthContainer` uses `paddingLeft: 40` (button 15 + 40 wide; the scroll content's 10px padding provides the gap), so months start at ~65px — the same column where `TeamFilter` chips start after its loupe.
- The component background now uses the same themed color as `TeamFilter`/`ThemedElements` (`useThemeColor({ light: '#F0F0F0', dark: '#121212' }, 'background')`) instead of the default `Colors.tsx` background (`#151718` in dark mode), which made the date strip visibly darker than the sections above.
- `container` keeps `position: 'relative'` to anchor the absolutely-positioned button.

### Files changed

- `frontend/components/SliderDatePicker.tsx` — rows wrapper padding adjusted; magnifier stays the last child (right-edge overlay → left-edge overlay).
- `frontend/components/styles/SliderDatePicker.styles.ts` — `searchButton` repositioned (`left: 15`, `top: 10`); `monthContainer` `paddingLeft: 40`.
- `frontend/app/(tabs)/index.tsx` — removed the duplicate horizontal padding on the wrapper around `SliderDatePicker`.
- `frontend/docs/components/SliderDatePicker.tsx.md` — purpose and search-button feature updated.

---

## Change: SliderDatePicker — magnifier moved to a right-edge overlay, rows span full width

The search (magnifier) button is no longer a left column: it now **floats on the right edge** of the slider while the month and day rows occupy the full available width and scroll **underneath** it.

- `searchButton` is now `position: 'absolute'` (`right: 15`, `top: '50%'` + `transform: translateY(-20)`, `zIndex: 10`) — still a 40×40 circular button, visually identical to the `TeamFilter` magnifier.
- `container` gained `position: 'relative'` to anchor the absolutely-positioned button.
- The rows wrapper uses `flex: 1` with `paddingLeft: 15` and `paddingRight: 55` (space reserved so content remains scrollable past the button) and keeps the web-only edge-fade mask.
- The button is rendered as the last child of the component root, so it overlays both the month row and the day row.

### Files changed

- `frontend/components/SliderDatePicker.tsx` — left column removed; rows wrapper is now `flex: 1` + horizontal padding; magnifier rendered last as a right-edge overlay.
- `frontend/components/styles/SliderDatePicker.styles.ts` — `searchButton` converted to absolute overlay positioning; `container` set `position: 'relative'`.
- `frontend/docs/components/SliderDatePicker.tsx.md` — purpose and search-button feature updated.

---

## Change: SliderDatePicker — remove "today" button, center magnifier

## Change: SliderDatePicker — remove "today" button, center magnifier

The date slider no longer has a dedicated "today" (current date) button. The left column now contains **only** the search (magnifier) button, vertically and horizontally centered, sized exactly like the team-filter magnifier in `TeamFilter`.

- Removed the "today" button (`todayButton`, `todayDateText`, `todayYearText` styles and their JSX) — day selection back to today is still possible via the magnifier → `DateRangePicker` "Aujourd'hui" button.
- The magnifier is now a circular button (`styles.searchButton`, 40×40, `borderRadius: 20`, `borderWidth: 1`) with the themed `#F0F0F0`/`#121212` background and text-colored border, matching `TeamFilter`.
- Left column uses `justifyContent: 'center'` + `alignItems: 'center'` so the loupe is vertically centered spanning both date rows.

### Files changed

- `frontend/components/SliderDatePicker.tsx` — left column simplified, "today" button removed, magnifier centered/styled.
- `frontend/components/styles/SliderDatePicker.styles.ts` — removed `todayButton`/`todayDateText`/`todayYearText`, `searchButton` now circular 40×40.
- `frontend/docs/components/SliderDatePicker.tsx.md` — updated purpose/features/props and removed stale "today" button references.

---

## Change: DateRangePicker — "Aujourd'hui" quick-return button (single-date mode)

The `DateRangePicker` calendar includes a quick-return-to-today button **only in single-date mode** (`selectDate`, used by the magnifier). The date-range (`dateRange`) mode does not show it.

- Button labeled with the translated `today` word appears at the bottom of the calendar; tapping selects today (end-of-day) and closes.
- Removed the non-functional month-tracking (`currentVisibleDate` / `onVisibleMonthsChange`) logic that made the button appear/disappear and had no effect on navigation.

### Files changed

- `frontend/components/DatePicker.tsx` — simplified `goToToday`, always visible in `selectDate` mode, removed `currentVisibleDate`/`isCurrentMonthToday`/`handleVisibleMonthsChange`.
- `frontend/docs/components/DatePicker.tsx.md` — updated feature/state/function docs.

---

Added an optional search button to the `SliderDatePicker` date slider (Game of the Day tab):

- A magnifier button (`MaterialCommunityIcons 'magnify'`) is rendered **above the "today" button** when the new optional `onSearch` prop is provided; hidden otherwise (no behavior wired yet — the action is left to the caller).
- **Alignment**: the search button has the same height as the month/year chips row (`40px`, `styles.monthContainer`) with the same `10px` bottom gap, and the "today" button is now `flex: 1` in the left column — so the "today" button height matches exactly the day buttons row.
- Same visual style as the "today" button (background, border, radius 12, icon size 20, theme-aware colors).

### Files changed

- `frontend/components/SliderDatePicker.tsx` — left column wrapped in a `View`, new `onSearch` prop, search button always rendered (no-op until `onSearch` is provided), weekday text removed from the "today" button, static styles moved to a dedicated file.
- `frontend/components/styles/SliderDatePicker.styles.ts` — new file exporting `SliderDatePickerStyles` (all static `StyleSheet.create` styles of the component).
- `frontend/docs/components/SliderDatePicker.tsx.md` — new documentation file.

---

## Change: Magnifier button opens the date picker (single-date)

The search (magnifier) button rendered by `SliderDatePicker` (Game of the Day tab) is now wired. Clicking it opens the `DateRangePicker` calendar in **single-date mode** and writes the picked date back to `selectDate`.

- `DateRangePicker` (`frontend/components/DatePicker.tsx`) is converted to a `forwardRef` component exposing `open()` / `close()` via a new `DatePickerHandle` interface; a new `showInput` prop (default `true`) hides the input box so the calendar can be opened imperatively while keeping the selected date displayed in the accordion header.
- `frontend/app/(tabs)/index.tsx` renders a hidden `DateRangePicker` (ref + `selectDate` + `showInput={false}`) and passes `onSearch={() => dateRangePickerRef.current?.open()}` to `SliderDatePicker`. The selected date flows back through the existing `handleDateChange(start, end)`.

### Files changed

- `frontend/components/DatePicker.tsx` — `forwardRef`, `useImperativeHandle`, `showInput` prop.
- `frontend/utils/types.tsx` — `showInput?: boolean` added to `DateRangePickerProps`.
- `frontend/app/(tabs)/index.tsx` — import + ref + `onSearch` wiring + hidden picker instance.
- `frontend/docs/components/DatePicker.tsx.md` — imperative handle + `showInput` docs.
- `frontend/docs/components/SliderDatePicker.tsx.md` — `onSearch` now wired.
- `frontend/docs/index.tsx.md` — calendar-picker feature note.

---

## Change: "Aujourd'hui" quick-return button in `DateRangePicker`

The `DateRangePicker` calendar now includes a quick-return-to-today button:

- A button labeled **"Aujourd'hui"** appears below the calendar when the displayed month is **not** the current month. It is hidden when already viewing today's month.
- Tapping it jumps the calendar back to today's month. In single-date mode, it also selects today's date (end-of-day) and closes the picker.
- New state: `currentVisibleDate` (YYYY-MM-DD) tracks the visible month via `onVisibleMonthsChange`. New functions: `handleVisibleMonthsChange`, `goToToday`, and memo `isCurrentMonthToday`.

### Files changed

- `frontend/components/DatePicker.tsx` — `currentVisibleDate` state, `handleVisibleMonthsChange`, `goToToday`, `isCurrentMonthToday` memo, "Aujourd'hui" button in calendar container.
- `frontend/docs/components/DatePicker.tsx.md` — new state, functions, and feature note.

---

---

## Change: Invert bottom logo and date/time position in stacked (vertical) game cards

### Overview

In narrow/restricted width configurations the card (`CardLarge`) stacks its content vertically (`verticalMode`, `flexDirection: 'column'`). The vertical layout originally was **away team -> center (`@`/score + date/time) -> home team**. The date/time block is now moved to the very bottom, while the score/`@` indicator stays between the two logos.

### Resulting order (vertical mode)

1. Away team (order 1)
2. `@` / score (order 2) — centerScoreVs
3. Home team (order 3)
4. Date/time (order 4) — centerTime

### Implementation

Modified file: `frontend/components/CardLarge.tsx`

- Split the former single `centerContent` into two variables:
  - `centerScoreVs` — the score / `@` / reveal block
  - `centerTime` — the date/time container
- In `mainRow`, when `verticalMode` is enabled, applied CSS `order` to reorder the columns:
  - Away team column: `order: 1`
  - Center column (`centerScoreVs`): `order: 2`
  - Home team column: `order: 3`
  - `centerTime` appended at the end: `order: 4`
- In horizontal (non-vertical) mode the center column renders both `centerScoreVs` and `centerTime` as before; the `@` and date/time stay together in the middle column.
- Equal vertical spacing in vertical mode: the `centerTime` block uses `marginTop: 20` / `marginBottom: 0` so the gap below the bottom (home) logo equals the gap above the footer separator (`mainRow` bottom padding `10` + `footer` top margin `10`)

### Behavior

| `verticalMode` | Order shown in card                     |
| -------------- | --------------------------------------- |
| `false`        | Left to right: away / center / home     |
| `true`         | Top to bottom: away / `@` / home / time |

### Modified files

| File                                        | Change                                       |
| ------------------------------------------- | -------------------------------------------- |
| `frontend/components/CardLarge.tsx`         | Reordered stacked rows via CSS `order`       |
| `frontend/docs/components/CardLarge.tsx.md` | Documented the new vertical stacked ordering |

---

## Feature: Swipe gesture to cycle home/away filter on Calendar

### Overview

Added a horizontal swipe gesture to the **Calendar** tab that lets users cycle through the home / all / away game filters without tapping the toggle.

### Behavior

| Gesture         | Action                                    |
| --------------- | ----------------------------------------- |
| **Swipe left**  | Next filter (`home` → `all` → `away`)     |
| **Swipe right** | Previous filter (`away` → `all` → `home`) |

### Implementation

Modified file: `frontend/app/(tabs)/calendar.tsx`

- Imported `PanResponder` from `react-native`.
- Created a `swipePanResponder` via `useMemo` that:
  - Only captures **horizontal** swipes (`|dx| > 20` and `|dx| > |dy| * 1.5`) so vertical scrolling is unaffected.
  - On release, if `dx < -30` cycles to the next filter; if `dx > 30` cycles to the previous filter.
- Attached `{...swipePanResponder.panHandlers}` to the root `ThemedView`.
- Extracted the filter-cycling logic into pure helpers in `frontend/utils/homeGameFilter.ts` for testability.

### Tests

Added `frontend/utils/homeGameFilter.test.ts` with 8 unit tests covering:

- `getNextHomeGameFilter` — cycles `home → all → away → home` and falls back to `all` for unknown values
- `getPreviousHomeGameFilter` — cycles `away → all → home → away` and falls back to `all` for unknown values

### Modified files

| File                                    | Change                                                          |
| --------------------------------------- | --------------------------------------------------------------- |
| `frontend/app/(tabs)/calendar.tsx`      | Added `PanResponder` swipe gesture for home/away filter cycling |
| `frontend/utils/homeGameFilter.ts`      | New pure helpers for filter cycling                             |
| `frontend/utils/homeGameFilter.test.ts` | New unit tests (8 tests)                                        |
| `frontend/docs/calendar.tsx.md`         | Updated documentation                                           |
| `frontend/docs/homeGameFilter.ts.md`    | New documentation                                               |

---

## Fix: theme briefly flashes light on web (color flicker)

### Symptom

On web, filter elements (e.g. `PillToggle` in `rightElement`) flashed red → black → red when arriving on a page. The browser theme appeared to briefly switch to light before settling on dark.

### Root cause

`useColorScheme.web.ts` returned `'light'` before hydration (to support static rendering), then the real theme (`'dark'`) after. This artificial `light → dark` transition:

- Bright the whole theme (and derived accent colors) to light on first paint.
- Triggered a spurious recompute in `useFavoriteColor` (with `NHL-NJ`: `backgroundColor: '#000'` wins in light mode → black).

### Solution

Two files changed.

#### `frontend/hooks/useColorScheme.web.ts` — return the real theme immediately

Replaced the `hasHydrated` state with `useSyncExternalStore` backed by `matchMedia('(prefers-color-scheme: dark)')`. The bundle hydrates with the actual browser theme, so there is no artificial `'light'` first paint.

```typescript
export function useColorScheme() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
```

#### `frontend/hooks/useFavoriteColor.ts` — initial computation uses the real browser theme

For the initial `useState` computation, read the browser's actual theme directly via `getBrowserTheme()`, so the first calculation can never run with the SSR `'light'` snapshot when the browser is actually dark.

### Modified files

| File                                   | Change                                                         |
| -------------------------------------- | -------------------------------------------------------------- |
| `frontend/hooks/useColorScheme.web.ts` | `useSyncExternalStore` + `matchMedia` → real theme immediately |
| `frontend/hooks/useFavoriteColor.ts`   | Initial compute uses `getBrowserTheme()`                       |
| `frontend/docs/useFavoriteColor.ts.md` | Updated documentation                                          |

---

## Fix: `useFavoriteColor` — red → black → red flicker on web

### Symptom

On the Calendar tab (and other screens), the filter elements (e.g. `PillToggle` in `rightElement`) flashed red → black → red when arriving on the page, with the favorite team `NHL-NJ` selected.

### Root cause

- `NHL-NJ` has `color: '#e30b2b'` (red, brightness ≈ 84) and `backgroundColor: '#000000'` (black, brightness 0).
- In `computeFavoriteColor`:
  - **dark mode** (real theme): "lightest" → `84 > 0` → red.
  - **light mode**: "darkest" → `84 < 0` is false → `teamBg` (black).
- `useColorScheme.web` returns `'light'` before hydration, then the real theme (`'dark'`) afterwards. The `prevTheme` effect detected this artificial `light → dark` transition and triggered an immediate recompute in **light** mode → black color, before switching back to red.

### Solution

Modified file: `frontend/hooks/useFavoriteColor.ts`

1. **Ignore first hydration transition** — `prevTheme` starts as `null`; the first render only records the theme without recomputing:

```typescript
const prevTheme = useRef<string | null>(null);
useEffect(() => {
  if (prevTheme.current === null) {
    prevTheme.current = theme;
    return;
  }
  if (prevTheme.current !== theme) {
    prevTheme.current = theme;
    updateColor();
  }
}, [theme, updateColor]);
```

2. **Robustness fallback** — `finalColor = finalColor || color || defaultColor` prefers the team's own `color` before the default if `backgroundColor` is ever missing.

### Modified files

| File                                   | Change                                                  |
| -------------------------------------- | ------------------------------------------------------- |
| `frontend/hooks/useFavoriteColor.ts`   | Ignore hydration theme transition + robustness fallback |
| `frontend/docs/useFavoriteColor.ts.md` | Updated documentation                                   |

---

## Fix: `useFavoriteColor` — async refresh updates session only (no re-render)

### Problem

The 2s async refresh called `updateColor()`, which updated the displayed color via `setColors`. This caused an unnecessary re-render of the component even though the displayed value was already correct.

### Solution

Modified file: `frontend/hooks/useFavoriteColor.ts`

Split the logic into two functions:

- `recomputeAndStore()` — recomputes the color and persists it to `sessionStorage` **without** calling `setColors` (no re-render). Used by the 2s async refresh.
- `updateColor()` — calls `recomputeAndStore()` then `setColors()` to update the display. Used by theme change, `firestoreReady`, and `favoritesUpdated` events.

```typescript
const recomputeAndStore = useCallback(() => {
  cachedColors = computeFavoriteColor(theme, defaultColor);
  writeStoredColors(cachedColors);
  return cachedColors;
}, [theme, defaultColor]);

const updateColor = useCallback(() => {
  setColors(recomputeAndStore());
}, [recomputeAndStore]);
```

The 2s async refresh now only refreshes the session for future mounts, without re-rendering the current component.

### Modified files

| File                                   | Change                                              |
| -------------------------------------- | --------------------------------------------------- |
| `frontend/hooks/useFavoriteColor.ts`   | Async refresh stores to session without `setColors` |
| `frontend/docs/useFavoriteColor.ts.md` | Updated documentation                               |

---

## Feature: `useFavoriteColor` — immediate recompute on theme change

### Problem

When the browser theme changed (dark ↔ light), the accent color was only recomputed after the 2s async refresh, causing a visible delay before the color adapted to the new theme.

### Solution

Modified file: `frontend/hooks/useFavoriteColor.ts`

Added a `prevTheme` ref that detects a theme change and recomputes the color **immediately**, without waiting for the 2s async refresh:

```typescript
const prevTheme = useRef(theme);
useEffect(() => {
  if (prevTheme.current !== theme) {
    prevTheme.current = theme;
    updateColor();
  }
}, [theme, updateColor]);
```

The 2s async refresh still runs on mount (stale-while-revalidate), but theme changes now update the color right away.

### Modified files

| File                                   | Change                                                  |
| -------------------------------------- | ------------------------------------------------------- |
| `frontend/hooks/useFavoriteColor.ts`   | Immediate recompute on theme change via `prevTheme` ref |
| `frontend/docs/useFavoriteColor.ts.md` | Updated documentation                                   |

---

## Fix: `useFavoriteColor` — sync module cache when reading from sessionStorage

### Problem

When a value was read from `sessionStorage` on mount, the module-level `cachedColors` was **not** updated. If another hook instance mounted before the 2s async recompute, it would re-read `sessionStorage` (or recompute if storage was unavailable), risking inconsistency between instances.

### Solution

Modified file: `frontend/hooks/useFavoriteColor.ts`

When the stored value is found, it is now also written into `cachedColors` so all hook instances share the same value immediately:

```typescript
const [colors, setColors] = useState(() => {
  const stored = readStoredColors();
  if (stored) {
    cachedColors = stored; // sync module cache
    return stored;
  }
  // ...
});
```

### Final behavior (stale-while-revalidate)

| Scenario            | Behavior                                                               |
| ------------------- | ---------------------------------------------------------------------- |
| No stored value     | Compute synchronously, persist to `sessionStorage`, return immediately |
| Stored value exists | Return it immediately, then recompute asynchronously after 2s          |

### Modified files

| File                                   | Change                                                 |
| -------------------------------------- | ------------------------------------------------------ |
| `frontend/hooks/useFavoriteColor.ts`   | Sync `cachedColors` when reading from `sessionStorage` |
| `frontend/docs/useFavoriteColor.ts.md` | Updated documentation                                  |

---

## Feature: `useFavoriteColor` — sessionStorage instant return + async refresh

### Overview

The `useFavoriteColor` hook now stores the computed accent color in `sessionStorage`. On mount, the stored value is returned **immediately** (no computation, no flash), then the color is **recomputed asynchronously 2 seconds** later to keep it up to date.

### Problem

- The color was computed synchronously on every mount, which could cause a brief flash or delay.
- The module-level cache only lived for the lifetime of the JS context (tab session), but was not persisted across full page reloads.

### Solution

Modified file: `frontend/hooks/useFavoriteColor.ts`

#### sessionStorage persistence

```typescript
const STORAGE_KEY = "favoriteColor";
```

- `readStoredColors()` — reads and parses `{ backgroundColor, textColor }` from `sessionStorage`, returns `null` on missing/corrupted data.
- `writeStoredColors(colors)` — serializes and writes the colors, silently ignoring storage errors (private mode, quota).

#### Instant return

```typescript
const [colors, setColors] = useState(() => {
  const stored = readStoredColors();
  if (stored) return stored;
  if (cachedColors) return cachedColors;
  cachedColors = computeFavoriteColor(theme, defaultColor);
  writeStoredColors(cachedColors);
  return cachedColors;
});
```

Priority order on first render:

1. `sessionStorage` (no computation)
2. Module-level `cachedColors`
3. Synchronous computation, persisted to storage

#### Async refresh after 2 seconds

```typescript
useEffect(() => {
  const timeout = setTimeout(() => {
    updateColor();
  }, 2000);
  return () => clearTimeout(timeout);
}, [updateColor]);
```

Every mount (or theme change) schedules a background recomputation after 2 seconds. `updateColor()` recomputes, persists to `sessionStorage`, and updates state.

### Final behavior

| Scenario                   | First render                      | After 2s / event                        |
| -------------------------- | --------------------------------- | --------------------------------------- |
| First load (logged in)     | Stored value returned immediately | Recompute from synced cache             |
| First load (not logged in) | Stored value returned immediately | Recompute from cache                    |
| Tab switch                 | Stored value returned immediately | Recompute (same value → no re-render)   |
| Add/remove a favorite      | Stored value returned immediately | `favoritesUpdated` event → clean update |
| Theme change               | Stored value returned immediately | Recompute with new theme after 2s       |

### Modified files

| File                                   | Change                                                          |
| -------------------------------------- | --------------------------------------------------------------- |
| `frontend/hooks/useFavoriteColor.ts`   | sessionStorage read/write + instant return + 2s async recompute |
| `frontend/docs/useFavoriteColor.ts.md` | Updated documentation                                           |

---

## Feature: "Show all results" option in NoResults when filters hide results

### Overview

When the `NoResults` component is displayed on the **index** (Games of the Day) and **schedule** (Focus Team) screens with an active filter and the manual retry is in cooldown, the user is now offered a "Show all results" button to switch back to the "All" option.

### Problem

- When a user filtered games (e.g., by a specific league/team or a specific team in Schedule) and no games matched, `NoResults` was displayed.
- During the 60s retry cooldown, the refresh button was hidden, leaving the user with no actionable option.
- The user could only wait for the cooldown to expire or manually change filters.

### Solution

- Extended `NoResults` with a new optional `onShowAll` prop.
- When the retry cooldown is active **and** `onShowAll` is provided, a "Show all results" button is rendered instead of the refresh icon.
- Clicking the button calls the provided handler, which resets the filter to "ALL".

### Behavior per screen

| Screen                       | Condition to show button                                                                    | Action                                   |
| ---------------------------- | ------------------------------------------------------------------------------------------- | ---------------------------------------- |
| **Index** (Games of the Day) | `activeFilter !== 'ALL'` OR a team is selected OR fewer leagues selected than all available | Calls `handleFilterChange('ALL')`        |
| **Schedule** (Focus Team)    | `teamSelected` is not `'all'` and not `''`                                                  | Calls `handleTeamSelectionChange('all')` |

### Modified files

| File                                        | Change                                                                           |
| ------------------------------------------- | -------------------------------------------------------------------------------- |
| `frontend/components/NoResults.tsx`         | Added `onShowAll` prop and "Show all results" button shown during retry cooldown |
| `frontend/app/(tabs)/index.tsx`             | Passes `onShowAll` when a filter is active                                       |
| `frontend/app/(tabs)/schedule.tsx`          | Passes `onShowAll` when a specific team is selected                              |
| `frontend/utils/utils.tsx`                  | Added `showAllResults` translation key to all 11 languages                       |
| `frontend/docs/components/NoResults.tsx.md` | Updated documentation                                                            |

---

## Feature: Data synchronization between localStorage and Firestore

### Overview

Implemented a centralized sync service (`frontend/utils/syncService.ts`) that handles all data synchronization between localStorage and Firebase Firestore, with a React hook wrapper (`frontend/hooks/useSync.ts`).

### Behavior

| Scenario                            | Behavior                                                                 |
| ----------------------------------- | ------------------------------------------------------------------------ |
| **Guest mode** (unauthenticated)    | All data read/written to localStorage only. No Firestore calls.          |
| **Login — Firestore has data**      | Firestore takes priority. Overwrites localStorage and updates app state. |
| **Login — no Firestore data**       | Current localStorage data is pushed to Firestore for this user.          |
| **Login — Firestore error/offline** | Falls back seamlessly to localStorage without blocking the user.         |
| **Authenticated writes**            | Every local change is replicated to Firestore with 800ms debounce.       |
| **Firestore write failure**         | Error is logged and swallowed; app continues on localStorage.            |
| **Logout / user switch**            | Pending debounced writes are flushed immediately via `flushSync()`.      |

### Key implementation details

- **Timeout guard** — all Firestore operations wrapped in `executeFirestoreWithTimeout` (10s default) using `Promise.race`.
- **Debounce** — `syncToFirestore()` merges rapid successive writes into a single Firestore call after 800ms of inactivity.
- **Module-level state** — debounce timer and pending data survive component unmounts.
- **`hasFirestoreData()`** — treats empty/profile-only documents as "no data" so local data is pushed instead of overwritten.
- **`flushSync()`** — called on logout (`connection.tsx`) and user switch (`_layout.tsx`) to avoid losing pending changes.

### Modified files

| File                                 | Change                                                                                            |
| ------------------------------------ | ------------------------------------------------------------------------------------------------- |
| `frontend/utils/syncService.ts`      | Central sync service (read/write local, pull/push Firestore, debounced writes, timeout, fallback) |
| `frontend/utils/syncService.test.ts` | 23 unit tests covering all scenarios including offline/error states                               |
| `frontend/hooks/useSync.ts`          | React hook wrapper exposing `syncData`, `syncOnLogin`, `flushSync`                                |
| `frontend/app/(tabs)/connection.tsx` | Added `flushSync()` before `signOut()` on logout                                                  |
| `frontend/app/(tabs)/_layout.tsx`    | Added `flushSync()` on user switch before starting new user's sync                                |
| `frontend/docs/syncService.ts.md`    | New documentation for syncService                                                                 |
| `frontend/docs/useSync.ts.md`        | New documentation for useSync hook                                                                |

---

## Problem: Opponent (VS) filter not recalculated when filtering by month

### Symptom

When filtering by month in the Schedule tab, the opponent (VS) filter was not recalculated. The opponent list remained empty or stale.

### Root cause

- `monthFilter` state contains values like `"January 2026"` (month + year format).
- The `uniqueTeamsFromGames` useMemo in `schedule.tsx` only extracted the month name (`"January"`) without the year.
- `monthFilter.includes(month)` always returned `false`, so every day was skipped via `continue`, resulting in an empty opponent list.

### Solution

Modified file: `frontend/app/(tabs)/schedule.tsx`

Updated the month comparison to build the full month key matching the `monthFilter` format:

```typescript
if (monthFilter.length > 0) {
  const year = new Date(day).getFullYear();
  const month = new Date(day).toLocaleString("default", { month: "long" });
  const monthKey = `${month} ${year}`;
  if (!monthFilter.includes(monthKey)) continue;
}
```

Also changed `showTeamFilter` from `> 1` to `> 0` so the filter shows even with a single opponent.

---

## Problem: Firestore data was not overriding local data on sta rtup

### Symptom

When a logged-in user opened the app, local cache data was used for the first render, then Firestore data would apply afterwards. This caused a flicker where the user saw old preferences before they were replaced by Firestore data.

### Root cause

- `_layout.tsx` had an `onSnapshot` Firestore listener that wrote to the local cache via `applyFirestoreData()`.
- Child screens (`schedule.tsx`, `index.tsx`, `calendar.tsx`) initialized their state from the local cache **in the same render cycle** as mounting.
- The Firestore listener runs **asynchronously**: `applyFirestoreData` writes to the cache after the children's first render.
- Result: children read the cache before it was overwritten by Firestore.

### Solution: `firestoreReady` in AuthContext

Modified files:

- `frontend/context/AuthContext.tsx`
- `frontend/app/(tabs)/_layout.tsx`
- `frontend/app/(tabs)/schedule.tsx`
- `frontend/app/(tabs)/index.tsx`
- `frontend/app/(tabs)/calendar.tsx`

#### `AuthContext.tsx`

Added two new values to the context:

- `firestoreReady: boolean` — `false` until Firestore sync is complete
- `setFirestoreReady: (ready: boolean) => void` — setter to let `_layout.tsx` signal sync completion

#### `_layout.tsx`

- **When `user === null`** (not logged in): `setFirestoreReady(true)` immediately. Nothing to sync.
- **When `user` exists** (logged in): the `onSnapshot` listener calls `setFirestoreReady(true)`:
  - After the **first successful snapshot** (even if the Firestore document doesn't exist yet)
  - **On error** too, so the app can still work with local data

```typescript
useEffect(() => {
  if (!user) {
    setFirestoreReady(true);
    return;
  }
  const unsubscribe = onSnapshot(
    doc(db, "users", user.uid),
    (docSnap) => {
      if (docSnap.exists()) {
        applyFirestoreData(data); // overwrites local cache
      }
      setFirestoreReady(true); // ✅ sync complete
    },
    (err) => {
      console.error(err);
      setFirestoreReady(true); // ✅ even on error
    },
  );
  return () => unsubscribe();
}, [user]);
```

#### Child screens (`schedule.tsx`, `index.tsx`, `calendar.tsx`)

Each screen that initializes data from the local cache must wait for `firestoreReady`:

```typescript
const { user, firestoreReady } = useAuth();

useEffect(() => {
  if (!firestoreReady) return; // ⏳ wait for Firestore sync
  // ← cache has already been overwritten by Firestore if user is logged in
  initializeFromCache();
}, [firestoreReady]);
```

### Operation order (logged in)

1. `useAuth()` → `firestoreReady = false`
2. Screens mount but their `useEffect` doesn't run (guarded by `firestoreReady`)
3. `_layout.tsx` starts `onSnapshot` Firestore listener
4. Firestore responds → `applyFirestoreData()` overwrites local cache
5. `setFirestoreReady(true)`
6. Children's `useEffect` fires → reads cache → gets Firestore data

---

## Problem: Color flickering (`useFavoriteColor`)

### Symptom

On every tab switch, the color briefly flashed to the default value (`#000` or `#3b82f6`) before showing the favorite team's color.

### Root cause

- `useFavoriteColor` initialized with `useState(defaultColor)` then recalculated in `useEffect`.
- On tab switch, the component unmounts/remounts → state resets → flash of default color.

### Solution: Module-level cache + `firestoreReady` wait

Modified file: `frontend/hooks/useFavoriteColor.ts`

#### Module-level cache (`cachedColors`)

```typescript
let cachedColors: { backgroundColor: string; textColor: string } | null = null;
```

The variable is declared **outside the hook** (at module level). All hook instances share the same reference. Once computed, the color persists even if the component unmounts.

#### Synchronous initialization with cache

```typescript
const [colors, setColors] = useState(() => {
  if (!cachedColors) {
    cachedColors = computeFavoriteColor(theme, defaultColor);
  }
  return cachedColors;
});
```

- `computeFavoriteColor` reads `getCache('favoriteTeams')` synchronously.
- The result is stored in `cachedColors`.
- Subsequent instances (tab switch) immediately get the last computed color with no flash.

#### Update after Firestore sync

```typescript
useEffect(() => {
  if (firestoreReady) {
    updateColor(); // recompute from cache (now overwritten by Firestore)
  }
}, [firestoreReady, updateColor]);
```

When `firestoreReady` becomes `true`, the color is recomputed. If the cache hasn't changed (user not logged in, or same favorites), `setColors` receives the same value → React doesn't re-render.

#### Event listener

```typescript
useEffect(() => {
  window.addEventListener("favoritesUpdated", updateColor);
  return () => window.removeEventListener("favoritesUpdated", updateColor);
}, [updateColor]);
```

### Final behavior

| Scenario                   | Flash? | Why                                                                                                   |
| -------------------------- | ------ | ----------------------------------------------------------------------------------------------------- |
| First load (logged in)     | No     | `useState` reads cache, then `firestoreReady` triggers a silent update (same value if already synced) |
| First load (not logged in) | No     | `firestoreReady = true` immediately, synchronous computation from cache                               |
| Tab switch                 | No     | `cachedColors` module-level already populated                                                         |
| Add/remove a favorite      | No     | `favoritesUpdated` event → clean update                                                               |

---

## Feature: Animated filter label on accordion toggle

### Overview

The `FilterAccordion` label (including the dynamic filter value after the colon) now plays a subtle **fade-in + slide-down** CSS animation whenever the accordion is opened or closed. This makes the appearance/disappearance of the filter text feel smooth instead of abrupt.

### Implementation

Modified file: `frontend/components/FilterAccordion.tsx`

- Wrapped the `label` in a `<span>` with `key={String(expanded)}` so React re-mounts the span on every expand/collapse, replaying the animation.
- Added a `@keyframes filterLabelIn` animation: `opacity: 0 → 1` and `translateY(-4px) → 0`, with a `0.25s ease-out` duration.
- Applied only on mobile (accordion mode); desktop is unaffected.

### Modified files

| File                                      | Change type                       |
| ----------------------------------------- | --------------------------------- |
| `frontend/components/FilterAccordion.tsx` | Animated label on expand/collapse |

---

## Feature: Date span only visible when accordion is closed

### Overview

On mobile, the date filter accordion's label (the `<span>` containing the formatted date) is now only shown when the accordion is **closed**. When the accordion is open, only the plain "Date" label is displayed. On desktop (no accordion), the span is never shown.

### Implementation

Modified file: `frontend/app/(tabs)/index.tsx`

- Added state `dateAccordionExpanded` (default `false`).
- Passed `onExpandedChange={setDateAccordionExpanded}` to the date `FilterAccordion`.
- The `label` prop now renders the `<span>` with the date only when `isSmallDevice && !dateAccordionExpanded`; otherwise it renders the plain translated "Date" label.

### Modified files

| File                            | Change type                       |
| ------------------------------- | --------------------------------- |
| `frontend/app/(tabs)/index.tsx` | Conditional date span + new state |

---

## Dynamic filter label for Calendar filters

The Calendar tab's accordions now also show the selected filters in their labels when the accordion is **closed**:

- **Teams**: lists selected teams by their **short name** (`abbrev`) joined by commas (e.g. `NJD, CHC, DEN, SEA`). Hidden teams are excluded.
- **Date range**: shows the selected period as `start - end` (e.g. `Aug 22, 2026 - Sep 5, 2026`).

Long text is truncated with ellipses via CSS `text-overflow: ellipsis`.

Modified file: `frontend/app/(tabs)/calendar.tsx`

---

## Feature: Dynamic league accordion label

### Overview

The league filter accordion's label now dynamically reflects the current filter state, but only when the accordion is closed:

- If a **team** is selected, the label shows `"Filter by league / team : <LEAGUE> / <team short name>"` (e.g. `MLB / CHC`).
- If a **specific league** is selected (not `ALL`, `FAVORITES`, or `BOOKMARKS`), the label shows `"Filter by league / team : <league name>"`.
- Otherwise, the default translated label ("League / Team" on mobile, "League" on desktop) is shown.

### Implementation

Modified file: `frontend/app/(tabs)/index.tsx`

- Added state `leagueAccordionExpanded` (default `false`).
- Passed `onExpandedChange={setLeagueAccordionExpanded}` to the league `FilterAccordion`.
- Added `leagueAccordionLabel` useMemo that:
  1. Only shows the dynamic label when `!leagueAccordionExpanded`.
  2. Checks `teamSelectedId` first — if a team is selected, finds it in `teamsOfTheDay` and returns `{ prefix, value: "<league> / <abbrev>" }` using `translateFilterLabel('league_team')` as the prefix.
  3. Otherwise, if `activeFilter` is a specific league, returns `{ prefix, value: "<league>" }`.
  4. Falls back to the translated default label.
- The value is rendered with the same styling as the date filter: `<span>{prefix} : <i><b>{value}</b></i></span>`.
- The league `FilterAccordion` now uses `leagueAccordionLabel` as its `label` prop.
- The same pattern is applied to `schedule.tsx` for the team/league and date/month accordions.

### Modified files

| File                               | Change type                               |
| ---------------------------------- | ----------------------------------------- |
| `frontend/app/(tabs)/index.tsx`    | Dynamic league/team label                 |
| `frontend/app/(tabs)/schedule.tsx` | Dynamic team/league + date/month labels   |
| `frontend/utils/utils.tsx`         | Exported `getFilterAccordionLabel` helper |

---

## Summary of modified files

| File                                 | Change type                                         |
| ------------------------------------ | --------------------------------------------------- |
| `frontend/context/AuthContext.tsx`   | Added `firestoreReady` + `setFirestoreReady`        |
| `frontend/app/(tabs)/_layout.tsx`    | Call `setFirestoreReady(true)` after Firestore sync |
| `frontend/app/(tabs)/schedule.tsx`   | Wait for `firestoreReady` before initialization     |
| `frontend/app/(tabs)/index.tsx`      | Wait for `firestoreReady` before initialization     |
| `frontend/app/(tabs)/calendar.tsx`   | Wait for `firestoreReady` before initialization     |
| `frontend/hooks/useFavoriteColor.ts` | Module-level cache + `firestoreReady` wait          |
| `frontend/app/(tabs)/schedule.tsx`   | Fixed month filter opponent recalculation           |
