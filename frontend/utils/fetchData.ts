import { selectableMinGames } from "@/constants/Constants";
import { TeamsEnum } from "@/constants/Teams";
import {
  FilterGames,
  GameFormatted,
  LeagueDayGroup,
  Team,
} from "@/utils/types";
import * as fflate from "fflate";

const EXPO_PUBLIC_API_BASE_URL =
  process.env.EXPO_PUBLIC_API_BASE_URL ??
  "https://sportschedule2025backend.onrender.com";

type TeamGamesCacheEntry = {
  data: FilterGames;
  timestamp: number;
};

type TeamGamesCache = Record<string, TeamGamesCacheEntry>;

const TEAM_GAMES_CACHE_KEY = "games_team_map";
const TEAM_GAMES_CACHE_TTL_HOURS = 0.1;
const TEAM_GAMES_CACHE_TTL_MS = TEAM_GAMES_CACHE_TTL_HOURS * 60 * 60 * 1000;

// Session-storage cache for the full team catalog. Populated once at app start
// (first from Teams.tsx for an instant render, then refreshed from the API in
// the background) and valid for 24 h so cold starts never wait on the network.
const SESSION_TEAMS_CACHE_KEY = "teams_session";
const SESSION_TEAMS_TTL_HOURS = 24;

let teamGamesCacheStore: TeamGamesCache | null = null;

const loadTeamGamesCache = (): TeamGamesCache => {
  if (!teamGamesCacheStore) {
    teamGamesCacheStore = getCache<TeamGamesCache>(TEAM_GAMES_CACHE_KEY) ?? {};
    pruneTeamGamesCache(teamGamesCacheStore);
    saveCache(TEAM_GAMES_CACHE_KEY, teamGamesCacheStore);
  }
  return teamGamesCacheStore;
};

const persistTeamGamesCache = (cache: TeamGamesCache): void => {
  teamGamesCacheStore = cache;
  pruneTeamGamesCache(teamGamesCacheStore);
  saveCache(TEAM_GAMES_CACHE_KEY, teamGamesCacheStore);
};

const pruneTeamGamesCache = (cache: TeamGamesCache): void => {
  const now = Date.now();
  for (const teamId of Object.keys(cache)) {
    if (now - cache[teamId].timestamp >= TEAM_GAMES_CACHE_TTL_MS) {
      delete cache[teamId];
    }
  }
};

/**
 * Converts the static `TeamsEnum` constant (uniqueId -> label) into a `Team[]`
 * so the app can render an exhaustive team list instantly on cold start,
 * without waiting for the network. Fields not present in the constant get
 * sensible defaults; the API refresh later fills in the real metadata.
 */
export const teamsEnumToTeamArray = (): Team[] => {
  return Object.entries(TeamsEnum).map(([uniqueId, label]) => ({
    uniqueId,
    id: uniqueId,
    label,
    league: getTeamLeagueFromId(uniqueId),
    teamLogo: "",
    teamLogoDark: "",
    teamCommonName: "",
    abbrev: "",
    color: "",
    backgroundColor: "",
    updateDate: "",
  }));
};

/**
 * Returns true when the session-storage team cache is still fresh (< 24 h).
 */
const isSessionCacheValid = (
  maxDurationHours: number = SESSION_TEAMS_TTL_HOURS,
): boolean => {
  const timestamp = sessionStorage.getItem(
    `${SESSION_TEAMS_CACHE_KEY}_timestamp`,
  );
  if (!timestamp) return false;
  const cached = Number.parseInt(timestamp, 10);
  const now = Date.now();
  const ttlMs = maxDurationHours * 60 * 60 * 1000;
  return now - cached < ttlMs;
};

/**
 * Writes a team array to session storage with compression and a timestamp,
 * mirroring `saveCache()` but targeting sessionStorage.
 */
const saveSessionCache = (data: unknown): void => {
  const jsonString = JSON.stringify(data);
  const compressed = fflate.compressSync(fflate.strToU8(jsonString));
  const storableString = fflate.strFromU8(compressed, true);
  sessionStorage.setItem(SESSION_TEAMS_CACHE_KEY, storableString);
  sessionStorage.setItem(
    `${SESSION_TEAMS_CACHE_KEY}_timestamp`,
    Date.now().toString(),
  );
};

/**
 * Reads and decompresses the team array from session storage.
 */
const getSessionCache = <T>(): T | null => {
  const storableString = sessionStorage.getItem(SESSION_TEAMS_CACHE_KEY);
  if (!storableString) return null;
  try {
    const compressed = fflate.strToU8(storableString, true);
    const decompressed = fflate.decompressSync(compressed);
    const jsonString = fflate.strFromU8(decompressed);
    return JSON.parse(jsonString) as T;
  } catch (e) {
    console.error(
      `Failed to parse or decompress session cache for ${SESSION_TEAMS_CACHE_KEY}`,
      e,
    );
    sessionStorage.removeItem(SESSION_TEAMS_CACHE_KEY);
    sessionStorage.removeItem(`${SESSION_TEAMS_CACHE_KEY}_timestamp`);
    return null;
  }
};

