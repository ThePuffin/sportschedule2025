import DateRangePicker from '@/components/DatePicker';
import FilterAccordion, { ACCORDION_MAX_WIDTH } from '@/components/FilterAccordion';
import HomeGameToggle, { HomeGameFilter } from '@/components/HomeGameToggle';
import PageHeader from '@/components/PageHeader';
import { ThemedElements } from '@/components/ThemedElements';
import { ThemedView } from '@/components/ThemedView';
import { maxTeamsNumber } from '@/constants/Constants';
import { useAuth } from '@/context/AuthContext';
import { useHorizontalScroll } from '@/context/HorizontalScrollContext';
import { useNativeCalendarSyncSettings } from '@/hooks/useNativeCalendarSync';
import { useThemeColor } from '@/hooks/useThemeColor';
import {
  fetchDateRangeFromApi,
  fetchSelectableTeams,
  fetchTeams,
  getCanonicalTeamId,
  getCache,
  getOlympicTeamIds,
  groupOlympicTeams,
  restrictToSelectableTeams,
  saveCache,
  teamsMatchSelection,
} from '@/utils/fetchData';
import { syncToFirestore } from '@/utils/syncService';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  Alert,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import Accordion from '../../components/Accordion';
import { ActionButton, ActionButtonRef } from '../../components/ActionButton';
import FilterSlider from '../../components/FilterSlider';
import GamesSelected from '../../components/GamesSelected';
import LoadingView from '../../components/LoadingView';
import Separator from '../../components/Separator';
import TeamReorderSelector from '../../components/TeamReorderSelector';
import { addDays, readableDate } from '../../utils/date';
import { getNextHomeGameFilter, getPreviousHomeGameFilter } from '../../utils/homeGameFilter';
import { emitGameSelectionChanged } from '../../utils/gameSelectionEvents';
import { FilterGames, GameFormatted, Team } from '../../utils/types';
import { getFilterAccordionLabel, translateFilterLabel, translateWord } from '../../utils/utils';
import { getClosestCalendarGameId } from '@/utils/calendarScrollTarget';
const EXPO_PUBLIC_API_BASE_URL =
  process.env.EXPO_PUBLIC_API_BASE_URL ?? 'https://sportschedule2025backend.onrender.com';

/**
 * Two games are considered identical when they share both teams AND the exact
 * UTC kick-off hour — so doubleheader Game 1 / Game 2 stay distinguishable.
 */
const isSameGame = (a: GameFormatted, b: GameFormatted) => {
  const sameTeams = a.homeTeamId === b.homeTeamId && a.awayTeamId === b.awayTeamId;
  if (!sameTeams) return false;

  const d1 = new Date(a.startTimeUTC);
  const d2 = new Date(b.startTimeUTC);
  return (
    d1.getUTCFullYear() === d2.getUTCFullYear() &&
    d1.getUTCMonth() === d2.getUTCMonth() &&
    d1.getUTCDate() === d2.getUTCDate() &&
    d1.getUTCHours() === d2.getUTCHours()
  );
};

