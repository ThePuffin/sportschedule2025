# File: `frontend/utils/fetchData.ts`

## Purpose

The **fetchData** utility provides all API fetching functions with caching, compression, and retry logic. It handles teams, games, leagues, live scores, and date ranges.

## Key Features

- **Compressed caching** — data is compressed with `fflate` before storing in localStorage/sessionStorage
- **Cache validation** — checks timestamps to determine if cache is still valid
- **Fetch timeout** — aborts requests after a configurable timeout
- **Retry logic** — retries after 10s if cache is invalid
- **Team games cache** — short-TTL cache (6 minutes) for team schedules
- **Session storage** — used for hourly game data (short-lived) and for the full team catalog (24 h TTL, key `teams_session`)

## Cache Helpers

### `saveCache(cacheKey, data, storage?)`

Compresses data with `fflate.compressSync` and stores it with a timestamp:

```typescript
storage.setItem(cacheKey, storableString);
storage.setItem(`${cacheKey}_timestamp`, Date.now().toString());
```

### `getCache(cacheKey, storage?)`

Reads and decompresses cached data. Returns `null` if missing or corrupted (clears corrupted cache).

### `isCacheValid(cacheKey, maxDuration, storage?)`

Checks if cache is still valid based on timestamp and max duration in hours.

### `fetchWithTimeout(url, timeoutMs, options?, signal?)`

Wraps `fetch` with an `AbortController` timeout. Accepts an optional external
`AbortSignal`: when it aborts, the underlying `fetch` is aborted immediately
without falling back to cache or retrying.

### `fetchWithCacheStrategy(url, cacheKey, emptyValue, customGetCache?, customSaveCache?, retryTimeout?, storage?, signal?)`

Core fetch strategy:

1. Try fetching from API (5s timeout)
2. On success: save to cache, return data
3. On failure: check cache (custom or standard)
4. If cache valid: return cached data
5. If cache invalid: wait 10s, retry with `retryTimeout`
6. If retry fails: return `emptyValue`

When `signal` aborts, the error propagates immediately (no cache fallback, no
retry) so the caller can ignore a stale response from a superseded request.

All game-fetching helpers (`fetchRemainingGamesByTeam`, `fetchResultsByTeam`,
`fetchResultsByLeague`, `fetchRemainingGamesByLeague`, `smallFetchRemainingGamesByLeague`)
accept an optional `signal?: AbortSignal` as their last parameter and forward it to
`fetchWithCacheStrategy`.

## API Functions

### `fetchGamesByHour(date, limit?, skip?, signal?)`

Fetches games for a specific date, grouped by hour. Uses sessionStorage with 2-minute TTL. Includes `leagues` param from `leaguesSelected` cache. Accepts an optional `AbortSignal` to cancel the request.

### `fetchGamesByLeagueDay(date, limit?, skip?, signal?)`

Fetches games for a specific date, **grouped by league** (`GET /games/league-day/:gameDate`), used by the day view for **past dates**. Returns `LeagueDayGroup[]` (the `groups` array of the response), one entry per league in alphabetical order (games oldest-to-newest within each group). The route takes no `favoriteTeams` param at all (support removed from the API): favorite games are filtered **client-side** by the star FAVORITES chip of the day view, inside each league group.

- Query params: `leagues` (from the `leaguesSelected` cache, `+`-joined), `maxResults`, `skip`
- sessionStorage cache (2-minute TTL) keyed on the date **and** all params
- Returns `[]` when the request fails and no cache is available (the strategy caches the raw `{ groups }` object, which the helper unwraps)

### `fetchLeagues(setLeaguesAvailable)`

Fetches available leagues using a stale-while-revalidate strategy:

- The cached value is returned immediately for up to **72 h** (no network call at all).
- If the cached value is older than **6 h**, a background refresh is triggered
  so the list stays in sync (e.g. after a timezone change) — the UI is never
  blocked, the cached value is returned right away and the cache is updated
  once the background fetch settles.
- If the cache is missing or older than 72 h, the call fetches synchronously
  and waits for the response.

### `fetchTeams()`

Returns the full team catalog, optimized for cold start:

1. **Session storage (< 24 h)** — returns immediately, no network.
2. **`Teams.tsx` fallback** — on a totally cold start (no session cache), returns the static `TeamsEnum` list instantly so the user never waits on the network. `Teams.tsx` is generated backend-side and only contains teams that actually play: at least **10 active games** for regular leagues, or **1 active game** for Olympic teams (`OLYMPICS-*` ids), so country delegations are never empty.
3. **Background API refresh** — `GET /teams?minGames=10` (regular teams) and `GET /teams?minGames=1` (Olympic teams) run in the background, the results are merged, the session-storage copy is replaced, and a `teamsSessionUpdated` window event is dispatched so already-mounted screens can re-render with real metadata (logos, colors, …).