const isTeamGamesEntryFresh = (
  entry?: TeamGamesCacheEntry,
): entry is TeamGamesCacheEntry => {
  if (!entry) return false;
  return Date.now() - entry.timestamp < TEAM_GAMES_CACHE_TTL_MS;
};

// Helper to check if cache is still valid (less than 1 hours old or defined maxDuration)
const isCacheValid = (
  cacheKey: string,
  maxDuration: number = 1,
  storage: Storage = localStorage,
): boolean => {
  const timestamp = storage.getItem(`${cacheKey}_timestamp`);
  if (!timestamp) return false;
  const cached = Number.parseInt(timestamp, 10);
  const now = Date.now();
  const oneDayMs = maxDuration * 60 * 60 * 1000;
  return now - cached < oneDayMs;
};

// Helper to save data with timestamp and compression
export const saveCache = (
  cacheKey: string,
  data: unknown,
  storage: Storage = localStorage,
): void => {
  const jsonString = JSON.stringify(data);
  const compressed = fflate.compressSync(fflate.strToU8(jsonString));
  // Use strFromU8 with true to create a binary string for localStorage
  const storableString = fflate.strFromU8(compressed, true);
  storage.setItem(cacheKey, storableString);
  storage.setItem(`${cacheKey}_timestamp`, Date.now().toString());
};

// Helper to get cached and decompressed data
export const getCache = <T>(
  cacheKey: string,
  storage: Storage = localStorage,
): T | null => {
  const storableString = storage.getItem(cacheKey);
  if (!storableString) return null;
  try {
    // Use strToU8 with true to convert binary string back to Uint8Array
    const compressed = fflate.strToU8(storableString, true);
    const decompressed = fflate.decompressSync(compressed);
    const jsonString = fflate.strFromU8(decompressed);
    return JSON.parse(jsonString) as T;
  } catch (e) {
    console.error(`Failed to parse or decompress cache for ${cacheKey}`, e);
    // Clear corrupted cache
    storage.removeItem(cacheKey);
    storage.removeItem(`${cacheKey}_timestamp`);
    return null;
  }
};

const isCacheContentValid = (data: unknown): boolean => {
  if (data === null || data === undefined) return false;
  if (Array.isArray(data)) return data.length > 0;
  if (typeof data === "object") return Object.keys(data).length > 0;
  return true;
};

/**
 * Returns the Olympic grouping key `OLYMPICS-{GENDER}-{COUNTRY}` for an
 * Olympic team id, or `null` for non-Olympic teams.
 *
 * Accepts both formats:
 *  - sport-specific (backend canonical ids):
 *    `OLYMPICS-HOCKEY-MEN-FRA` / `OLYMPICS-BASKETBALL-MEN-FRA`
 *  - unified display ids (returned by `GET /teams` and `Teams.tsx`):
 *    `OLYMPICS-MEN-FRA` / `OLYMPICS-WOMEN-USA`
 *
 * Non-Olympic ids return `null`.
 */
export const getOlympicTeamGroupKey = (teamId: string): string | null => {
  const match =
    teamId.toUpperCase().match(/^OLYMPICS-(?:HOCKEY|BASKETBALL)-(MEN|WOMEN)-(.+)$/) ??
    teamId.toUpperCase().match(/^OLYMPICS-(MEN|WOMEN)-(.+)$/);
  return match ? `OLYMPICS-${match[1]}-${match[2]}` : null;
};

export const getOlympicTeamIds = (teamId: string): string[] => {
  const groupKey = getOlympicTeamGroupKey(teamId);
  if (!groupKey) return [teamId];

  const match = groupKey.match(/^OLYMPICS-(MEN|WOMEN)-(.+)$/);
  if (!match) return [teamId];
  const [, gender, country] = match;
  return [`OLYMPICS-HOCKEY-${gender}-${country}`, `OLYMPICS-BASKETBALL-${gender}-${country}`];
};

export const getTeamIdentityKey = (teamId: string): string => getOlympicTeamGroupKey(teamId) ?? teamId;

/**
 * Derive the league value carried by a team id.
 *
 * Olympic ids are sport-specific (`OLYMPICS-HOCKEY-MEN-FRA`,
 * `OLYMPICS-BASKETBALL-MEN-FRA`) but the league selector exposes one chip per
 * gender (`OLYMPICS-MEN`, `OLYMPICS-WOMEN`). This helper collapses both sport
 * variants to their gender-level league so they match the chips, while any
 * other id keeps its first segment (`NHL-BOS` → `NHL`, `MLB-ARI` → `MLB`).
 */
