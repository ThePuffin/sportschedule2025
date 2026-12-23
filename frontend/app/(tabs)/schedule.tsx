import FilterAccordion, { ACCORDION_MAX_WIDTH } from '@/components/FilterAccordion';
import FilterSlider from '@/components/FilterSlider';
import NoResults from '@/components/NoResults';
import PageHeader from '@/components/PageHeader';
import TeamFilter from '@/components/TeamFilter';
import { ThemedElements } from '@/components/ThemedElements';
import { ThemedView } from '@/components/ThemedView';
import { Colors } from '@/constants/Colors';
import { useAuth } from '@/context/AuthContext';
import { useFavoriteColor } from '@/hooks/useFavoriteColor';
import { useThemeColor } from '@/hooks/useThemeColor';
import { getClosestScheduleGameId } from '@/utils/scheduleScrollTarget';
import { syncToFirestore } from '@/utils/syncService';
import {
  getFilterAccordionLabel,
  getRandomTeamId,
  randomNumber,
  translateFilterLabel,
  translateLeague,
  translateWord,
} from '@/utils/utils';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, useColorScheme, useWindowDimensions } from 'react-native';
import Accordion from '../../components/Accordion'; // Added import
import { ActionButton, ActionButtonRef } from '../../components/ActionButton';
import CardLarge from '../../components/CardLarge';
import { ColumnData } from '../../components/ColumnsLayout';
import LoadingView from '../../components/LoadingView';
import PreviousScoreToggle from '../../components/PreviousScoreToggle';
import Separator from '../../components/Separator';
import {
  fetchClosestDates,
  fetchLeagues,
  fetchRemainingGamesByLeague,
  fetchRemainingGamesByTeam,
  fetchResultsByLeague,
  fetchResultsByTeam,
  fetchSelectableTeams,
  fetchTeams,
  getCanonicalTeamId,
  getCache,
  getOlympicTeamIds,
  getTeamIdentityKey,
  groupOlympicTeams,
  restrictToSelectableTeams,
  saveCache,
  teamsMatchSelection,
  smallFetchRemainingGamesByLeague,
} from '../../utils/fetchData';
import { FilterGames, GameFormatted, Team } from '../../utils/types';

const mergeGames = (initial: FilterGames, remaining: FilterGames): FilterGames => {
  const merged = { ...initial };
  Object.keys(remaining).forEach((date) => {
    if (merged[date]) {
      const existingIds = new Set(merged[date].map((g) => g.uniqueId));
      const newGames = remaining[date].filter((g) => !existingIds.has(g.uniqueId));
      merged[date] = [...merged[date], ...newGames].sort(
        (a, b) => new Date(a.startTimeUTC).getTime() - new Date(b.startTimeUTC).getTime(),
      );
    } else {
      merged[date] = remaining[date];
    }
  });
  return merged;
};

const getTeamIdsForSelection = (teamId: string): string[] => getOlympicTeamIds(teamId);

const getLeagueTeamOptions = (allTeams: Team[], league: string): Team[] => {
  const teamsInLeague = allTeams.filter((team) => team.league === league);
  if (!league.startsWith('OLYMPICS-')) return teamsInLeague;
  return groupOlympicTeams(teamsInLeague).sort((a, b) => a.label.localeCompare(b.label));
};

const createAllTeamOption = (league: string): Team => ({
  uniqueId: 'all',
  label: 'All',
  id: 'all',
  teamLogo: '',
  teamCommonName: 'All',
  league,
  abbrev: 'ALL',
  updateDate: '',
});