export default function Calendar() {
  const { user, firestoreReady } = useAuth();
  const {
    isSyncEnabled,
    isSyncing,
    isReady: isCalendarSyncReady,
    isAvailable: isCalendarSyncAvailable,
    errorMessage: calendarSyncError,
    toggleCalendarSync,
    downloadAllFavoritesIcs,
  } = useNativeCalendarSyncSettings();
  const { isScrollingHorizontally } = useHorizontalScroll();
  const iconColor = useThemeColor({}, 'text');
  const backgroundColor = useThemeColor({ light: '#F0F0F0', dark: '#121212' }, 'background');
  const modalBackgroundColor = useThemeColor({ light: '#ffffff', dark: '#000' }, 'background');
  const textColor = useThemeColor({}, 'text');
  const { width } = useWindowDimensions();
  const isSmallDevice = width < 768;
  // Filter sections collapse into accordions on phones AND tablets (portrait), so the
  // games list keeps enough vertical room on smaller screens
  const useFilterAccordion = width < ACCORDION_MAX_WIDTH;
  const [games, setGames] = useState<FilterGames>({});
  const [teams, setTeams] = useState<Team[]>([]);
  /**
   * Teams a user may add to the Calendar (`GET /teams?minGames=…`). Kept apart
   * from `teams`, which stays the full catalog: it resolves stored selections
   * and enriches displayed games, and **opponents must keep showing every team**
   * regardless of how many games it has.
   */
  const [selectableTeams, setSelectableTeams] = useState<Team[]>([]);
  const [teamsSelected, setTeamsSelected] = useState<string[]>([]);
  const [gamesSelected, setGamesSelected] = useState<GameFormatted[]>([]);
  const [bulkSelectedGames, setBulkSelectedGames] = useState<GameFormatted[]>([]);
  const [homeGameVisibility, setHomeGameVisibility] = useState<HomeGameFilter>('all');

  const scrollViewRef = useRef<ScrollView>(null);
  const ActionButtonRef = useRef<ActionButtonRef>(null);
  const [focusCount, setFocusCount] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [stickyHeaderHeight, setStickyHeaderHeight] = useState(0);
  const fetchSequenceRef = useRef(0);
  const [allowedLeagues, setAllowedLeagues] = useState<string[]>([]);
  const [reorderModalVisible, setReorderModalVisible] = useState(false);
  const isInternalChange = useRef(false);
  const [tempTeams, setTempTeams] = useState<string[]>([]);
  const [hiddenTeams, setHiddenTeams] = useState<string[]>([]);
  const [gamesModalVisible, setGamesModalVisible] = useState(false);
  const [calendarOptionsModalVisible, setCalendarOptionsModalVisible] = useState(false);
  const isRestoringSelectionRef = useRef(false);
  const isScrollingHorizontallyRef = useRef(isScrollingHorizontally);
  const abortControllerRef = useRef<AbortController | null>(null);
  const [isTeamAccordionOpen, setIsTeamAccordionOpen] = useState(true);
  const [isDateAccordionOpen, setIsDateAccordionOpen] = useState(true);
  const [datepickerOpen, setDatepickerOpen] = useState(false);

  useEffect(() => {
    isScrollingHorizontallyRef.current = isScrollingHorizontally;
  }, [isScrollingHorizontally]);

  useEffect(() => {
    const updateLeagues = () => {
      const stored = getCache<string[]>('leaguesSelected');
      setAllowedLeagues(stored || []);
    };
    updateLeagues();
    if (globalThis.window !== undefined) {
      globalThis.window.addEventListener('leaguesUpdated', updateLeagues);
      return () => globalThis.window.removeEventListener('leaguesUpdated', updateLeagues);
    }
  }, []);

  const filteredTeamsSelected = useMemo(() => {
    if (allowedLeagues.length === 0) return teamsSelected;
    return teamsSelected.filter((teamId) => {
      const team = teams.find((t) => t.uniqueId === teamId);
      return team ? allowedLeagues.includes(team.league) : true;
    });
  }, [teamsSelected, allowedLeagues, teams]);

  useEffect(() => {
    setHiddenTeams((prev) => prev.filter((id) => filteredTeamsSelected.includes(id)));
  }, [filteredTeamsSelected]);

  const filteredGamesSelected = useMemo(() => {
    return gamesSelected.filter(
      (game) => game.isActive && (allowedLeagues.length === 0 || allowedLeagues.includes(game.league)),
    );
  }, [gamesSelected, allowedLeagues]);

  const teamsAvailableForReorder = useMemo(() => {
    const inAllowedLeagues =
      allowedLeagues.length === 0
        ? teams
        : teams.filter((t) => allowedLeagues.includes(t.league));
    // Already-selected teams stay available even if they dropped below the
    // threshold, so the reorder modal never loses a row the user still has.
    return restrictToSelectableTeams(
      inAllowedLeagues,
      selectableTeams,
      teamsSelected,
    );
  }, [teams, allowedLeagues, selectableTeams, teamsSelected]);

  const teamAccordionLabel = useMemo(() => {
    const labels =
      filteredTeamsSelected
        .filter((id) => !hiddenTeams.includes(id))
        .map((id) => {
          const team = teams.find((t) => t.uniqueId === id);
          return team ? team.abbrev : id;
        }) ?? [];
    const { prefix, value } = getFilterAccordionLabel({
      prefix: translateFilterLabel('team'),
      fallbackLabel: translateFilterLabel('team'),
      activeFilter: labels.join(', '),
      selectedTeam: null,
      expanded: isTeamAccordionOpen,
    });
    if (value) {
      return (
        <span
          style={{
            display: 'block',
            maxWidth: '100%',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {prefix} :{' '}
          <i>
            <b>{value}</b>
          </i>
        </span>
      );
    }
    return prefix;
  }, [filteredTeamsSelected, hiddenTeams, teams, isTeamAccordionOpen]);

  const initializeDateRange = async () => {
    const apiRange = await fetchDateRangeFromApi();
    const apiMinDate = apiRange.minDate ? new Date(apiRange.minDate) : new Date();
    const apiMaxDate = apiRange.maxDate ? new Date(apiRange.maxDate) : new Date(addDays(apiMinDate, 365));

    apiMinDate.setHours(0, 0, 0, 0);
    apiMaxDate.setHours(23, 59, 59, 999);

    const storedStartDate = localStorage.getItem('startDate');
    const storedEndDate = localStorage.getItem('endDate');

    let beginDate = storedStartDate ? new Date(storedStartDate) : new Date();
    let endDate = storedEndDate ? new Date(storedEndDate) : new Date(addDays(beginDate, 15));

    if (beginDate < apiMinDate) {
      beginDate = new Date(apiMinDate);
    }

    if (endDate > apiMaxDate) {
      endDate = new Date(apiMaxDate);
    }

    if (beginDate > endDate) {
      endDate = new Date(addDays(beginDate, 15));
      if (endDate > apiMaxDate) endDate = new Date(apiMaxDate);
    }

    beginDate.setHours(0, 0, 0, 0);
    endDate.setHours(23, 59, 59, 999);

    const startStr = beginDate.toISOString();
    const endStr = endDate.toISOString();

    if (startStr !== storedStartDate) {
      localStorage.setItem('startDate', startStr);
    }
    if (endStr !== storedEndDate) {
      localStorage.setItem('endDate', endStr);
    }

    if (startStr !== storedStartDate || endStr !== storedEndDate) {
      setDateRange({
        startDate: beginDate,
        endDate: endDate,
      });
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      abortControllerRef.current = new AbortController();
      getGamesFromApi(startStr, endStr, abortControllerRef.current.signal);
    }
  };

  const [dateRange, setDateRange] = useState({
    startDate: new Date(localStorage.getItem('startDate') || new Date().toISOString()),
    endDate: new Date(localStorage.getItem('endDate') || new Date(addDays(new Date(), 15)).toISOString()),
  });

  const dateAccordionLabel = useMemo(() => {
    const startLabel = dateRange.startDate.toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
    const endLabel = dateRange.endDate.toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
    const period = `${startLabel} - ${endLabel}`;
    const { prefix, value } = getFilterAccordionLabel({
      prefix: translateWord('selectYourDates'),
      fallbackLabel: translateWord('selectYourDates'),
      activeFilter: period,
      selectedTeam: null,
      expanded: isDateAccordionOpen,
    });
    if (value) {
      return (
        <span
          style={{
            display: 'block',
            maxWidth: '100%',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {prefix} :{' '}
          <i>
            <b>{value}</b>
          </i>
        </span>
      );
    }
    return prefix;
  }, [dateRange, isDateAccordionOpen]);

  const visibleGamesByDate = useMemo(() => {
    if (!games || Object.keys(games).length === 0) return [];

    const startStr = readableDate(dateRange.startDate);
    const endStr = readableDate(dateRange.endDate);

    return Object.keys(games)
      .sort((a, b) => a.localeCompare(b))
      .filter((date) => date >= startStr && date <= endStr)
      .map((date) => {
        const dayGames = Array.isArray(games[date]) ? games[date] : [];
        const gamesForDate = dayGames.filter(
          (g) =>
            g.isActive !== false &&
            filteredTeamsSelected.some((teamId) => teamsMatchSelection(g.teamSelectedId, teamId)) &&
            !hiddenTeams.some((teamId) => teamsMatchSelection(g.teamSelectedId, teamId)),
        );
        return { date, gamesForDate };
      })
      .filter(({ gamesForDate }) => gamesForDate.length > 0);
  }, [games, dateRange.startDate, dateRange.endDate, filteredTeamsSelected, hiddenTeams]);

  const scrollTargetId = useMemo(() => {
    const visibleGames = visibleGamesByDate.flatMap(({ gamesForDate }) =>
      gamesForDate.filter((g) => {
        if (homeGameVisibility === 'all') return true;
        const isHomeGame = g.teamSelectedId === g.homeTeamId;
        return homeGameVisibility === 'home' ? isHomeGame : !isHomeGame;
      }),
    );
    return getClosestCalendarGameId(visibleGames);
  }, [visibleGamesByDate, homeGameVisibility]);

  const storeTeamsSelected = useCallback(
    async (teamsSelectedIds: string[], teamsList?: Team[], syncToDB: boolean = true) => {
      const listToSearch = teamsList && teamsList.length > 0 ? teamsList : teams;
      const filteredTeams = Array.from(
        new Set(
          teamsSelectedIds
            .filter(Boolean)
            .map((teamId) => getCanonicalTeamId(teamId, listToSearch)),
        ),
      ).slice(0, maxTeamsNumber);
      setTeamsSelected(filteredTeams);
      const selectedTeams = filteredTeams
        .map((teamId) => {
          const team = listToSearch.find((team) => team.uniqueId === teamId);
          return team;
        })
        .filter(Boolean);

      if (selectedTeams.length !== 0) {
        saveCache('teamsSelected', selectedTeams);
      }

      const newGamesSelection = gamesSelected.filter(
        (game) =>
          filteredTeams.some(
            (teamId) =>
              teamsMatchSelection(game.homeTeamId, teamId) ||
              teamsMatchSelection(game.awayTeamId, teamId),
          ),
      );
      const selectionPruned = newGamesSelection.length !== gamesSelected.length;

      if (selectionPruned) {
        isInternalChange.current = true;
        setGamesSelected(newGamesSelection);
        saveCache('gameSelected', newGamesSelection);
        emitGameSelectionChanged();
        if (globalThis.window !== undefined && !isRestoringSelectionRef.current) {
          globalThis.window.dispatchEvent(new Event('gamesSelectedUpdated'));
        }
      }

      if (user && syncToDB) {
        // Debounced replication to Firestore; errors are handled gracefully inside syncService
        syncToFirestore(user.uid, {
          teamsSelected: filteredTeams,
          ...(selectionPruned && { gameSelected: newGamesSelection }),
        });
      }
    },
    [teams, gamesSelected, user],
  );

  const getSelectedTeams = useCallback(
    (allTeams: Team[] = [], shouldSyncDB: boolean = true) => {
      if (!allTeams.length) return;
      isRestoringSelectionRef.current = true;

      try {
        const cached = getCache<Team[]>('teamsSelected');
        let selection = cached?.length ? cached.map((t) => t.uniqueId) : [];

        if (selection.length === 0) {
          const favoriteTeams = getCache<string[]>('favoriteTeams')?.filter((team) => team !== '') || [];
          if (favoriteTeams.length) {
            for (const favTeamId of favoriteTeams) {
              const favoriteTeam = allTeams.find((team) =>
                getOlympicTeamIds(team.uniqueId).includes(favTeamId),
              );
              if (favoriteTeam) {
                selection.push(favoriteTeam.uniqueId);
              }
            }
          }
        }

        if (selection.length === 0) {
          setTempTeams([]);
          setReorderModalVisible(true);
          storeTeamsSelected([], allTeams, shouldSyncDB);
          return;
        }

        storeTeamsSelected(selection, allTeams, shouldSyncDB);
      } finally {
        isRestoringSelectionRef.current = false;
      }
    },
    [storeTeamsSelected],
  );

  const getStoredGames = useCallback(() => {
    const storedGamesDataRaw = getCache<FilterGames>('gamesData');
    if (!storedGamesDataRaw || !Object.keys(storedGamesDataRaw).length) return {};

    const begindateStr = dateRange.startDate.toISOString().split('T')[0];

    const filteredGamesData = Object.fromEntries(
      Object.entries(storedGamesDataRaw).filter(([date]) => date >= begindateStr),
    );

    return filteredGamesData;
  }, [dateRange.startDate]);

  const getStoredTeams = useCallback(() => {
    isRestoringSelectionRef.current = true;

    try {
      // Try to fetch the global teams list from cache if state is empty
      const allTeams = groupOlympicTeams(teams.length > 0 ? teams : getCache<Team[]>('teams') || []);

      if (allTeams.length > 0) {
        if (teams.length === 0) {
          setTeams(allTeams);
        }
        // Delegate selection logic (DB -> Favorites -> Random) to getSelectedTeams
        getSelectedTeams(allTeams, false); // false = don't sync to DB on load

        setGames(getStoredGames() as FilterGames);

        const storedGamesSelected = getCache<GameFormatted[]>('gameSelected') ?? [];
        setGamesSelected(storedGamesSelected);
      }
    } finally {
      isRestoringSelectionRef.current = false;
    }
  }, [teams, getSelectedTeams, getStoredGames]);
  const getStoredTeamsRef = useRef(getStoredTeams);
  getStoredTeamsRef.current = getStoredTeams;

  const getTeamsFromApi = useCallback(async (): Promise<Team[]> => {
    try {
      const allTeams = groupOlympicTeams(await fetchTeams());
      saveCache('teams', allTeams);
      getSelectedTeams(allTeams, false);
      return allTeams;
    } catch (error: unknown) {
      console.error(error);
      return [];
    }
  }, [getSelectedTeams]);
  const getTeamsFromApiRef = useRef(getTeamsFromApi);
  getTeamsFromApiRef.current = getTeamsFromApi;

  const getGamesFromApi = useCallback(
    async (
      startDate: string | undefined = undefined,
      endDate: string | undefined = undefined,
      signal?: AbortSignal,
    ): Promise<void> => {
      if (teamsSelected && teamsSelected.length !== 0) {
        const seq = ++fetchSequenceRef.current;
        setIsLoading(true);
        let start = readableDate(dateRange.startDate);
        let end = readableDate(dateRange.endDate);
        if (startDate && endDate) {
          start = readableDate(new Date(startDate));
          end = readableDate(new Date(endDate));
        }

        try {
          const expandedTeamIds = Array.from(new Set(teamsSelected.flatMap(getOlympicTeamIds)));
          const response = await fetch(
            `${EXPO_PUBLIC_API_BASE_URL}/games/filter?startDate=${start}&endDate=${end}&teamSelectedIds=${expandedTeamIds.join(',')}`,
            { signal },
          );
          if (signal?.aborted || fetchSequenceRef.current !== seq) return;
          const gamesData = await response.json();
          if (signal?.aborted || fetchSequenceRef.current !== seq) return;
          saveCache('gamesData', gamesData);
          setGames(gamesData);
        } catch (error: unknown) {
          if (signal?.aborted) return;
          console.error(error);
        } finally {
          if (fetchSequenceRef.current === seq) {
            setIsLoading(false);
          }
        }
      }
    },
    [teamsSelected, dateRange],
  );
  const initializeDateRangeRef = useRef(initializeDateRange);
  initializeDateRangeRef.current = initializeDateRange;
  const hasInitializedCalendarRef = useRef(false);

  const handleDateChange = async (startDate: Date, endDate: Date) => {
    setGames({});
    const start = startDate.toISOString();
    const end = endDate.toISOString();
    localStorage.setItem('startDate', start);
    localStorage.setItem('endDate', end);

    // Abort any in-flight request from a previous date range change so a quick
    // switch does not pile up HTTP calls on the server.
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    abortControllerRef.current = new AbortController();

    await getGamesFromApi(start, end, abortControllerRef.current.signal);
    setDateRange({ startDate, endDate });

    const startStr = readableDate(startDate);
    const endStr = readableDate(endDate);

    const newGamesSelection = gamesSelected.filter((gameSelected) => {
      return gameSelected.gameDate >= startStr && gameSelected.gameDate <= endStr;
    });
    setGamesSelected(newGamesSelection);
    saveCache('gameSelected', newGamesSelection);
    emitGameSelectionChanged();
    if (globalThis.window !== undefined) {
      globalThis.window.dispatchEvent(new Event('gamesSelectedUpdated'));
    }

    if (user) {
      // Debounced replication to Firestore; errors are handled gracefully inside syncService
      syncToFirestore(user.uid, {
        startDate: start,
        endDate: end,
        gameSelected: newGamesSelection,
      });
    }
  };

  const handleGamesSelection = useCallback(
    async (game: GameFormatted) => {
      let newSelection = [...gamesSelected];

      const isMatch = (g: GameFormatted) => isSameGame(g, game);

      const wasAdded = gamesSelected.some(isMatch);

      if (wasAdded) {
        newSelection = newSelection.filter((g) => !isMatch(g));
      } else {
        if (gamesSelected.length >= 10) {
          return;
        }
        newSelection.push(game);
        newSelection = newSelection.sort((a: GameFormatted, b: GameFormatted) => {
          return new Date(a.startTimeUTC).getTime() - new Date(b.startTimeUTC).getTime();
        });
      }

      setGamesSelected(newSelection);
      saveCache('gameSelected', newSelection);
      emitGameSelectionChanged();
      if (globalThis.window !== undefined) {
        globalThis.window.dispatchEvent(new Event('gamesSelectedUpdated'));
      }

      if (user) {
        // Debounced replication to Firestore; errors are handled gracefully inside syncService
        syncToFirestore(user.uid, { gameSelected: newSelection });
      }
    },
    [gamesSelected, user],
  );

  const handleOpenReorder = () => {
    const availableIds = new Set(teamsAvailableForReorder.map((t) => t.uniqueId));
    const validTeams = teamsSelected.filter((id) => availableIds.has(id));
    setTempTeams(validTeams);
    setReorderModalVisible(true);
  };

  const handleSaveReorder = () => {
    storeTeamsSelected(tempTeams);
    setReorderModalVisible(false);
  };

  const handleRemoveGameSelection = useCallback(
    async (game: GameFormatted) => {
      const newSelection = gamesSelected.filter((g) => !isSameGame(g, game));
      if (newSelection.length === gamesSelected.length) return;

      setGamesSelected(newSelection);
      saveCache('gameSelected', newSelection);
      emitGameSelectionChanged();
      if (globalThis.window !== undefined) {
        globalThis.window.dispatchEvent(new Event('gamesSelectedUpdated'));
      }

      if (user) {
        // Debounced replication to Firestore; errors are handled gracefully inside syncService
        syncToFirestore(user.uid, { gameSelected: newSelection });
      }
    },
    [gamesSelected, user],
  );

  const isBulkSelected = useCallback(
    (game: GameFormatted) => bulkSelectedGames.some((selected) => isSameGame(selected, game)),
    [bulkSelectedGames],
  );

  const handleToggleBulkSelection = useCallback((game: GameFormatted) => {
    setBulkSelectedGames((selectedGames) =>
      selectedGames.some((selected) => isSameGame(selected, game))
        ? selectedGames.filter((selected) => !isSameGame(selected, game))
        : [...selectedGames, game],
    );
  }, []);

  const handleRemoveBulkSelection = useCallback(async () => {
    if (bulkSelectedGames.length === 0) return;
    const newSelection = gamesSelected.filter(
      (game) => !bulkSelectedGames.some((selected) => isSameGame(selected, game)),
    );

    setGamesSelected(newSelection);
    setBulkSelectedGames([]);
    saveCache('gameSelected', newSelection);
    emitGameSelectionChanged();
    if (globalThis.window !== undefined) {
      globalThis.window.dispatchEvent(new Event('gamesSelectedUpdated'));
    }
    if (user) {
      syncToFirestore(user.uid, { gameSelected: newSelection });
    }
  }, [bulkSelectedGames, gamesSelected, user]);

  const handleClearGamesSelection = useCallback(async () => {
    setGamesSelected([]);
    setBulkSelectedGames([]);
    saveCache('gameSelected', []);
    emitGameSelectionChanged();
    if (globalThis.window !== undefined) {
      globalThis.window.dispatchEvent(new Event('gamesSelectedUpdated'));
    }

    if (user) {
      // Debounced replication to Firestore; errors are handled gracefully inside syncService
      syncToFirestore(user.uid, { gameSelected: [] });
    }
  }, [user]);

  const closeGamesModal = useCallback(() => {
    setGamesModalVisible(false);
    setBulkSelectedGames([]);
  }, []);

  const openCalendarOptions = useCallback(() => {
    closeGamesModal();
    setCalendarOptionsModalVisible(true);
  }, [closeGamesModal]);

  const handleExportAllFavorites = useCallback(async () => {
    setCalendarOptionsModalVisible(false);
    try {
      await downloadAllFavoritesIcs();
    } catch (error: unknown) {
      console.error('Failed to export bookmarked matches to ICS:', error);
      Alert.alert(translateWord('icsExportError'));
    }
  }, [downloadAllFavoritesIcs]);

  useEffect(() => {
    const refreshData = () => {
      if (isInternalChange.current) {
        isInternalChange.current = false;
        return;
      }
      if (isRestoringSelectionRef.current) {
        return;
      }
      getStoredTeams();
    };
    if (globalThis.window !== undefined) {
      globalThis.window.addEventListener('favoritesUpdated', refreshData);
      globalThis.window.addEventListener('gamesSelectedUpdated', refreshData);
      globalThis.window.addEventListener('teamsSelectedUpdated', refreshData);
      return () => {
        globalThis.window.removeEventListener('favoritesUpdated', refreshData);
        globalThis.window.removeEventListener('gamesSelectedUpdated', refreshData);
        globalThis.window.removeEventListener('teamsSelectedUpdated', refreshData);
      };
    }
  }, [getStoredTeams]);

  useEffect(() => {
    const updateDateRange = () => {
      const start = localStorage.getItem('startDate');
      const end = localStorage.getItem('endDate');
      if (start && end) {
        setDateRange({ startDate: new Date(start), endDate: new Date(end) });
        if (abortControllerRef.current) {
          abortControllerRef.current.abort();
        }
        abortControllerRef.current = new AbortController();
        getGamesFromApi(start, end, abortControllerRef.current.signal);
      }
    };
    if (globalThis.window !== undefined) {
      globalThis.window.addEventListener('dateRangeUpdated', updateDateRange);
      return () => globalThis.window.removeEventListener('dateRangeUpdated', updateDateRange);
    }
  }, [getGamesFromApi]);

  useEffect(() => {
    if (gamesModalVisible && filteredGamesSelected.length === 0) {
      closeGamesModal();
    }
  }, [filteredGamesSelected, gamesModalVisible, closeGamesModal]);

  const displayAccordions = () => {
    if (visibleGamesByDate.length === 0) return null;

    return visibleGamesByDate.map(({ date, gamesForDate }, index) => {
      const [year, month, day] = date.split('-').map(Number);
      const gameDate = new Date(year, month - 1, day);

      const formattedDate = gameDate.toLocaleDateString(undefined, {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });

      return (
        <div key={date} style={{ width: '100%', margin: '0 auto' }}>
          <Accordion
            filter={formattedDate}
            i={index}
            gamesFiltred={gamesForDate}
            open={true}
            showDate={false}
            gamesSelected={gamesSelected}
            onSelection={handleGamesSelection}
            filtersHeaderHeight={stickyHeaderHeight}
            homeGameVisibility={homeGameVisibility}
          />
        </div>
      );
    });
  };

  useEffect(() => {
    if (!firestoreReady || hasInitializedCalendarRef.current) return;
    hasInitializedCalendarRef.current = true;
    void initializeDateRangeRef.current();
    getStoredTeamsRef.current();
  }, [firestoreReady]);

  useEffect(() => {
    if (!scrollTargetId || isLoading || typeof document === 'undefined') return;

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let attempts = 0;

    const tryScroll = () => {
      if (cancelled) return;
      const el = document.getElementById(`game-${scrollTargetId}`);
      const hasLayout = el && el.getBoundingClientRect().height > 0;
      if (el && hasLayout && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
      attempts += 1;
      if (attempts < 6) {
        timer = setTimeout(tryScroll, 250);
      }
    };

    timer = setTimeout(tryScroll, 350);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [scrollTargetId, isLoading, focusCount]);

  useFocusEffect(
    useCallback(() => {
      setFocusCount((c) => c + 1);
    }, []),
  );

  useEffect(() => {
    if (!firestoreReady) return;
    async function fetchTeams() {
      const teamsData = await getTeamsFromApiRef.current();
      setTeams(teamsData);
    }
    fetchTeams();

    // Loaded alongside the catalog (both 24 h-cached) so the team picker is
    // restricted from the first render instead of flashing every team.
    let cancelled = false;
    fetchSelectableTeams()
      .then((selectable) => {
        if (!cancelled) setSelectableTeams(selectable);
      })
      .catch((error) => console.error(error));

    return () => {
      cancelled = true;
    };
  }, [firestoreReady]);

  // Refresh the local teams list when the background API refresh completes.
  useEffect(() => {
    const onTeamsUpdated = async () => {
      const teamsData = await getTeamsFromApi();
      setTeams(teamsData);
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
  }, [getTeamsFromApi]);

  const handleHomeGameToggle = useCallback((value: HomeGameFilter) => {
    setHomeGameVisibility(value);
  }, []);

  useEffect(() => {
    if (teamsSelected.length > 0) {
      // Abort the previous in-flight request before starting a new one so a
      // quick selection change does not pile up HTTP calls on the server.
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      abortControllerRef.current = new AbortController();
      async function fetchGames() {
        await getGamesFromApi(undefined, undefined, abortControllerRef.current!.signal);
      }
      fetchGames();
    }
  }, [teamsSelected, teams, getGamesFromApi]);

  // Cancel any in-flight request when the component unmounts so a superseded
  // request cannot update state after unmount.
  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  // Swipe gesture to cycle through home / all / away filters.
  // IMPORTANT: panHandlers are attached ONLY to the games-cards container
  // (see below), NOT to the root view — so swipes starting in the filter
  // zone (league/month/team sliders, date picker, buttons) can never
  // trigger a home/away filter change. Only swipes starting on the cards count.
  const swipePanResponder = useMemo(() => {
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_, gestureState) => {
        // Don't capture horizontal swipes if we're scrolling horizontally (e.g., in FilterSlider)
        if (isScrollingHorizontallyRef.current) {
          return false;
        }
        // Only capture horizontal swipes (ignore vertical scroll)
        return Math.abs(gestureState.dx) > 20 && Math.abs(gestureState.dx) > Math.abs(gestureState.dy) * 1.5;
      },
      onPanResponderRelease: (_, gestureState) => {
        if (gestureState.dx < -30) {
          // Swipe left → next filter
          handleHomeGameToggle(getNextHomeGameFilter(homeGameVisibility));
        } else if (gestureState.dx > 30) {
          // Swipe right → previous filter
          handleHomeGameToggle(getPreviousHomeGameFilter(homeGameVisibility));
        }
      },
    });
  }, [homeGameVisibility, handleHomeGameToggle]);

  return (
    <ThemedView style={{ flex: 1 }}>
      <ScrollView
        ref={scrollViewRef}
        onScroll={(event) => ActionButtonRef.current?.handleScroll(event)}
        scrollEventThrottle={16}
      >
        <div style={{ position: 'sticky', top: 0, zIndex: 10 }}>
          <ThemedView
            style={{ backgroundColor }}
            onLayout={(event) => {
              const nextHeight = Math.round(event.nativeEvent.layout.height);
              setStickyHeaderHeight((prev) => (prev === nextHeight ? prev : nextHeight));
            }}
          >
            <PageHeader
              rightElement={<HomeGameToggle value={homeGameVisibility} onValueChange={handleHomeGameToggle} />}
            />
            <div style={{ width: '100%', padding: useFilterAccordion ? 0 : 10, boxSizing: 'border-box' }}>
              <FilterAccordion label={teamAccordionLabel} defaultOpen={true} onExpandedChange={setIsTeamAccordionOpen}>
                <ThemedElements>
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'row',
                      width: '100%',
                      alignItems: 'center',
                      paddingLeft: 15,
                      paddingRight: 15,
                      boxSizing: 'border-box',
                    }}
                  >
                    <TouchableOpacity
                      onPress={handleOpenReorder}
                      style={{
                        position: 'relative',
                        width: 40,
                        height: 40,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        marginRight: 10,
                        backgroundColor,
                        borderWidth: 1,
                        borderColor: iconColor,
                        borderStyle: 'solid',
                        borderRadius: 20,
                        flexShrink: 0,
                        zIndex: 20, // stays above the slider, which extends underneath it
                      }}
                    >
                      <MaterialIcons name="playlist-add" size={24} color={iconColor} />
                    </TouchableOpacity>
                    <View style={{ flex: 1, marginLeft: -50, marginRight: -50 }}>
                      <FilterSlider
                        scrollPaddingLeft={50} // compensates the negative margins: chips rest at the same position
                        scrollPaddingRight={50}
                        fadeLeftInset={40} // playlist button spans the first 40px of the ScrollView
                        fadeRightInset={50} // bookmark button spans the last 50px of the ScrollView
                        multipleSelection={true}
                        disableSort={true}
                        data={filteredTeamsSelected
                          .map((id) => teams.find((t) => t.uniqueId === id))
                          .filter((t): t is Team => !!t)
                          .map((t) => ({ label: t.label, value: t.uniqueId }))}
                        selectedFilters={filteredTeamsSelected.filter((id) => !hiddenTeams.includes(id))}
                        onFilterChange={(val) => {
                          setHiddenTeams((prev) =>
                            prev.includes(val) ? prev.filter((id) => id !== val) : [...prev, val],
                          );
                        }}
                      />
                    </View>

                    <TouchableOpacity
                      disabled={filteredGamesSelected.length === 0}
                      onPress={() => filteredGamesSelected.length > 0 && setGamesModalVisible(true)}
                      style={{
                        position: 'relative',
                        width: 40,
                        height: 40,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        marginLeft: 10,
                        backgroundColor,
                        borderWidth: 1,
                        borderColor: iconColor,
                        borderStyle: 'solid',
                        borderRadius: 20,
                        flexShrink: 0,
                        zIndex: 20, // stays above the slider, which extends underneath it
                      }}
                    >
                      <Ionicons
                        name={filteredGamesSelected.length > 0 ? 'bookmarks' : 'bookmarks-outline'}
                        size={20}
                        color={iconColor}
                      />
                    </TouchableOpacity>
                  </div>
                </ThemedElements>
              </FilterAccordion>
              <FilterAccordion label={dateAccordionLabel} defaultOpen={true} onExpandedChange={setIsDateAccordionOpen}>
                <ThemedElements style={{ zIndex: 20 }}>
                  <div style={{ position: 'relative' }}>
                    <DateRangePicker
                      dateRange={dateRange}
                      onDateChange={handleDateChange}
                      onOpenChange={setDatepickerOpen}
                      title={translateWord('selectYourDates')}
                    />
                  </div>
                </ThemedElements>
              </FilterAccordion>
              {!useFilterAccordion || isDateAccordionOpen ? (
                <ThemedElements
                  style={
                    {
                      paddingTop: 10,
                      paddingBottom: 10,
                      zIndex: 50,
                      opacity: datepickerOpen ? 0 : 1,
                      transition: 'opacity 200ms ease-in-out',
                    } as any
                  }
                >
                  <Separator opacity={datepickerOpen ? 0 : undefined} />
                </ThemedElements>
              ) : null}
            </div>
          </ThemedView>
        </div>
        {!teamsSelected.length && <LoadingView />}
        <View {...swipePanResponder.panHandlers}>{displayAccordions()}</View>
      </ScrollView>
      <Modal
        animationType="slide"
        transparent={true}
        visible={reorderModalVisible}
        onRequestClose={() => setReorderModalVisible(false)}
      >
        <View style={styles.centeredView}>
          <View style={[styles.modalView, { backgroundColor: modalBackgroundColor }]}>
            <Text style={[styles.modalText, { color: textColor }]}>{translateWord('filterTeams')}</Text>
            <ScrollView style={{ width: '100%', maxHeight: 400 }}>
              <TeamReorderSelector
                teams={tempTeams}
                allTeams={teamsAvailableForReorder}
                maxTeams={9}
                onChange={setTempTeams}
                allowedLeagues={allowedLeagues}
              />
            </ScrollView>
            <View style={styles.buttonsContainer}>
              <Pressable style={[styles.button, styles.buttonCancel]} onPress={() => setReorderModalVisible(false)}>
                <Text style={styles.textStyle}>{translateWord('cancel')}</Text>
              </Pressable>
              <Pressable
                style={[styles.button, styles.buttonSave, { borderColor: textColor, borderWidth: 1 }]}
                onPress={handleSaveReorder}
              >
                <Text style={styles.textStyle}>{translateWord('register')}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
      <Modal
        animationType="fade"
        transparent={true}
        visible={gamesModalVisible}
        onRequestClose={closeGamesModal}
      >
        <Pressable style={styles.centeredView} onPress={closeGamesModal}>
          <Pressable
            style={[styles.modalView, { backgroundColor: modalBackgroundColor, maxHeight: '80%', minWidth: '75%' }]}
            onPress={(e) => e.stopPropagation()}
          >
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                width: '100%',
                marginBottom: 10,
                alignItems: 'center',
              }}
            >
              <View style={{ width: 30 }} />
              <Text style={[styles.modalText, { color: textColor, marginBottom: 0 }]}>
                {translateWord('favorites')}
              </Text>
              <TouchableOpacity accessibilityRole="button" onPress={closeGamesModal}>
                <Ionicons name="close" size={24} color={iconColor} />
              </TouchableOpacity>
            </View>
            <View style={styles.favoriteModalDeleteActions}>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={translateWord('addToCalendar')}
                disabled={gamesSelected.length === 0}
                onPress={openCalendarOptions}
                style={[
                  styles.favoriteModalDeleteButton,
                  { backgroundColor: '#3157A4' },
                  gamesSelected.length === 0 && { opacity: 0.4 },
                ]}
              >
                <Ionicons name="calendar" size={15} color="#fff" />
                <Text style={styles.favoriteModalDeleteButtonText}>{translateWord('addToCalendar')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={`${translateWord('deleteSelection')} (${bulkSelectedGames.length})`}
                disabled={bulkSelectedGames.length === 0}
                onPress={handleRemoveBulkSelection}
                style={[
                  styles.favoriteModalDeleteButton,
                  { backgroundColor: '#ef4444' },
                  bulkSelectedGames.length === 0 && { opacity: 0.4 },
                ]}
              >
                <Ionicons name="trash" size={15} color="#fff" />
                <Text style={styles.favoriteModalDeleteButtonText}>
                  {translateWord('deleteSelection')} ({bulkSelectedGames.length})
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={translateWord('deleteAllFavorites')}
                disabled={gamesSelected.length === 0}
                onPress={() => {
                  handleClearGamesSelection();
                  closeGamesModal();
                }}
                style={[
                  styles.favoriteModalDeleteButton,
                  { backgroundColor: '#475569' },
                  gamesSelected.length === 0 && { opacity: 0.4 },
                ]}
              >
                <Ionicons name="trash" size={15} color="#fff" />
                <Text style={styles.favoriteModalDeleteButtonText}>
                  {translateWord('deleteAllFavorites')}
                </Text>
              </TouchableOpacity>
            </View>
            <ScrollView style={{ width: '100%' }}>
              {isSmallDevice && filteredGamesSelected.length === 1 ? (
                <Accordion
                  gamesFiltred={filteredGamesSelected}
                  open={true}
                  showDate={true}
                  gamesSelected={filteredGamesSelected}
                  onSelection={handleGamesSelection}
                  onRemoveFromFavorites={handleRemoveGameSelection}
                  onToggleBulkSelection={handleToggleBulkSelection}
                  isBulkSelected={isBulkSelected}
                  disableToggle={true}
                  hideEventCount={true}
                />
              ) : (
                <GamesSelected
                  onAction={handleGamesSelection}
                  onRemoveFromFavorites={handleRemoveGameSelection}
                  onToggleBulkSelection={handleToggleBulkSelection}
                  isBulkSelected={isBulkSelected}
                  data={filteredGamesSelected}
                  teamNumber={filteredGamesSelected.length}
                />
              )}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
      <Modal
        animationType="fade"
        transparent
        visible={calendarOptionsModalVisible}
        onRequestClose={() => setCalendarOptionsModalVisible(false)}
      >
        <Pressable
          style={styles.centeredView}
          onPress={() => setCalendarOptionsModalVisible(false)}
        >
          <Pressable
            style={[styles.modalView, styles.calendarOptionsModal, { backgroundColor: modalBackgroundColor }]}
            onPress={(event) => event.stopPropagation()}
          >
            <View style={styles.calendarOptionsHeader}>
              <Text style={[styles.modalText, { color: textColor, marginBottom: 0 }]}>
                {translateWord('addToCalendar')}
              </Text>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={translateWord('cancel')}
                onPress={() => setCalendarOptionsModalVisible(false)}
              >
                <Ionicons name="close" size={24} color={iconColor} />
              </TouchableOpacity>
            </View>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={translateWord('downloadAllICS')}
              disabled={gamesSelected.length === 0}
              onPress={() => void handleExportAllFavorites()}
              style={[
                styles.calendarExportButton,
                gamesSelected.length === 0 && { opacity: 0.4 },
              ]}
            >
              <Ionicons name="download-outline" size={20} color="#fff" />
              <View style={styles.calendarExportText}>
                <Text style={styles.calendarExportTitle}>{translateWord('downloadAllICS')}</Text>
                <Text style={styles.calendarDuplicateWarning}>
                  {translateWord('icsDuplicateWarning')}
                </Text>
              </View>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={translateWord(
                isSyncEnabled ? 'disableCalendarSync' : 'enableCalendarSync',
              )}
              disabled={!isCalendarSyncAvailable || !isCalendarSyncReady || isSyncing}
              onPress={() => void toggleCalendarSync()}
              style={[
                styles.calendarSyncButton,
                (!isCalendarSyncAvailable || !isCalendarSyncReady || isSyncing) && { opacity: 0.45 },
              ]}
            >
              <Ionicons name="sync" size={20} color="#fff" />
              <View style={styles.calendarExportText}>
                <Text style={styles.calendarExportTitle}>
                  {translateWord(isSyncEnabled ? 'disableCalendarSync' : 'enableCalendarSync')}
                </Text>
                <Text style={styles.calendarSyncButtonDescription}>
                  {translateWord('syncBookmarkedMatches')}
                </Text>
              </View>
            </TouchableOpacity>
            {!isCalendarSyncAvailable && (
              <Text style={[styles.calendarSyncDescription, { color: textColor }]}>
                {translateWord('nativeCalendarUnavailable')}
              </Text>
            )}
            {isSyncing && (
              <Text style={[styles.calendarSyncDescription, { color: textColor }]}>
                {translateWord('inProgress')}
              </Text>
            )}
            {calendarSyncError && (
              <Text style={styles.calendarSyncError}>{calendarSyncError}</Text>
            )}
          </Pressable>
        </Pressable>
      </Modal>

      <ActionButton ref={ActionButtonRef} scrollViewRef={scrollViewRef} />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  centeredView: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  favoriteModalDeleteActions: {
    width: '100%',
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  favoriteModalDeleteButton: {
    flex: 1,
    minHeight: 36,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  favoriteModalDeleteButtonText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
    flexShrink: 1,
  },
  calendarOptionsModal: {
    alignItems: 'stretch',
    gap: 16,
  },
  calendarOptionsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  calendarExportButton: {
    width: '100%',
    minHeight: 58,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#3157A4',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  calendarExportText: {
    flex: 1,
    gap: 3,
  },
  calendarExportTitle: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  calendarDuplicateWarning: {
    color: '#fff',
    fontSize: 11,
    opacity: 0.9,
  },
  calendarSyncButton: {
    width: '100%',
    minHeight: 58,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#475569',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  calendarSyncButtonDescription: {
    color: '#fff',
    fontSize: 12,
    opacity: 0.9,
  },
  calendarSyncDescription: {
    fontSize: 12,
    opacity: 0.8,
  },
  calendarSyncError: {
    color: '#DB4437',
    fontSize: 12,
  },
  modalView: {
    margin: 20,
    borderRadius: 20,
    padding: 20,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 5,
    width: '90%',
    maxWidth: 500,
  },
  buttonsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
    marginTop: 20,
    gap: 10,
  },
  button: {
    borderRadius: 20,
    padding: 10,
    elevation: 2,
    flex: 1,
  },
  buttonCancel: {
    backgroundColor: '#808080',
  },
  buttonSave: {
    backgroundColor: 'black',
  },
  textStyle: {
    color: 'white',
    fontWeight: 'bold',
    textAlign: 'center',
  },
  modalText: {
    marginBottom: 15,
    textAlign: 'center',
    fontSize: 18,
    fontWeight: 'bold',
  },
  floatingButton: {
    position: 'absolute',
    bottom: 90,
    right: 20,
    width: 50,
    height: 50,
    borderRadius: 25,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 5,
    zIndex: 50,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
  },
});