export const getTeamLeagueFromId = (uniqueId: string): string => {
  const groupKey = getOlympicTeamGroupKey(uniqueId);
  if (groupKey) {
    const match = groupKey.match(/^OLYMPICS-(MEN|WOMEN)-/);
    return match ? `OLYMPICS-${match[1]}` : uniqueId.split("-")[0] ?? "";
  }
  return uniqueId.split("-")[0] ?? "";
};

export const teamsMatchSelection = (teamId: string, selectedTeamId: string): boolean =>
  getTeamIdentityKey(teamId) === getTeamIdentityKey(selectedTeamId);

export const groupOlympicTeams = (teams: Team[]): Team[] => {
  const representatives = new Map<string, Team>();
  teams.forEach((team) => {
    const groupKey = getOlympicTeamGroupKey(team.uniqueId);
    if (!groupKey) return;
    const existing = representatives.get(groupKey);
    if (!existing || team.uniqueId.localeCompare(existing.uniqueId) < 0) {
      representatives.set(groupKey, team);
    }
  });

  return teams.filter((team) => {
    const groupKey = getOlympicTeamGroupKey(team.uniqueId);
    return !groupKey || representatives.get(groupKey)?.uniqueId === team.uniqueId;
  }).map((team) => {
    if (!getOlympicTeamGroupKey(team.uniqueId)) return team;
    const countryLabel = team.label.replace(/\s+\(Hockey \+ Basketball\)$/, "");
    return { ...team, label: countryLabel };
  });
};

export const getCanonicalTeamId = (teamId: string, teams: Team[]): string => {
  const groupKey = getOlympicTeamGroupKey(teamId);
  if (!groupKey) return teamId;
  return (
    groupOlympicTeams(teams).find((team) => getOlympicTeamGroupKey(team.uniqueId) === groupKey)?.uniqueId ??
    teamId
  );
};

// Helper to add timeout to fetch (accepts RequestInit options)
const fetchWithTimeout = (
  url: string,
  timeoutMs: number = 6000,
  options: RequestInit = {},
  signal?: AbortSignal,
) => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  let externalAbortListener: (() => void) | null = null;
  if (signal) {
    if (signal.aborted) {
      controller.abort();
    } else {
      externalAbortListener = () => controller.abort();
      signal.addEventListener('abort', externalAbortListener);
    }
  }

  const mergedOptions: RequestInit = { ...options, signal: controller.signal };

  const removeListener = () => {
    if (externalAbortListener && signal) {
      signal.removeEventListener('abort', externalAbortListener);
    }
  };

  return fetch(url, mergedOptions)
    .then((res) => {
      clearTimeout(timeout);
      removeListener();
      return res;
    })
    .catch((error) => {
      clearTimeout(timeout);
      removeListener();
      throw error;
    });
};

const fetchWithCacheStrategy = async <T>(
  url: string,
  cacheKey: string | null,
  emptyValue: T,
  customGetCache?: () => T | null,
  customSaveCache?: (data: T) => void,
  retryTimeout: number = 10000,
  storage: Storage = localStorage,
  signal?: AbortSignal,
): Promise<T> => {
  try {
    const res = await fetchWithTimeout(url, 5000, {}, signal);
    const data = (await res.json()) as T;
    if (cacheKey) saveCache(cacheKey, data, storage);
    if (customSaveCache) customSaveCache(data);
    return data;
  } catch (error) {
    // If the caller aborted the request, do not fall back to cache or retry:
    // propagate the abort so the UI can ignore the stale response.
    if (signal?.aborted) throw error;

    console.warn(`Fetch failed for ${url} (5s). Checking cache...`);

    let cached: T | null = null;
    if (customGetCache) {
      cached = customGetCache();
    } else if (cacheKey) {
      cached = getCache<T>(cacheKey, storage);
    }

    if (isCacheContentValid(cached)) {
      console.info(`Using cached data for ${url} due to fetch failure.`);
      return cached!;
    }

    console.warn(`Cache invalid for ${url}. Retrying in 10s...`);
    await new Promise((resolve) => setTimeout(resolve, 10000));

    try {
      const res = await fetchWithTimeout(url, retryTimeout, {}, signal);
      const data = (await res.json()) as T;
      if (cacheKey) saveCache(cacheKey, data, storage);
      if (customSaveCache) customSaveCache(data);
      return data;
    } catch (retryError) {
      console.error(`Retry failed for ${url}`, retryError);
      return emptyValue;
    }
  }
};