export default function Schedule() {
  const { user, firestoreReady } = useAuth();
  const router = useRouter();
  const { league: leagueParam, team: teamParam } = useLocalSearchParams<{ league: string; team: string }>();
  const [games, setGames] = useState<FilterGames>({});
  const [results, setResults] = useState<FilterGames>({});
  const [teams, setTeams] = useState<Team[]>([]);
  const teamsRef = useRef(teams);
  teamsRef.current = teams;
  const [teamSelected, setTeamSelected] = useState<string>('');
  const [gamesTeamIds, setGamesTeamIds] = useState<string[]>([]);
  const [teamFilter, setTeamFilter] = useState<string>('');
  const [monthFilter, setMonthFilter] = useState<string[]>([]);
  const [leagueTeams, setLeagueTeams] = useState<Team[]>([]);
  /**
   * Teams a user may pick as the main team filter (`GET /teams?minGames=…`).
   *
   * `teamsForSelector` below stays the **full** roster on purpose: it also
   * resolves the metadata (label, league, logo) of the **opponents** listed by
   * `uniqueTeamsFromGames`, and an opponent must be shown whoever it is,
   * however few games it has. Only the two selection surfaces — the search
   * selector and the team chips — are narrowed, via `selectableTeamsForSelector`.
   */
  const [selectableTeams, setSelectableTeams] = useState<Team[]>([]);
  const { width } = useWindowDimensions();
  const colorScheme = useColorScheme();
  const { backgroundColor: selectedBackgroundColor } = useFavoriteColor('#000');
  const backgroundColor = useThemeColor({ light: '#F0F0F0', dark: '#121212' }, 'background');
  const [favoriteTeams, setFavoriteTeams] = useState<string[]>(() => getCache<string[]>('favoriteTeams') || []);
  const isSmallDevice = width <= 768;
  const [leaguesAvailable, setLeaguesAvailable] = useState<string[]>([]);
  const leaguesAvailableRef = useRef(leaguesAvailable);
  leaguesAvailableRef.current = leaguesAvailable;
  const [leagueOfSelectedTeam, setleagueOfSelectedTeam] = useState<string>('');
  const [isLoading, setIsLoading] = useState(false);
  const [hasPreviousHistory, setHasPreviousHistory] = useState(false);
  const closestRequestRef = useRef('');
  const fetchSequenceRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);
  const getSelectedTeamsRef = useRef<((allTeams: Team[], forcedLeague?: string, forcedTeam?: string) => void) | null>(null);
  const getStoredDataRef = useRef<(() => void) | null>(null);
  const getGamesFromApiRef = useRef<((seq?: number, signal?: AbortSignal) => Promise<void>) | null>(null);
  const handleLeagueSelectionChangeRef = useRef<((leagueSelectedId: string | string[]) => Promise<void>) | null>(null);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [showPreviousScores, setShowPreviousScores] = useState<boolean>(
    () => getCache<boolean>('showPreviousScores') || false,
  );
  const [isTeamAccordionOpen, setIsTeamAccordionOpen] = useState(true);
  // On medium screens the team/league filter is the open one; on large screens everything starts open
  const [isDateAccordionOpen, setIsDateAccordionOpen] = useState(width >= ACCORDION_MAX_WIDTH);

  const isInternalChange = useRef(false);
  const handlePreviousScoreToggle = useCallback(
    async (value: boolean) => {
      setShowPreviousScores(value);
      saveCache('showPreviousScores', value);
      if (!value) {
        setResults({});
      }

      if (user) {
        // Debounced replication to Firestore; errors are handled gracefully inside syncService
        syncToFirestore(user.uid, { showPreviousScores: value });
      }
    },
    [user],
  );
  const scrollViewRef = useRef<ScrollView>(null);
  const ActionButtonRef = useRef<ActionButtonRef>(null);
  const [focusCount, setFocusCount] = useState(0);
  const accordionRefs = useRef<(HTMLDivElement | null)[]>([]);
  const scrollAfterSelectionRef = useRef(false);

  const teamsForSelector = useMemo(() => {
    return [...leagueTeams];
  }, [leagueTeams]);

  /**
   * The same roster, narrowed to the teams a user may actually pick. The current
   * selection and the "All" pseudo-team are always kept: `'all'` has no entry in
   * the selectable list (it is not a real team), so without pinning it here the
   * league selector would lose its "All" entry as soon as the list loads.
   */
  const selectableTeamsForSelector = useMemo(
    () => restrictToSelectableTeams(teamsForSelector, selectableTeams, [teamSelected, 'all']),
    [teamsForSelector, selectableTeams, teamSelected],
  );

  useEffect(() => {
    // If we're coming from another tab or initial load, ensure params match what's in state/LS if empty
    if (!leagueParam && leagueOfSelectedTeam) {
      router.setParams({ league: leagueOfSelectedTeam, team: teamSelected });
    }
  }, [leagueParam, leagueOfSelectedTeam, router, teamSelected]);

  const allOption = createAllTeamOption(leagueOfSelectedTeam);
  const storeTeamSelected = useCallback((teamSelection: string, teamsList?: Team[]) => {
    if (!teamSelection) {
      setTeamSelected('');
      localStorage.removeItem('teamSelected');
      setLeagueTeams([]);
      setleagueOfSelectedTeam('');
      return;
    }

    const list = teamsList ?? teamsRef.current;
    const normalizedSelection =
      teamSelection === 'all'
        ? teamSelection
        : getCanonicalTeamId(teamSelection, list);
    let newLeague = '';
    if (normalizedSelection === 'all') {
      newLeague = localStorage.getItem('leagueSelected') || '';
    } else {
      newLeague = list.find((t) => t.uniqueId === normalizedSelection)?.league ?? '';
    }

    localStorage.setItem('teamSelected', normalizedSelection);
    if (newLeague) {
      localStorage.setItem('leagueSelected', newLeague);
    }

    setTeamSelected(normalizedSelection);
    setleagueOfSelectedTeam(newLeague);
    setLeagueTeams([createAllTeamOption(newLeague), ...getLeagueTeamOptions(list, newLeague)]);
  }, []);

  useEffect(() => {
    const updateLeagues = () => {
      const stored = getCache<string[]>('leaguesSelected');
      if (stored) setLeaguesAvailable(stored);
    };
    if (globalThis.window !== undefined) {
      globalThis.window.addEventListener('leaguesUpdated', updateLeagues);
      return () => globalThis.window.removeEventListener('leaguesUpdated', updateLeagues);
    }
  }, []);

  useEffect(() => {
    const updateFavorites = () => {
      setFavoriteTeams(getCache<string[]>('favoriteTeams') || []);
    };
    if (globalThis.window !== undefined) {
      globalThis.window.addEventListener('favoritesUpdated', updateFavorites);
      return () => globalThis.window.removeEventListener('favoritesUpdated', updateFavorites);
    }
  }, []);

  useEffect(() => {
    // Wait for Firestore sync to complete before initializing from local cache.
    // When a user is logged in, _layout.tsx's onSnapshot will overwrite local cache
    // with Firestore data. We must wait for that to happen before reading the cache.
    if (!firestoreReady) return;

    async function fetchTeamsAndRestore() {
      const restoreSelectedTeams = getSelectedTeamsRef.current;
      const restoreStoredData = getStoredDataRef.current;
      if (!restoreSelectedTeams || !restoreStoredData) return;

      // try cached teams first
      const cachedTeams = getCache<Team[]>('teams');

      if (isInternalChange.current) {
        isInternalChange.current = false;
        // If it was an internal change, we still might need to fetch if teams are empty
        if (!teamsRef.current.length && !cachedTeams) {
          const teamsData: Team[] = await fetchTeams();
          setTeams(teamsData);
        }
        return;
      }

      const teamSelectedLS = localStorage.getItem('teamSelected') || '';
      const storedLeagues = getCache<string[]>('leaguesSelected') || [];

      let forcedLeague = '';
      if (leagueParam) {
        const param = (Array.isArray(leagueParam) ? leagueParam[0] : leagueParam).toUpperCase();
        forcedLeague = param;
      }

      let forcedTeam = '';
      if (teamParam) {
        forcedTeam = Array.isArray(teamParam) ? teamParam[0] : teamParam;
      }

      let foundTeam = cachedTeams?.find((t) => t.uniqueId === teamSelectedLS);

      if (!foundTeam || (storedLeagues.length > 0 && !storedLeagues.includes(foundTeam.league))) {
        const favoriteTeams = getCache<string[]>('favoriteTeams') || [];
        if (favoriteTeams.length > 0) {
          const favoriteTeam = cachedTeams?.find((t) => t.uniqueId === favoriteTeams[0]);
          if (favoriteTeam) {
            foundTeam = favoriteTeam;
            localStorage.setItem('teamSelected', foundTeam.uniqueId);
          }
        }
      }

      const selectedTeam = foundTeam || ({} as Team);

      try {
        if (cachedTeams) {
          setLeaguesAvailable([selectedTeam.league]);
          setTeams([selectedTeam]);
          restoreSelectedTeams(cachedTeams, forcedLeague, forcedTeam);
        }
        const teamsData: Team[] = await fetchTeams();
        setTeams(teamsData);
        // cache teams for offline/cold-start
        saveCache('teams', teamsData);
        // restore selection using freshly fetched teams
        restoreSelectedTeams(teamsData, forcedLeague, forcedTeam);

        // The selectable subset is fetched in parallel: it only narrows what the
        // user may pick, never what is displayed (opponents stay unrestricted).
        fetchSelectableTeams()
          .then(setSelectableTeams)
          .catch((err) => console.error('fetch selectable teams failed', err));
      } catch (err) {
        console.error('fetch teams failed, using cached teams if available', err);
        if (cachedTeams) {
          setTeams(cachedTeams);
          restoreSelectedTeams(cachedTeams, forcedLeague, forcedTeam);
        } else {
          // fallback: try to restore selection from persisted keys (teams unknown)
          restoreStoredData();
        }
      }
      // optionally fetch leagues
      if (leaguesAvailableRef.current.length === 0) {
        const storedLeagues = getCache<string[]>('leaguesSelected');
        if (storedLeagues && storedLeagues.length > 0) {
          setLeaguesAvailable(storedLeagues);
        } else {
          fetchLeagues(setLeaguesAvailable);
        }
      }
    }
    fetchTeamsAndRestore();
  }, [leagueParam, teamParam, firestoreReady]);

  // Refresh the local teams list when the background API refresh completes,
  // so screens already mounted show real metadata (logos, colors, …) instead
  // of the Teams.tsx placeholder.
  useEffect(() => {
    const onTeamsUpdated = async () => {
      const teamsData = await fetchTeams();
      setTeams(teamsData);
      saveCache("teams", teamsData);
    };
    if (globalThis.window !== undefined) {
      globalThis.window.addEventListener(
        "teamsSessionUpdated",
        onTeamsUpdated,
      );
      return () =>
        globalThis.window.removeEventListener(
          "teamsSessionUpdated",
          onTeamsUpdated,
        );
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      setFocusCount((c) => c + 1);
    }, []),
  );

  useEffect(() => {
    // Abort any in-flight request from a previous selection so a quick team
    // switch does not pile up HTTP calls on the server.
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    abortControllerRef.current = new AbortController();

    if (!(teamSelected && teamSelected.length > 0 && leagueOfSelectedTeam && leagueOfSelectedTeam.length > 0)) {
      return;
    }

    // Debounce rapid team switches: only the last selection within 300 ms
    // actually fires the API chain.
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = setTimeout(async () => {
      const seq = ++fetchSequenceRef.current;
      try {
        await getGamesFromApiRef.current?.(seq, abortControllerRef.current!.signal);
      } catch {
        // Aborted or failed: ignore stale responses from a superseded selection.
      }
    }, 300);

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [teamSelected, leagueOfSelectedTeam, teams, showPreviousScores]);

  const getSelectedTeams = (allTeams: Team[], forcedLeague?: string, forcedTeam?: string) => {
    let selection = forcedTeam || localStorage.getItem('teamSelected') || '';
    let leagueToSet = '';

    if (forcedLeague) {
      const validLeague = allTeams.some((t) => t.league === forcedLeague);
      const storedLeagues = getCache<string[]>('leaguesSelected') || [];
      const isAvailable = storedLeagues.length === 0 || storedLeagues.includes(forcedLeague);

      if (validLeague && isAvailable) {
        leagueToSet = forcedLeague;
        const storedTeamsLeagues = getCache<{ [key: string]: string }>('teamsSelectedLeagues') || {};
        if (storedTeamsLeagues[forcedLeague]) {
          selection = forcedTeam || storedTeamsLeagues[forcedLeague];
        } else {
          const favoriteTeams = getCache<string[]>('favoriteTeams') || [];
          const teamsInLeague = getLeagueTeamOptions(allTeams, forcedLeague);
          const fav = favoriteTeams.find((fid) =>
            teamsInLeague.some((team) => getTeamIdsForSelection(team.uniqueId).includes(fid)),
          );
          if (fav) {
            selection =
              teamsInLeague.find((team) =>
                getTeamIdsForSelection(team.uniqueId).includes(fav),
              )?.uniqueId ?? fav;
          } else {
            selection = 'all';
          }
        }
        if (selection === 'all') {
          localStorage.setItem('leagueSelected', forcedLeague);
        }
      } else {
        // Unknown or unavailable league: pick a random league
        // and show "all" instead of a blank screen.
        const leaguesInTeams = [
          ...new Set(allTeams.map((t) => t.league).filter(Boolean)),
        ];
        if (leaguesInTeams.length > 0) {
          leagueToSet = leaguesInTeams[randomNumber(leaguesInTeams.length - 1)];
        }
        selection = 'all';
        if (leagueToSet) {
          localStorage.setItem('leagueSelected', leagueToSet);
        }
      }
    }

    // If a league is targeted but the selected team does not belong to it
    // (invalid forced id, team removed from the league, …), fall back to "all"
    // for this league instead of a blank screen.
    if (leagueToSet && selection !== 'all') {
      const teamsInLeague = getLeagueTeamOptions(allTeams, leagueToSet);
      const isValidTeam = teamsInLeague.some((t) =>
        getTeamIdsForSelection(t.uniqueId).includes(selection),
      );
      if (!isValidTeam) {
        selection = 'all';
      }
    }

    if (!leagueToSet && selection.length === 0) {
      const teamsSelected = getCache<Team[]>('teamsSelected');

      let teamsSelectedIds = teamsSelected || [];
      const availableTeams = leagueToSet
        ? getLeagueTeamOptions(allTeams, leagueToSet)
        : allTeams;
      let randomTeam = getRandomTeamId(availableTeams) || '';

      if (teamsSelectedIds.length > 0) {
        selection = teamsSelectedIds[0]?.uniqueId || randomTeam;
      } else {
        const favoriteTeams = getCache<string[]>('favoriteTeams')?.filter((team) => team !== '') || [];
        selection = favoriteTeams.length > 0 ? favoriteTeams[0] : randomTeam;
      }
    }
    // pass the freshly fetched teams so we can derive league immediately
    storeTeamSelected(selection, allTeams);
  };
  getSelectedTeamsRef.current = getSelectedTeams;

  const getStoredData = useCallback(() => {
    const leagueSelection = localStorage.getItem('leagueSelected') ?? '';
    setleagueOfSelectedTeam(leagueSelection);
    const teamSelection = localStorage.getItem('teamSelected') ?? '';
    if (teamSelection) {
      // if called when teams are already loaded, pass them to derive league
      storeTeamSelected(teamSelection, teamsRef.current);
      const scheduleData = getCache<FilterGames>('scheduleData');
      if (scheduleData) {
        const storedGames = scheduleData;
        const today = new Date().toISOString().split('T')[0];
        const filteredGames = Object.fromEntries(
          Object.entries(storedGames)
            .filter(([date]) => date >= today)
            .map(([date, games]) => [date, games as GameFormatted[]]),
        ) as FilterGames;
        setGames(filteredGames);
        setGamesTeamIds(getTeamIdsForSelection(teamSelection));
      }
    } else {
      setTeamSelected(teamSelection);
    }
  }, [storeTeamSelected]);
  getStoredDataRef.current = getStoredData;

  const persistTeamForLeague = useCallback(async (league: string, teamSelectedId: string) => {
    const leaguesTeams = getCache<{ [key: string]: string }>('teamsSelectedLeagues') || {};
    leaguesTeams[league] = teamSelectedId;
    saveCache('teamsSelectedLeagues', leaguesTeams);

    if (user) {
      // Debounced replication to Firestore; errors are handled gracefully inside syncService
      syncToFirestore(user.uid, { teamsSelectedLeagues: leaguesTeams });
    }
  }, [user]);

  const scrollToTopIfNeeded = useCallback(() => {
    if (!showPreviousScores) {
      setTimeout(() => {
        scrollViewRef.current?.scrollTo({ y: 0, animated: true });
      }, 0);
    }
  }, [showPreviousScores]);

  const handleTeamSelectionChange = useCallback(
    async (teamSelectedId: string | string[]) => {
      const finalTeamId = Array.isArray(teamSelectedId) ? teamSelectedId[0] : teamSelectedId;
      const normalizedTeamId = finalTeamId === 'all' ? 'all' : getCanonicalTeamId(finalTeamId, teams);
      const selectionChanged = normalizedTeamId !== teamSelected;
      const filtersChanged = teamFilter !== '' || monthFilter.length > 0;
      if (selectionChanged || filtersChanged) {
        scrollAfterSelectionRef.current = true;
      }
      if (selectionChanged) {
        setIsLoading(true);
      }
      setTeamFilter('');
      setMonthFilter([]);
      isInternalChange.current = true;
      router.setParams({ team: finalTeamId });
      if (finalTeamId === 'all') {
        localStorage.setItem('teamSelected', 'all');
        setTeamSelected('all');
      } else {
        storeTeamSelected(finalTeamId, teams);
      }
      persistTeamForLeague(leagueOfSelectedTeam, finalTeamId);

      if (user) {
        // Debounced replication to Firestore; errors are handled gracefully inside syncService
        syncToFirestore(user.uid, { teamSelected: finalTeamId });
      }
    },
    [
      teams,
      teamSelected,
      teamFilter,
      monthFilter,
      leagueOfSelectedTeam,
      user,
      router,
      storeTeamSelected,
      persistTeamForLeague,
    ],
  );

  const handleTeamFilterChange = (teamSelectedId: string | string[]) => {
    const nextTeamFilter = Array.isArray(teamSelectedId) ? teamSelectedId[0] : teamSelectedId;
    if (nextTeamFilter !== teamFilter) {
      scrollAfterSelectionRef.current = true;
      setTeamFilter(nextTeamFilter);
    }
  };

  const handleLeagueSelectionChange = useCallback(
    async (leagueSelectedId: string | string[]) => {
      const finalLeagueId = Array.isArray(leagueSelectedId) ? leagueSelectedId[0] : leagueSelectedId;
      isInternalChange.current = true;
      router.setParams({ league: finalLeagueId });
      localStorage.setItem('leagueSelected', finalLeagueId);
      const teamsAvailableInLeague = getLeagueTeamOptions(teams, finalLeagueId);
      setLeagueTeams([createAllTeamOption(finalLeagueId), ...teamsAvailableInLeague]);
      setleagueOfSelectedTeam(finalLeagueId);
      const storedTeamsLeagues = getCache<{ [key: string]: string }>('teamsSelectedLeagues') || {};
      let team = '';
      if (storedTeamsLeagues[finalLeagueId]) {
        team = storedTeamsLeagues[finalLeagueId];
      }

      if (team.length === 0) {
        const favoriteTeams = getCache<string[]>('favoriteTeams')?.filter((team) => team !== '') || [];
        const favoriteInLeague = teamsAvailableInLeague.find((team) =>
          favoriteTeams.some((favId) => getTeamIdsForSelection(team.uniqueId).includes(favId)),
        );
        if (favoriteInLeague) {
          team = favoriteInLeague.uniqueId;
        } else {
          team = teamsAvailableInLeague.length
            ? teamsAvailableInLeague[randomNumber(teamsAvailableInLeague.length - 1)].uniqueId
            : 'all';
        }
      }
      if (team && team !== 'all') {
        team = getCanonicalTeamId(team, teams);
      }
      const selectionChanged = finalLeagueId !== leagueOfSelectedTeam || team !== teamSelected;
      if (selectionChanged) {
        scrollAfterSelectionRef.current = true;
        setIsLoading(true);
      }
      setTeamFilter('');
      setMonthFilter([]);
      localStorage.setItem('teamSelected', team);
      router.setParams({ league: finalLeagueId, team: team });
      setTeamSelected(team);

      if (user) {
        // Debounced replication to Firestore; errors are handled gracefully inside syncService
        syncToFirestore(user.uid, { leagueSelected: finalLeagueId, teamSelected: team });
      }
    },
    [teams, user, router, leagueOfSelectedTeam, teamSelected],
  );
  handleLeagueSelectionChangeRef.current = handleLeagueSelectionChange;

  useEffect(() => {
    const updateSelection = () => {
      getStoredData();
      setShowPreviousScores(getCache<boolean>('showPreviousScores') ?? false);
    };
    if (globalThis.window !== undefined) {
      globalThis.window.addEventListener('teamSelectedUpdated', updateSelection);
      globalThis.window.addEventListener('previousScoresUpdated', updateSelection);
      return () => {
        globalThis.window.removeEventListener('teamSelectedUpdated', updateSelection);
        globalThis.window.removeEventListener('previousScoresUpdated', updateSelection);
      };
    }
  }, [getStoredData]);

  useEffect(() => {
    if (leaguesAvailable.length > 0 && leagueOfSelectedTeam && !leaguesAvailable.includes(leagueOfSelectedTeam)) {
      const favoriteTeams = getCache<string[]>('favoriteTeams') || [];
      let nextLeague = '';

      for (const favId of favoriteTeams) {
        const favTeam = teams.find((t) => t.uniqueId === favId);
        if (favTeam && leaguesAvailable.includes(favTeam.league)) {
          nextLeague = favTeam.league;
          break;
        }
      }

      if (!nextLeague) {
        nextLeague = leaguesAvailable[randomNumber(leaguesAvailable.length - 1)];
      }
      handleLeagueSelectionChangeRef.current?.(nextLeague);
    }
  }, [leaguesAvailable, leagueOfSelectedTeam, teams]);

  const visibleGamesByMonth = useMemo(() => {
    let allGames = mergeGames(results, games);

    const today = new Date().toISOString().split('T')[0];
    const gameKeys = Object.keys(allGames);
    if (
      !allGames ||
      (gameKeys.length === 1 && gameKeys[0] === today && (allGames[today]?.[0]?.updateDate ?? '') === '')
    ) {
      return [];
    }

    let subFilteredGames = Object.fromEntries(
      Object.entries(allGames).map(([date, dayGames]) => [
        date,
        Array.isArray(dayGames) ? dayGames.filter((g) => g && (g.isActive || g.homeTeamScore !== null)) : [],
      ]),
    ) as FilterGames;

    if (teamFilter && teamFilter !== '') {
      const filterNameGame = teamFilter === 'NHL-UTAH' ? 'NHL-UTA' : teamFilter;
      subFilteredGames = Object.fromEntries(
        Object.entries(subFilteredGames)
          .map(([date, dayGames]) => [
            date,
            Array.isArray(dayGames)
              ? dayGames.filter(
                  (g) =>
                    g &&
                    (teamsMatchSelection(g.homeTeamId, filterNameGame) ||
                      teamsMatchSelection(g.awayTeamId, filterNameGame)),
                )
              : [],
          ])
          .filter(([_, filteredDayGames]) => (filteredDayGames as GameFormatted[]).length > 0),
      ) as FilterGames;
    }

    let filteredGamesDates = Object.keys(subFilteredGames).filter((day: string) => {
      return (
        Array.isArray(subFilteredGames[day]) && subFilteredGames[day].some((game: GameFormatted) => game.updateDate)
      );
    });

    const months = filteredGamesDates.reduce((acc: { [key: string]: string[] }, day: string) => {
      const year = new Date(day).getFullYear();
      const month = new Date(day).toLocaleString('default', { month: 'long' });
      const monthKey = `${month} ${year}`;
      if (!acc[monthKey]) {
        acc[monthKey] = [];
      }
      acc[monthKey].push(day);
      return acc;
    }, {});

    return Object.entries(months)
      .map(([month, daysInMonth]) => {
        const gamesForThisMonth: GameFormatted[] = daysInMonth.reduce((acc: GameFormatted[], day: string) => {
          const dayGames = Array.isArray(subFilteredGames[day]) ? subFilteredGames[day] : [];
          if (gamesTeamIds.includes('all')) {
            if (dayGames.length) {
              acc.push(...dayGames);
            }
          } else {
            const gamesOnDay = dayGames.filter((game: GameFormatted) =>
              gamesTeamIds.some((teamId) => teamsMatchSelection(game.teamSelectedId, teamId)),
            );
            if (gamesOnDay.length) {
              acc.push(...gamesOnDay);
            }
          }
          return acc;
        }, []);
        return { month, games: gamesForThisMonth };
      })
      .filter((item) => item.games.length > 0);
  }, [games, results, teamFilter, gamesTeamIds]);

  const scrollTargetId = useMemo(() => {
    const monthsToSearch =
      monthFilter.length > 0
        ? visibleGamesByMonth.filter(({ month }) => monthFilter.includes(month))
        : visibleGamesByMonth;
    return getClosestScheduleGameId(monthsToSearch.flatMap(({ games }) => games));
  }, [visibleGamesByMonth, monthFilter]);

  const monthToFocusIndex = useMemo(() => {
    if (!scrollTargetId) return -1;
    return visibleGamesByMonth.findIndex((m) => m.games.some((g) => g.uniqueId === scrollTargetId));
  }, [visibleGamesByMonth, scrollTargetId]);

  useEffect(() => {
    const selectionChangePending = scrollAfterSelectionRef.current;
    const shouldAutoScroll =
      selectionChangePending || (showPreviousScores && teamFilter === '' && !monthFilter.length);
    if (shouldAutoScroll && scrollTargetId && !isLoading) {
      const timer = setTimeout(() => {
        const el = document.getElementById(`game-${scrollTargetId}`);
        if (el && typeof el.scrollIntoView === 'function') {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          if (selectionChangePending) {
            scrollAfterSelectionRef.current = false;
          }
        }
      }, 800);
      return () => clearTimeout(timer);
    }
  }, [scrollTargetId, isLoading, monthFilter.length, focusCount, teamFilter, showPreviousScores]);

  useEffect(() => {
    // On schedule: when no upcoming game is left, query the 'closest' route
    // (selected team, or league when the selection is 'all') to offer history.
    if (isLoading || showPreviousScores || !teamSelected) {
      return;
    }
    if (visibleGamesByMonth.length > 0) {
      closestRequestRef.current = '';
      setHasPreviousHistory(false);
      return;
    }
    const isAll = teamSelected === 'all';
    const leagueParamValue = leagueOfSelectedTeam || leaguesAvailable[0];
    if (isAll && !leagueParamValue) {
      return;
    }
    const requestKey = isAll ? `league:${leagueParamValue}` : `team:${teamSelected}`;
    if (closestRequestRef.current === requestKey) {
      return;
    }
    closestRequestRef.current = requestKey;
    let cancelled = false;
    let completed = false;
    (async () => {
      try {
        const closest = isAll
          ? await fetchClosestDates({ league: leagueParamValue })
          : await fetchClosestDates({ teamSelectedId: teamSelected });
        completed = true;
        if (!cancelled) {
          setHasPreviousHistory(!!closest?.previousDate);
        }
      } catch {
        completed = true;
        if (!cancelled) {
          setHasPreviousHistory(false);
        }
      }
    })();
    return () => {
      cancelled = true;
      // In dev (StrictMode) the effect is unmounted/remounted immediately: when the request
      // did not complete, the key is released so the second pass relaunches the call.
      if (!completed) {
        closestRequestRef.current = '';
      }
    };
  }, [isLoading, showPreviousScores, visibleGamesByMonth.length, teamSelected, leagueOfSelectedTeam, leaguesAvailable]);

  const stickyFiltersHeight = useMemo(() => {
    const accordionOpenCount = [isTeamAccordionOpen, isDateAccordionOpen].filter(Boolean).length;
    const baseHeight = 180;
    return baseHeight + accordionOpenCount * 126;
  }, [isDateAccordionOpen, isTeamAccordionOpen]);

  const uniqueTeamsFromGames = useMemo(() => {
    if (teamSelected === 'all' && monthFilter.length === 0) {
      return teamsForSelector.filter((team) => team.uniqueId !== teamSelected);
    }
    const teamsFromGames: Team[] = [];
    const seenIds = new Set<string>();
    const allGames = showPreviousScores ? mergeGames(results, games) : games;
    const addOpponent = (teamId: string, label: string, league: string) => {
      const identity = getTeamIdentityKey(teamId);
      if (!teamId || seenIds.has(identity) || teamsMatchSelection(teamId, teamSelected)) return;
      seenIds.add(identity);
      const rosterTeam = teamsForSelector.find((team) => getTeamIdentityKey(team.uniqueId) === identity);
      teamsFromGames.push(
    rosterTeam ?? {
      label,
      league,
      uniqueId: teamId,
      id: teamId,
      teamLogo: '',
      teamCommonName: label,
      abbrev: '',
      updateDate: '',
    },
      );
    };
    for (const day in allGames) {
      if (!Object.hasOwn(allGames, day)) continue;
      if (monthFilter.length > 0) {
        const year = new Date(day).getFullYear();
        const month = new Date(day).toLocaleString('default', { month: 'long' });
        const monthKey = `${month} ${year}`;
        if (!monthFilter.includes(monthKey)) continue;
      }

      const dayGames = allGames[day];
      if (!Array.isArray(dayGames)) continue;

      dayGames.forEach((game) => {
        const { homeTeam, awayTeam, league, homeTeamId, awayTeamId } = game;
        if (homeTeam) addOpponent(homeTeamId, homeTeam, league);
        if (awayTeam) addOpponent(awayTeamId, awayTeam, league);
      });
    }
    return teamsFromGames.sort((a, b) => a.label.localeCompare(b.label));
  }, [games, results, teamSelected, monthFilter, teamsForSelector, showPreviousScores]);

  const showTeamFilter = uniqueTeamsFromGames.length > 1;

  const teamAccordionLabel = useMemo(() => {
    const selectedTeam = teamSelected ? teamsForSelector.find((t) => t.uniqueId === teamSelected) : null;
    const { prefix, value } = getFilterAccordionLabel({
      prefix: translateFilterLabel('league_team'),
      fallbackLabel: translateFilterLabel('league_team'),
      activeFilter: leagueOfSelectedTeam,
      selectedTeam,
      expanded: isTeamAccordionOpen,
    });
    if (value) {
      return (
        <span>
          {prefix} :{' '}
          <i>
            <b>{value}</b>
          </i>
        </span>
      );
    }
    return prefix;
  }, [teamSelected, teamsForSelector, leagueOfSelectedTeam, isTeamAccordionOpen]);

  const dateAccordionLabel = useMemo(() => {
    const selectedMonth = monthFilter.length > 0 ? monthFilter[0] : '';
    const { prefix, value } = getFilterAccordionLabel({
      prefix: translateFilterLabel('date'),
      fallbackLabel: translateFilterLabel('date'),
      activeFilter: selectedMonth || undefined,
      selectedTeam: null,
      expanded: isDateAccordionOpen,
    });
    if (value) {
      return (
        <span>
          {prefix} :{' '}
          <i>
            <b>{value}</b>
          </i>
        </span>
      );
    }
    return prefix;
  }, [monthFilter, isDateAccordionOpen]);

  const display = () => {
    const leagues = leaguesAvailable || [];

    const dataTeams = {
      i: 'teams',
      items: selectableTeamsForSelector,
      itemsSelectedIds: [],
      itemSelectedId: teamSelected,
    };

    const dataTeamsFilter = {
      i: 'teamsFilter',
      items: [{ ...allOption, label: translateWord('all'), uniqueId: '' }, ...uniqueTeamsFromGames],
      itemsSelectedIds: [],
      itemSelectedId: teamFilter,
    };

    const showSingleColumn = visibleGamesByMonth.length <= 1;
    const widthStyle = showSingleColumn ? '50%' : '100%';

    const columnsData: ColumnData[] = visibleGamesByMonth.map(({ month, games }) => ({
      title: month,
      key: month,
      content: games.map((game, index) => {
        const gameId = game._id ?? randomNumber(999999);
        return (
          <CardLarge
            key={gameId}
            data={game}
            numberSelected={1}
            showButtons={true}
            showDate={true}
            animateEntry={true}
            delay={index * 15}
          />
        );
      }),
    }));

    return (
      <div>
        <ThemedView>
          <div
            style={{
              width: '100%',
              margin: '0 auto',
              alignContent: 'center',
              position: 'sticky',
              top: 0,
              zIndex: 10,
            }}
          >
            <ThemedView style={{ backgroundColor }}>
              <PageHeader
                rightElement={
                  <PreviousScoreToggle value={showPreviousScores} onValueChange={handlePreviousScoreToggle} />
                }
              />
              <div style={{ width: '100%', padding: width < ACCORDION_MAX_WIDTH ? 0 : 10, boxSizing: 'border-box' }}>
                <FilterAccordion
                  label={teamAccordionLabel}
                  defaultOpen={true}
                  onExpandedChange={setIsTeamAccordionOpen}
                >
                  <ThemedElements style={{ width: '100%' }}>
                    <FilterSlider
                      selectedFilter={leagueOfSelectedTeam}
                      onFilterChange={handleLeagueSelectionChange}
                      data={leagues.map((l) => ({
                        label: translateLeague(l),
                        value: l,
                      }))}
                    />
                  </ThemedElements>
                  <ThemedElements style={{ marginTop: 10, marginBottom: 10 }}>
                    <Separator />
                  </ThemedElements>
                  <div
                    style={
                      isSmallDevice
                        ? { width: '100%' }
                        : { display: 'flex', flexDirection: 'row', alignItems: 'stretch', width: '100%' }
                    }
                  >
                    <div style={{ width: isSmallDevice || !showTeamFilter ? '100%' : '50%' }}>
                      <TeamFilter
                        icon={<Ionicons name="search" size={24} color="white" />}
                        selectorData={dataTeams}
                        onSelectorChange={handleTeamSelectionChange}
                        selectorPlaceholder={translateWord('filterTeams')}
                        isClearable={false}
                        filterData={selectableTeamsForSelector.map((t) => ({
                          label: t.label === 'All' ? translateWord('all') : t.label,
                          value: t.uniqueId,
                        }))}
                        selectedFilter={teamSelected}
                        onFilterChange={handleTeamSelectionChange}
                        favoriteValues={favoriteTeams}
                      />
                    </div>

                    {showTeamFilter && (
                      <div style={{ width: isSmallDevice ? '100%' : '50%' }}>
                        <TeamFilter
                          icon={
                            <span
                              style={{
                                color: Colors[colorScheme ?? 'light'].text,
                                fontWeight: 'bold',
                                fontSize: 18,
                              }}
                            >
                              VS
                            </span>
                          }
                          selectorData={dataTeamsFilter}
                          onSelectorChange={handleTeamFilterChange}
                          selectorPlaceholder={translateWord('filterTeams')}
                          isClearable={false}
                          filterData={[
                            { label: translateWord('all'), value: '' },
                            ...uniqueTeamsFromGames.map((t) => ({ label: t.label, value: t.uniqueId })),
                          ]}
                          selectedFilter={teamFilter}
                          onFilterChange={handleTeamFilterChange}
                          favoriteValues={favoriteTeams}
                        />
                      </div>
                    )}
                  </div>
                </FilterAccordion>
                {visibleGamesByMonth.length > 1 && (
                  <FilterAccordion
                    label={dateAccordionLabel}
                    defaultOpen={width >= ACCORDION_MAX_WIDTH}
                    onExpandedChange={setIsDateAccordionOpen}
                  >
                    <ThemedElements style={{ width: '100%' }}>
                    <FilterSlider
                      disableSort={true}
                      selectedFilter={monthFilter.length > 0 ? monthFilter[0] : 'ALL'}
                      onFilterChange={(value) => {
                        setMonthFilter(value === 'ALL' ? [] : [value]);
                        scrollToTopIfNeeded();
                      }}
                      data={[
                        { label: translateWord('all'), value: 'ALL' },
                        ...visibleGamesByMonth.map((m) => ({ label: m.month, value: m.month })),
                      ]}
                      style={{ backgroundImage: 'none', backgroundColor: 'transparent' } as any}
                      itemStyle={{ borderWidth: 1, borderColor: 'transparent' }}
                      selectedItemStyle={{
                        backgroundColor: selectedBackgroundColor,
                        borderWidth: 1,
                        borderColor: selectedBackgroundColor,
                      }}
                      textStyle={{
                        fontFamily:
                          '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
                        fontSize: 14,
                        textTransform: 'capitalize',
                      }}
                      selectedTextStyle={{
                        color: colorScheme === 'light' ? '#ffffff' : '#ecedee',
                        fontWeight: 'bold',
                      }}
                    />
                    </ThemedElements>
                  </FilterAccordion>
                )}
                {(visibleGamesByMonth.length > 1 ? isDateAccordionOpen : isTeamAccordionOpen) ? (
                  <ThemedElements style={{ paddingTop: 10, paddingBottom: 10 }}>
                    <Separator />
                  </ThemedElements>
                ) : null}
              </div>
            </ThemedView>
          </div>
          {displayContent(columnsData, widthStyle)}
        </ThemedView>
      </div>
    );
  };

  const displayContent = (columnsData: ColumnData[], widthStyle: string) => {
    if (Object.keys(games).length === 0) {
      return (
        <div>
          <LoadingView />
        </div>
      );
    }

    if (visibleGamesByMonth.length === 0) {
      const today = new Date().toISOString().split('T')[0];
      const gameKeys2 = Object.keys(games);
      // If the user has filtered to a specific team (not "All"), offer a way to
      // switch back to the "All" option when the retry cooldown is active.
      const isFiltered = teamSelected !== 'all' && teamSelected !== '';
      const showAllHandler = isFiltered ? () => handleTeamSelectionChange('all') : undefined;
      // "Enable history" button rendered INSIDE NoResults (above the text),
      // once the 'closest' route has confirmed a previousDate.
      const showHistoryButton = hasPreviousHistory && !showPreviousScores && !isLoading;
      const historyProps = {
        showHistoryButton,
        onEnableHistory: () => handlePreviousScoreToggle(true),
      };
      if (
        !games ||
        (gameKeys2.length === 1 && gameKeys2[0] === today && (games[today]?.[0]?.updateDate ?? '') === '')
      ) {
        return (
          <div style={{ opacity: isLoading ? 0.5 : 1, transition: 'opacity 0.3s' }}>
            <br />
            <NoResults onShowAll={showAllHandler} {...historyProps} />
          </div>
        );
      }
      return (
        <div style={{ opacity: isLoading ? 0.5 : 1, transition: 'opacity 0.3s' }}>
          <br />
          <NoResults onShowAll={showAllHandler} {...historyProps} />
        </div>
      );
    }

    const filteredMonths =
      monthFilter.length > 0 ? visibleGamesByMonth.filter((m) => monthFilter.includes(m.month)) : visibleGamesByMonth;

    return (
      <div style={{ opacity: isLoading ? 0.5 : 1, transition: 'opacity 0.3s' }}>
        {filteredMonths.map(({ month, games }, i) => (
          <div key={month} ref={(el) => (accordionRefs.current[i] = el)} style={{ width: '100%', margin: '0 auto' }}>
            <Accordion
              filter={month}
              i={i}
              gamesFiltred={games}
              open={monthFilter.length > 0 || (monthToFocusIndex !== -1 ? i === monthToFocusIndex : i === 0)}
              showDate={true}
              showTime={true}
              isCounted={true}
              filtersHeaderHeight={stickyFiltersHeight}
            />
          </div>
        ))}
      </div>
    );
  };

  const removeOldGames = (games: FilterGames) => {
    const today = new Date().toISOString().split('T')[0];
    const keys = Object.keys(games);
    keys.forEach((key) => {
      if (key < today) {
        delete games[key];
      }
    });
    return games;
  };

  const getGamesFromApi = async (seq?: number, signal?: AbortSignal): Promise<void> => {
    const isStale = () => seq !== undefined && fetchSequenceRef.current !== seq;

    if (teamSelected && teamSelected.length !== 0) {
      setIsLoading(true);
      try {
        // --- Stale-while-revalidate: show cached results immediately ---
        // The cron (fetchAndApplyScores) already keeps backend results fresh.
        // Display the last known results instantly instead of waiting for the
        // potentially slow live-score refresh, then update in the background.
        let resultsCacheKey = '';
        if (showPreviousScores) {
          resultsCacheKey = `scheduleResults_${teamSelected === 'all'
            ? 'league:' + (localStorage.getItem('leagueSelected') || leaguesAvailable[0])
            : 'team:' + teamSelected}`;
          const cachedResults = getCache<FilterGames>(resultsCacheKey);
          if (cachedResults && Object.keys(cachedResults).length > 0) {
            if (isStale()) return;
            setResults(cachedResults);
          }
        }

        let scheduleData: FilterGames;
        const scheduleDataStored = getCache<FilterGames>('scheduleData') || {};
        const scheduleKeys = Object.keys(scheduleDataStored);
        let thisLeagueTeams = structuredClone(leagueTeams);
        if (scheduleKeys.length > 0) {
          const scheduleTeam = scheduleDataStored[scheduleKeys[0]]?.[0]?.teamSelectedId;
          const scheduleLeague = scheduleDataStored[scheduleKeys[0]]?.[0]?.league;
          const selectedTeamIds = getTeamIdsForSelection(teamSelected);

          if (
            selectedTeamIds.includes(scheduleTeam) ||
            (teamSelected === 'all' && scheduleLeague?.toUpperCase() === leagueOfSelectedTeam?.toUpperCase())
          ) {
            if (isStale()) return;
            setGames(removeOldGames(scheduleDataStored));
            setGamesTeamIds(selectedTeamIds);
          } else {
            if (isStale()) return;
            setGames({});
          }
        }
        let selectionLeague = '';
        if (teamSelected === 'all') {
          const storedLeague = localStorage.getItem('leagueSelected');
          selectionLeague = storedLeague || leaguesAvailable[0];
          const smallScheduleData = await smallFetchRemainingGamesByLeague(selectionLeague, signal);
          if (isStale()) return;
          saveCache('scheduleData', smallScheduleData);
          setGames(removeOldGames(smallScheduleData));
          setGamesTeamIds(['all']);
          setleagueOfSelectedTeam(selectionLeague);
          const remainingScheduleData = await fetchRemainingGamesByLeague(
            selectionLeague,
            undefined,
            50,
            undefined,
            true,
            signal,
          );
          if (isStale()) return;
          scheduleData = mergeGames(smallScheduleData, remainingScheduleData);
        } else {
          scheduleData = await fetchRemainingGamesByTeam(teamSelected, undefined, signal);
          if (isStale()) return;
        }
        setLeagueTeams(thisLeagueTeams);
        const storedLeagues = getCache<string[]>('leaguesSelected');
        if (storedLeagues && storedLeagues.length > 0) {
          setLeaguesAvailable(storedLeagues);
        } else {
          fetchLeagues(setLeaguesAvailable);
        }
        if (Object.keys(scheduleData).length === 0) {
          const now = new Date().toISOString().split('T')[0];
          scheduleData[now] = [];
        }

        saveCache('scheduleData', scheduleData);

        if (isStale()) return;
        setGames(removeOldGames(scheduleData));
        setGamesTeamIds(getTeamIdsForSelection(teamSelected));

        // --- Background results refresh (non-blocking) ---
        // Games are already on screen. Fetch updated scores in the background
        // and replace the cached results once the refresh completes.
        if (showPreviousScores && resultsCacheKey) {
          const refreshResults = async () => {
            try {
              let freshResults: FilterGames = {};
              if (teamSelected === 'all') {
                freshResults = await fetchResultsByLeague(selectionLeague, undefined, undefined, signal);
              } else {
                freshResults = await fetchResultsByTeam(teamSelected, undefined, signal);
              }
              if (isStale()) return;
              setResults(freshResults);
              saveCache(resultsCacheKey, freshResults);
            } catch (error) {
              if (signal?.aborted) return;
              console.error('Background results refresh failed:', error);
            }
          };
          void refreshResults();
        }
      } catch (error) {
        // Aborted requests are expected when the user switches teams quickly.
        if (signal?.aborted) return;
        console.error('fetch games failed, using cached schedule if available', error);
        const scheduleData = getCache<FilterGames>('scheduleData');
        if (scheduleData) {
          if (isStale()) return;
          setGames(scheduleData);
          setGamesTeamIds(getTeamIdsForSelection(teamSelected));
        }
      } finally {
        if (isStale()) return;
        setIsLoading(false);
      }
    } else {
      // if no team selected yet, try to restore cached schedule so UI can show something
      const scheduleDataRaw = getCache<FilterGames>('scheduleData');
      if (scheduleDataRaw) {
        try {
          if (isStale()) return;
          setGames(scheduleDataRaw);
        } catch (e) {
          console.error('cached schedule parse failed', e);
        }
      }
    }
  };
  getGamesFromApiRef.current = (seq, signal) => getGamesFromApi(seq, signal);

  return (
    <ThemedView style={{ flex: 1 }}>
      <ScrollView
        ref={scrollViewRef}
        onScroll={(event) => ActionButtonRef.current?.handleScroll(event)}
        scrollEventThrottle={16}
      >
        {display()}
      </ScrollView>
      <ActionButton ref={ActionButtonRef} scrollViewRef={scrollViewRef} />
    </ThemedView>
  );
}