The result is also written to `localStorage` under key `teams` (via callers such as `_layout.tsx`) for compatibility with code paths that read the local cache directly.

**Keep using this one for anything read-only** — opponent names/logos/colors, resolving a stored selection, enriching a game. It is the full catalog on purpose.

### `fetchSelectableTeams()` / `restrictToSelectableTeams()`

`fetchSelectableTeams()` fetches the teams a user is allowed to **pick**, from
`GET /teams?minGames=<selectableMinGames>` (`frontend/constants/Constants.js`, currently `4` = "more
than 3 games"). The backend only returns teams having at least that many **regular-season or playoff**
games — preseason games are excluded, so a franchise that only plays exhibitions never becomes
selectable. Teams marked `isActive: false` (historical/retired franchises, e.g. a relocated team)
are excluded too, so a defunct team can never be picked. Cached for 24 h under its own key
(`teams_selectable_v3`, versioned so any change to the selection rules — threshold or active-only —
invalidates previously stored lists).

Used by the three selection surfaces: the global favorites (`FavModal`), the Calendar team picker
(`calendar.tsx`) and the main team filter of the Schedule screen (`schedule.tsx`).

`restrictToSelectableTeams(teams, selectableTeams, keepIds)` narrows a roster a screen already
holds, and **always keeps the ids in `keepIds`** (the current selection / existing favorites), so an
off-season favorite stays visible and removable instead of rendering as a blank row. It returns the
roster untouched when the selectable list is empty (request failed / not loaded yet): a failed fetch
must never lock the user out of every selector.

- Opponents are deliberately **not** restricted: a game always displays both of its teams, whoever
  they are. On the Schedule screen `teamsForSelector` stays the full roster for that reason, and only
  the two selection surfaces use the narrowed list.

### Olympic team identity helpers

- `getOlympicTeamGroupKey(teamId)` returns `OLYMPICS-{GENDER}-{COUNTRY}` for an Olympic team id, or `null` otherwise. It accepts both the sport-specific backend canonical ids (`OLYMPICS-HOCKEY-{GENDER}-{COUNTRY}`, `OLYMPICS-BASKETBALL-{GENDER}-{COUNTRY}`) and the unified display ids returned by `GET /teams` and `Teams.tsx` (`OLYMPICS-{GENDER}-{COUNTRY}`).
- `getOlympicTeamIds(teamId)` maps a hockey or basketball Olympic team id to both sport-specific ids for the same country and gender. Non-Olympic ids are returned unchanged as a one-element array. Passing a unified id still yields both sport-specific ids (needed for match requests).
- `groupOlympicTeams(teams)` keeps one selector entry per Olympic country/gender while preserving separate men's and women's entries. The displayed label remains the country name only; grouping is stable if an already-grouped list is processed again.
- `getCanonicalTeamId(teamId, teams)` resolves an old sport-specific selection to the visible representative from the team list.
- `getTeamIdentityKey(teamId)` and `teamsMatchSelection(teamId, selectedTeamId)` compare Olympic hockey and basketball entries as the same country/gender; other leagues remain exact-id matches. Both now also treat unified ids (`OLYMPICS-{GENDER}-{COUNTRY}`) as matching their own gender/country group.
- `getTeamLeagueFromId(uniqueId)` derives the league value carried by a team id: `OLYMPICS-HOCKEY/BASKETBALL-(MEN|WOMEN)-PAYS` → `OLYMPICS-MEN` / `OLYMPICS-WOMEN` (matching the league selector chips); any other id keeps its first segment (`NHL-BOS` → `NHL`). `teamsEnumToTeamArray()` now uses it for the `league` field instead of the raw first segment, so Olympic entries carry `OLYMPICS-MEN` / `OLYMPICS-WOMEN` rather than `OLYMPICS` (which matched no selector chip).

### `fetchRemainingGamesByTeam(teamSelected, startDate?)`

Fetches remaining games for a team. Olympic country selections send both matching hockey and basketball ids in the team route parameter, so the result does not depend on the backend deployment having Olympic-id expansion enabled. The cache key uses the full selected id set, preventing reuse of older single-sport cache entries. Uses the team games cache (6-minute TTL). If `startDate` is provided, skips cache.

### `fetchResultsByTeam(teamSelected, startDate?)`

Fetches past results for a team. Olympic country selections send both matching hockey and basketball ids in the team route parameter, including both sports for the selected country/gender.

### `fetchRecentFormGames(teamSelected, before?, limit = 5)`

Fetches the last finished games of a team for the modal's form dots, from
`GET /games/team/:teamSelected/form`. Used by `GameModal` instead of `fetchResultsByTeam`, because the
`/results` endpoint filters on `teamSelectedId` — an id only stored on **one** side of a deduplicated
game, so it returned an incomplete history for the opponent.

- `before` is only passed for a game already played (that game's own ISO start); it becomes the strict
  `startTimeUTC < before` bound. It is left `undefined` for an upcoming game, so the backend returns
  the team's most recent played games. Omitting it also keeps the URL — hence the cache key — stable
  across opens, whereas a `now` bound carries milliseconds and would make every request unique.
- An unparsable `before` is treated as no bound.
- **Own cache layer** with a stable key `recent_form_v2_<team>_<limit>_<before|latest>`: a past game's row
  is immutable, so it is kept for **24 h**; an upcoming game's row still gains results, so it is
  re-checked every **5 min**. An empty row is never cached, so a team without history is not stuck
  blank once its first result lands. (`fetchWithCacheStrategy` is called with `cacheKey: null`: it only
  provides the fetch + retry, not this cache.) The `v2` suffix is a cache version: it was bumped when
  the backend started collapsing the double-stored copies of a match, so the 24 h entries written with
  the duplicates are not served anymore — bumping it is the way to invalidate this cache from the
  server side.

### `fetchResultsByLeague(league, startDate?, maxResults?, signal?)`

Fetches past results for a league. Accepts an optional `AbortSignal`.

### `fetchResultsByTeam(teamSelected, startDate?, signal?)`

Fetches past results for a team. Accepts an optional `AbortSignal`.

### `fetchRemainingGamesByTeam(teamSelected, startDate?, signal?)`

Fetches the remaining games of a team. Accepts an optional `AbortSignal`.

### `fetchRemainingGamesByLeague(league, limit?, skip?, startDate?, isHome?, signal?)`

Fetches remaining games for a league with optional pagination and home-only filter. Accepts an optional `AbortSignal`.

### `smallFetchRemainingGamesByLeague(league, signal?)`

Fetches a small batch (50 games, home only) for a league — used for quick initial load.
Accepts an optional `AbortSignal` to cancel the request when the user navigates away
or changes parameters.

### `refreshGamesLeague(league)`

Triggers a backend refresh for a league's games (POST).

### `refreshTeams(endpoint)`

Triggers a backend refresh for teams (POST).

### `fetchGames(date, signal?)`

Fetches games for a specific date (no cache). Accepts an optional `AbortSignal` to
cancel the request when the user navigates away or changes parameters.

### `fetchBookmarkedMatch(match)`

Fetches the current match record from `GET /games/:uniqueId`, then merges its current start time,
status, scores, team names, venue, and league onto the locally bookmarked match. This lets native
calendar reconciliation reflect reschedules and final scores while retaining frontend-only
presentation fields from the saved game object. The caller handles a failed refresh using the
cached match and surfaces the failure.

### `fetchLiveScores(gameIds, signal?)`

Fetches live scores for a batch of game IDs (POST, 15s timeout). Accepts an optional
`AbortSignal` to cancel the request when the user navigates away or changes parameters.

### `fetchDateRangeFromApi(leagues?, force?, signal?)`

Fetches min/max date limits from `GET /games/dates/range`. An optional `leagues?`
array is sent as the `leagues` query param (joined with `+`) and scopes the 24h
cache key (`date_range_limits_<LEAGUES>`). Passing `force = true` bypasses the
24h cache and always hits the API. Accepts an optional `AbortSignal` to cancel the
request when the user navigates away or changes parameters.

### `fetchClosestDates({ league?, teamSelectedId?, date? }, signal?)`

Calls `GET /games/dates/closest` with `leagues` and/or `teamSelectedIds` query params.
Returns `{ previousDate, nextDate }` (nullable). No cache — used when the Schedule
screen has no upcoming games to decide whether to offer the "Enable history" button.
Accepts an optional `AbortSignal` to cancel the request when the user navigates away
or changes parameters.

## Team Games Cache

```typescript
const TEAM_GAMES_CACHE_TTL_HOURS = 0.1; // 6 minutes
```

- Stored under key `games_team_map`
- Pruned on load and save (entries older than TTL are removed)
- Used by `fetchRemainingGamesByTeam` to avoid repeated API calls