export const fetchGamesByHour = async (
  date: string,
  limit?: number,
  skip?: number,
  signal?: AbortSignal,
): Promise<{ [key: string]: GameFormatted[] }> => {
  const leaguesSelected = getCache<string[]>("leaguesSelected") || [];
  let cacheKey = `games_hour_${date}`;
  let url = `${EXPO_PUBLIC_API_BASE_URL}/games/hour/${date}`;

  const params = new URLSearchParams();

  if (leaguesSelected?.length > 0) {
    const leaguesParam = leaguesSelected.join("+");
    params.append("leagues", leaguesParam);
    cacheKey += `_${leaguesParam}`;
  }

  if (limit) {
    params.append("maxResults", limit.toString());
    cacheKey += `_limit_${limit}`;
  }
  if (skip) {
    params.append("skip", skip.toString());
    cacheKey += `_skip_${skip}`;
  }

  if (params.toString()) url += `?${params.toString()}`;

  if (isCacheValid(cacheKey, 2 / 60, sessionStorage)) {
    const cached = getCache<{ [key: string]: GameFormatted[] }>(
      cacheKey,
      sessionStorage,
    );
    if (cached) return cached;
  }

  return fetchWithCacheStrategy<{ [key: string]: GameFormatted[] }>(
    url,
    cacheKey,
    {},
    undefined,
    undefined,
    100000,
    sessionStorage,
    signal,
  );
};

export const fetchGamesByLeagueDay = async (
  date: string,
  limit?: number,
  skip?: number,
  signal?: AbortSignal,
): Promise<LeagueDayGroup[]> => {
  const leaguesSelected = getCache<string[]>("leaguesSelected") || [];
  let cacheKey = `games_league_day_${date}`;
  let url = `${EXPO_PUBLIC_API_BASE_URL}/games/league-day/${date}`;

  const params = new URLSearchParams();

  if (leaguesSelected?.length > 0) {
    const leaguesParam = leaguesSelected.join("+");
    params.append("leagues", leaguesParam);
    cacheKey += `_${leaguesParam}`;
  }

  if (limit) {
    params.append("maxResults", limit.toString());
    cacheKey += `_limit_${limit}`;
  }
  if (skip) {
    params.append("skip", skip.toString());
    cacheKey += `_skip_${skip}`;
  }

  if (params.toString()) url += `?${params.toString()}`;

  if (isCacheValid(cacheKey, 2 / 60, sessionStorage)) {
    const cached = getCache<{ groups: LeagueDayGroup[] }>(
      cacheKey,
      sessionStorage,
    );
    if (cached) return cached.groups ?? [];
  }

  const data = await fetchWithCacheStrategy<{ groups: LeagueDayGroup[] }>(
    url,
    cacheKey,
    { groups: [] },
    undefined,
    undefined,
    100000,
    sessionStorage,
    signal,
  );

  return data?.groups ?? [];
};

// Maximum validity of the leagues cache used by the index page. A cached value
// is still returned to the UI within this window (stale-while-revalidate) with
// no network call at all.
const LEAGUES_CACHE_TTL_HOURS = 72;

// If the cached value is older than this, a background refresh is triggered so
// the list stays in sync (e.g. after a timezone change). The UI is never
// blocked: the cached value is returned immediately and the cache is updated
// once the background fetch settles.
const LEAGUES_BACKGROUND_REFRESH_HOURS = 6;

/** Fetches the leagues from the API, updates the cache and notifies the UI.
 *  Used both for foreground fetches (cache expired) and background refreshes
 *  (cache stale but still usable). */
const fetchLeaguesData = async (
  cacheKey: string,
  setLeaguesAvailable: (leagues: string[]) => void,
): Promise<string[]> => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch(`${EXPO_PUBLIC_API_BASE_URL}/teams/leagues`, {
      signal: controller.signal,
    });
    const data = (await res.json()) as string[];
    saveCache(cacheKey, data);
    setLeaguesAvailable(data);
    return data;
  } catch (error) {
    console.warn("Failed to refresh leagues cache", error);
    return [];
  } finally {
    clearTimeout(timeout);
  }
};

export const fetchLeagues = async (
  setLeaguesAvailable: (leagues: string[]) => void,
) => {
  const cacheKey = "leagues";
  const now = Date.now();

  const cached = getCache<string[]>(cacheKey);
  const timestampStr = localStorage.getItem(`${cacheKey}_timestamp`);
  const timestamp = timestampStr ? Number.parseInt(timestampStr, 10) : NaN;
  const ttlMs = LEAGUES_CACHE_TTL_HOURS * 60 * 60 * 1000;
  const isFresh = !Number.isNaN(timestamp) && now - timestamp < ttlMs;

  // Cache hit and still fresh (< 24 h): return immediately without network.
  if (isFresh && cached) {
    console.info("Using cached leagues");
    setLeaguesAvailable(cached);

    // Stale-but-valid: trigger a background refresh if older than 6 h. This
    // does not block the UI — the cached value is returned right away.
    if (!Number.isNaN(timestamp) && now - timestamp > LEAGUES_BACKGROUND_REFRESH_HOURS * 60 * 60 * 1000) {
      void fetchLeaguesData(cacheKey, setLeaguesAvailable);
    }

    return cached;
  }

  // Cache missing or expired (> 24 h): fetch and wait.
  return fetchLeaguesData(cacheKey, setLeaguesAvailable);
};

export const fetchTeams = async (): Promise<Team[]> => {
  // 1. Session storage still fresh (< 24 h) → return immediately, no network.
  if (isSessionCacheValid(SESSION_TEAMS_TTL_HOURS)) {
    const cached = getSessionCache<Team[]>();
    if (cached) {
      console.info("Using session-cached teams");
      return cached;
    }
  }

  // 2. Instant fallback from Teams.tsx: the user sees a filtered team list
  //    right away (≥10 active games, ≥1 for Olympic teams) without waiting
  //    for the network. The backend already applied this filter when
  //    generating Teams.tsx.
  const teamsFromConstants = teamsEnumToTeamArray();

  // 3. Background refresh from the API (non-blocking):
  //    - regular teams: at least 10 active games  (minGames=10)
  //    - Olympic teams: at least 1 active game    (minGames=1)
  //    The two lists are merged (Olympic entries are taken only from the
  //    minGames=1 call so a single match is enough for a country delegation).
  //    The result replaces the session-storage copy and notifies
  //    already-mounted screens so they can re-render with real metadata.
  void (async () => {
    try {
      const [regular, olympic] = await Promise.all([
        fetchWithCacheStrategy<Team[]>(
          `${EXPO_PUBLIC_API_BASE_URL}/teams?minGames=10`,
          "teams",
          [],
          undefined,
          undefined,
          60000,
        ),
        fetchWithCacheStrategy<Team[]>(
          `${EXPO_PUBLIC_API_BASE_URL}/teams?minGames=1`,
          "teams_olympics",
          [],
          undefined,
          undefined,
          60000,
        ),
      ]);
      const seen = new Set<string>();
      const merged: Team[] = [];
      for (const t of [
        ...regular,
        ...olympic.filter((t) =>
          String(t.uniqueId || "").startsWith("OLYMPICS-"),
        ),
      ]) {
        if (!t?.uniqueId || seen.has(t.uniqueId)) continue;
        seen.add(t.uniqueId);
        merged.push(t);
      }
      if (merged && merged.length > 0) {
        saveSessionCache(merged);
        saveCache("teams", merged);
        if (globalThis.window !== undefined) {
          globalThis.window.dispatchEvent(new Event("teamsSessionUpdated"));
        }
      }
    } catch (error) {
      console.error("Background teams refresh failed", error);
    }
  })();

  return teamsFromConstants;
};

/**
 * Cache key of the selectable-teams list. Versioned (`_v3`) so that any change
 * to the selection rules — raising `selectableMinGames`, or the backend
 * excluding retired (`isActive: false`) teams — invalidates every previously
 * stored list instead of keeping a stale one for 24 h, the same trick used by
 * the recent-form cache.
 */
const SELECTABLE_TEAMS_CACHE_KEY = `teams_selectable_v3`;

/**
 * Fetches the teams a user is allowed to **pick**: global favorites, Calendar
 * teams and the Schedule team filter.
 *
 * Backed by `GET /teams?minGames=<selectableMinGames>`, so the backend returns
 * only the teams having at least that many active games (past or upcoming) and
 * still active — retired/historical teams (`isActive: false`) are never
 * offered. The long tail of teams that never plays is therefore never
 * offered either. Cached for 24 h under its own key, separate from
 * `fetchTeams()`.
 *
 * **This is not the list of teams that can be displayed.** Opponents must stay
 * unrestricted: a game always shows both of its teams, so screens keep using
 * `fetchTeams()` (or the game's own payload) for anything read-only — names,
 * logos, colors, the opponent filter. See `restrictToSelectableTeams()`.
 *
 * Returns `[]` when the request fails and no cache is available: callers must
 * treat an empty list as "not loaded yet" rather than "no team is selectable",
 * so a failed fetch can never lock a user out of every selector.
 */
export const fetchSelectableTeams = async (): Promise<Team[]> => {
  const cacheKey = SELECTABLE_TEAMS_CACHE_KEY;

  if (isCacheValid(cacheKey, 24)) {
    const cached = getCache<Team[]>(cacheKey);
    if (cached) {
      console.info("Using cached selectable teams");
      return cached;
    }
  }

  return fetchWithCacheStrategy<Team[]>(
    `${EXPO_PUBLIC_API_BASE_URL}/teams?minGames=${selectableMinGames}`,
    cacheKey,
    [],
    undefined,
    undefined,
    60000,
  );
};

/**
 * Narrows a roster down to the teams that may be selected, using an
 * already-loaded selectable list.
 *
 * Keeping the filtering explicit (rather than only ever fetching the restricted
 * list) matters for two reasons: a screen that already holds the full roster can
 * filter it without a second request, and — crucially — the **current selection
 * is always preserved**, even if the team has since dropped below the threshold.
 * Without that, a user's stored favorite would silently vanish from the modal the
 * moment its team stopped having games (off-season), and the row would render
 * blank instead of removable.
 *
 * @param teams            roster to narrow (may be the full catalog)
 * @param selectableTeams  result of `fetchSelectableTeams()`; when empty the
 *                         roster is returned untouched (fetch failed / not loaded)
 * @param keepIds          ids to always keep regardless of the threshold
 */
export const restrictToSelectableTeams = (
  teams: Team[],
  selectableTeams: Team[] | null | undefined,
  keepIds: string[] = [],
): Team[] => {
  if (!selectableTeams || selectableTeams.length === 0) return teams;

  const allowed = new Set(selectableTeams.map((team) => team.uniqueId));
  // A stored favorite/selection may use an Olympic sport-specific id while the
  // roster exposes its sibling; both must survive the filter.
  for (const id of keepIds) {
    if (!id) continue;
    for (const expanded of getOlympicTeamIds(id)) allowed.add(expanded);
  }

  return teams.filter((team) => allowed.has(team.uniqueId));
};

export const fetchRemainingGamesByTeam = async (
  teamSelected: string,
  startDate?: string,
  signal?: AbortSignal,
) => {
  const teamIds = getOlympicTeamIds(teamSelected);
  const cacheTeamId = teamIds.join(",");
  const teamGamesCache = loadTeamGamesCache();
  const cachedEntry = teamGamesCache[cacheTeamId];

  if (!startDate && isTeamGamesEntryFresh(cachedEntry)) {
    console.info(`Using cached games for team ${cacheTeamId}`);
    return cachedEntry.data;
  }

  let url = `${EXPO_PUBLIC_API_BASE_URL}/games/team/${cacheTeamId}?clean=true`;
  if (startDate) {
    url += `&startDate=${startDate}`;
  }

  return fetchWithCacheStrategy<FilterGames>(
    url,
    null,
    {},
    // Custom getter: only provide a fallback from cache if no startDate was given.
    () => {
      if (startDate) {
        return null; // Don't use cache if filtering by date
      }
      return teamGamesCache[cacheTeamId]?.data || null;
    },
    // Custom setter: only save to cache if we fetched the full schedule (no startDate).
    (data) => {
      if (!startDate) {
        teamGamesCache[cacheTeamId] = { data, timestamp: Date.now() };
        persistTeamGamesCache(teamGamesCache);
      }
    },
    60000,
    undefined,
    signal,
  );
};

/**
 * Cache budget for the form dots. A game already played never changes, so the
 * row of a past game can be trusted for a whole day. The row of an upcoming
 * game still gains new results as other games finish, so it is re-checked every
 * few minutes.
 */
const RECENT_FORM_PAST_CACHE_HOURS = 24;
const RECENT_FORM_UPCOMING_CACHE_HOURS = 5 / 60;
/**
 * Versioned: bumped to `v2` when the endpoint started collapsing the double
 * stored copies of a single match. Past rows live in the cache for 24 h, so
 * keeping the un-versioned key would have kept serving the duplicated dots for
 * a whole day after the fix.
 */
const RECENT_FORM_CACHE_PREFIX = "recent_form_v2";

/**
 * Last finished games of a team, for the modal's form dots.
 *
 * `before` is only passed for a game already played, and is that game's own ISO
 * start: the row then shows the games played just before it. It is left
 * undefined for an upcoming game, which makes the backend return the team's
 * most recent played games (an unplayed game carries no score and is filtered
 * server-side). Omitting it also keeps the URL — and therefore the cache key
 * built from it — identical across opens; a `now` bound would carry
 * milliseconds and defeat the cache entirely.
 */
export const fetchRecentFormGames = async (
  teamSelected: string,
  before?: string,
  limit = 5,
) => {
  if (!teamSelected) return [];

  const parsedBefore = before ? Date.parse(before) : Number.NaN;
  const beforeIso = Number.isNaN(parsedBefore)
    ? null
    : new Date(parsedBefore).toISOString();

  const params = [`limit=${limit}`];
  if (beforeIso) params.push(`before=${encodeURIComponent(beforeIso)}`);
  const url = `${EXPO_PUBLIC_API_BASE_URL}/games/team/${teamSelected}/form?${params.join("&")}`;

  const cacheKey = `${RECENT_FORM_CACHE_PREFIX}_${teamSelected}_${limit}_${beforeIso ?? "latest"}`;
  const ttlHours = beforeIso
    ? RECENT_FORM_PAST_CACHE_HOURS
    : RECENT_FORM_UPCOMING_CACHE_HOURS;

  if (isCacheValid(cacheKey, ttlHours)) {
    const cached = getCache<GameFormatted[]>(cacheKey);
    if (cached) return cached;
  }

  const games = await fetchWithCacheStrategy<GameFormatted[]>(
    url,
    null,
    [],
    undefined,
    undefined,
    60000,
  );

  // An empty row is never cached: a team without stored history must not stay
  // blank for a whole day once its first result lands.
  if (isCacheContentValid(games)) saveCache(cacheKey, games);
  return games;
};

export const fetchResultsByTeam = async (
  teamSelected: string,
  startDate?: string,
  signal?: AbortSignal,
) => {
  const teamIds = getOlympicTeamIds(teamSelected);
  let url = `${EXPO_PUBLIC_API_BASE_URL}/games/team/${teamIds.join(",")}/results`;
  if (startDate) {
    url += `?startDate=${startDate}`;
  }
  return fetchWithCacheStrategy<FilterGames>(
    url,
    null,
    {},
    undefined,
    undefined,
    60000,
    undefined,
    signal,
  );
};

export const fetchResultsByLeague = async (
  league: string,
  startDate?: string,
  maxResults?: number,
  signal?: AbortSignal,
) => {
  let url = `${EXPO_PUBLIC_API_BASE_URL}/games/league/${league}/results`;
  if (startDate) {
    url += `?startDate=${startDate}`;
  }
  if (maxResults) {
    url += `${url.includes("?") ? "&" : "?"}maxResults=${maxResults}`;
  }
  return fetchWithCacheStrategy<FilterGames>(
    url,
    null,
    {},
    undefined,
    undefined,
    60000,
    undefined,
    signal,
  );
};

export const fetchRemainingGamesByLeague = async (
  league: string,
  limit?: number,
  skip?: number,
  startDate?: string,
  isHome?: boolean,
  signal?: AbortSignal,
) => {
  let cacheKey = `games_league_${league}`;
  if (limit) {
    cacheKey += `_${limit}`;
  }
  if (skip) {
    cacheKey += `_skip_${skip}`;
  }
  if (startDate) {
    cacheKey += `_${startDate}`;
  }
  if (isHome) {
    cacheKey += `_home`;
  }

  let url = `${EXPO_PUBLIC_API_BASE_URL}/games/league/${league}`;
  const params = new URLSearchParams();
  if (limit) {
    params.append("maxResults", limit.toString());
  }
  if (skip) {
    params.append("skip", skip.toString());
  }
  if (startDate) {
    params.append("startDate", startDate);
  }
  if (isHome) {
    params.append("isHome", "true");
  }
  if (params.toString()) {
    url += `?${params.toString()}`;
  }

  return fetchWithCacheStrategy<FilterGames>(
    url,
    cacheKey,
    {},
    undefined,
    undefined,
    60000,
    undefined,
    signal,
  );
};

export const smallFetchRemainingGamesByLeague = async (
  league: string,
  signal?: AbortSignal,
) => {
  return fetchRemainingGamesByLeague(league, 50, undefined, undefined, true, signal);
};

export const refreshGamesLeague = async (league: string): Promise<void> => {
  try {
    await fetchWithTimeout(
      `${EXPO_PUBLIC_API_BASE_URL}/games/refresh/${league.toUpperCase()}`,
      60000,
      {
        method: "POST",
      },
    ).then(() => null);
    return;
  } catch (error) {
    console.error(`Error refreshing games for league ${league}:`, error);
    return;
  }
};

export const refreshTeams = async (endpoint: string): Promise<void> => {
  try {
    await fetchWithTimeout(`${EXPO_PUBLIC_API_BASE_URL}/${endpoint}`, 60000, {
      method: "POST",
    }).then(() => null);
    return;
  } catch (error) {
    console.error(`Error refreshing teams:`, error);
    return;
  }
};

export const fetchGames = async (
  date: string,
  signal?: AbortSignal,
): Promise<GameFormatted[]> => {
  date = date || new Date().toISOString().split("T")[0];
  return fetchWithCacheStrategy<GameFormatted[]>(
    `${EXPO_PUBLIC_API_BASE_URL}/games/date/${date}`,
    null,
    [],
    undefined,
    undefined,
    10000,
    undefined,
    signal,
  );
};

export const fetchBookmarkedMatch = async (match: GameFormatted): Promise<GameFormatted> => {
  const res = await fetchWithTimeout(
    `${EXPO_PUBLIC_API_BASE_URL}/games/${encodeURIComponent(match.uniqueId)}`,
  );
  if (!res.ok) {
    throw new Error(`Could not refresh bookmarked match ${match.uniqueId} (HTTP ${res.status}).`);
  }

  const responseData: unknown = await res.json();
  if (typeof responseData !== 'object' || responseData === null || Array.isArray(responseData)) {
    throw new Error(`The API returned invalid data for bookmarked match ${match.uniqueId}.`);
  }
  const data = responseData as Record<string, unknown>;
  if (typeof data.uniqueId === 'string' && data.uniqueId !== match.uniqueId) {
    throw new Error(`The API returned a different match for ${match.uniqueId}.`);
  }

  const startTimeUTC =
    typeof data.startTimeUTC === 'string' ? data.startTimeUTC : match.startTimeUTC;
  if (!Number.isFinite(new Date(startTimeUTC).getTime())) {
    throw new Error(`The API returned an invalid start time for match ${match.uniqueId}.`);
  }

  const getScore = (value: unknown, fallback: number | null): number | null =>
    value === null || (typeof value === 'number' && Number.isFinite(value)) ? value : fallback;
  const getString = (value: unknown, fallback: string): string =>
    typeof value === 'string' ? value : fallback;

  return {
    ...match,
    startTimeUTC,
    homeTeam: getString(data.homeTeam, match.homeTeam),
    awayTeam: getString(data.awayTeam, match.awayTeam),
    homeTeamScore: getScore(data.homeTeamScore, match.homeTeamScore),
    awayTeamScore: getScore(data.awayTeamScore, match.awayTeamScore),
    gameStatus: getString(data.gameStatus, match.gameStatus ?? ''),
    arenaName: getString(data.arenaName, match.arenaName),
    placeName: getString(data.placeName, match.placeName),
    league: getString(data.league, match.league),
  };
};

export const fetchLiveScores = async (
  gameIds: string[],
  signal?: AbortSignal,
): Promise<GameFormatted[]> => {
  if (gameIds.length === 0) return [];

  try {
    const res = await fetchWithTimeout(
      `${EXPO_PUBLIC_API_BASE_URL}/games/live`,
      15000,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ gameIds }),
      },
      signal,
    );

    if (res.ok) {
      return (await res.json()) as GameFormatted[];
    }
    return [];
  } catch (error) {
    console.error("Error fetching live scores:", error);
    return [];
  }
};

export const fetchClosestDates = async (
  params: {
    league?: string;
    teamSelectedId?: string;
    date?: string;
  },
  signal?: AbortSignal,
): Promise<{ previousDate: string | null; nextDate: string | null }> => {
  const query = new URLSearchParams();
  if (params.league) {
    query.append("leagues", params.league);
  }
  if (params.teamSelectedId) {
    query.append("teamSelectedIds", params.teamSelectedId);
  }
  if (params.date) {
    query.append("date", params.date);
  }
  const qs = query.toString();
  return fetchWithCacheStrategy<{
    previousDate: string | null;
    nextDate: string | null;
  }>(
    `${EXPO_PUBLIC_API_BASE_URL}/games/dates/closest${qs ? `?${qs}` : ""}`,
    null,
    { previousDate: null, nextDate: null },
    undefined,
    undefined,
    10000,
    undefined,
    signal,
  );
};

export const fetchDateRangeFromApi = async (
  leagues?: string[],
  force = false,
  signal?: AbortSignal,
) => {
  try {
    const params = new URLSearchParams();
    if (leagues && leagues.length > 0) {
      params.append("leagues", leagues.join("+"));
    }
    const qs = params.toString();
    const scope =
      leagues && leagues.length > 0
        ? `_${leagues.join("+").toUpperCase().replace(/[^A-Z0-9+]/g, "")}`
        : "";
    const cacheKey = `date_range_limits${scope}`;

    if (!force && isCacheValid(cacheKey, 24)) {
      const cached = getCache<{
        minDate: string | null;
        maxDate: string | null;
      }>(cacheKey);
      if (cached?.minDate && cached?.maxDate) return cached;
    }

    const dates = await fetchWithCacheStrategy<{
      minDate: string | null;
      maxDate: string | null;
    }>(
      `${EXPO_PUBLIC_API_BASE_URL}/games/dates/range${qs ? `?${qs}` : ""}`,
      cacheKey,
      { minDate: null, maxDate: null },
      undefined,
      undefined,
      60000,
      undefined,
      signal,
    );
    return dates;
  } catch (error) {
    console.error("Error fetching date range from API:", error);
    return { minDate: null, maxDate: null };
  }
};
