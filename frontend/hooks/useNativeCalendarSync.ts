import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import type { PropsWithChildren } from 'react';
import { AppState, Platform } from 'react-native';
import * as Calendar from 'expo-calendar';
import { fetchBookmarkedMatch, getCache, saveCache } from '@/utils/fetchData';
import { subscribeToGameSelectionChanges } from '@/utils/gameSelectionEvents';
import { translateWord } from '@/utils/utils';
import {
  clearAllSyncedEvents,
  requestCalendarPermissions,
  syncFavoriteMatches,
  syncSingleMatch,
} from '@/utils/nativeCalendarService';
import { exportAllFavoritesIcs, exportSingleGameIcs } from '@/utils/icsExportService';
import { GameFormatted } from '@/utils/types';

const SYNC_ENABLED_KEY = 'nativeCalendarSyncEnabled';
const AUTO_SYNC_INTERVAL_MS = 5 * 60 * 1000;

export interface NativeCalendarSyncContextValue {
  isSyncEnabled: boolean;
  isSyncing: boolean;
  isReady: boolean;
  isAvailable: boolean;
  errorMessage: string | null;
  toggleCalendarSync: () => Promise<void>;
  syncSingleMatch: (match: GameFormatted, action: 'add' | 'remove') => Promise<void>;
  downloadSingleGameIcs: (match: GameFormatted) => Promise<void>;
  downloadAllFavoritesIcs: () => Promise<void>;
}

const NativeCalendarSyncContext = createContext<NativeCalendarSyncContextValue | null>(null);

const getMatchId = (match: GameFormatted): string => match.uniqueId || match._id || '';

export const useNativeCalendarSync = (): NativeCalendarSyncContextValue => {
  const [isSyncEnabled, setIsSyncEnabled] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const isSyncEnabledRef = useRef(false);
  const previousMatchesRef = useRef<GameFormatted[]>(getCache<GameFormatted[]>('gameSelected') ?? []);
  const lastAutoSyncAtRef = useRef(0);
  const pendingSyncCountRef = useRef(0);
  const syncQueueRef = useRef<Promise<void>>(Promise.resolve());
  const isAvailable = Platform.OS === 'ios' || Platform.OS === 'android';

  const enqueueSync = useCallback((operation: () => Promise<void>): Promise<void> => {
    pendingSyncCountRef.current += 1;
    setIsSyncing(true);
    const result = syncQueueRef.current.then(operation, operation);
    syncQueueRef.current = result.then(
      () => undefined,
      () => undefined,
    );
    return result.finally(() => {
      pendingSyncCountRef.current -= 1;
      setIsSyncing(pendingSyncCountRef.current > 0);
    });
  }, []);

  const reportSyncError = useCallback((error: unknown): void => {
    console.error('Native calendar sync failed:', error);
    setErrorMessage(translateWord('calendarSyncError'));
  }, []);

  const syncFromCache = useCallback(async (): Promise<void> => {
    const cachedMatches = getCache<GameFormatted[]>('gameSelected') ?? [];
    const results = await Promise.allSettled(cachedMatches.map(fetchBookmarkedMatch));
    const matches = results.map((result, index) =>
      result.status === 'fulfilled' ? result.value : cachedMatches[index],
    );
    if (matches.length > 0) saveCache('gameSelected', matches);
    await enqueueSync(() => syncFavoriteMatches(matches));
    previousMatchesRef.current = matches;
    const failedRefresh = results.find(
      (result): result is PromiseRejectedResult => result.status === 'rejected',
    );
    if (failedRefresh) {
      reportSyncError(failedRefresh.reason);
    } else {
      setErrorMessage(null);
    }
  }, [enqueueSync, reportSyncError]);

  const handleSelectionChange = useCallback(async (): Promise<void> => {
    if (!isSyncEnabledRef.current) return;
    const matches = getCache<GameFormatted[]>('gameSelected') ?? [];
    const previousMatches = previousMatchesRef.current;
    const currentIds = new Set(matches.map(getMatchId));
    const previousIds = new Set(previousMatches.map(getMatchId));
    const added = matches.filter((match) => !previousIds.has(getMatchId(match)));
    const removed = previousMatches.filter((match) => !currentIds.has(getMatchId(match)));
    previousMatchesRef.current = matches;

    if (added.length + removed.length === 1) {
      const changedMatch = added[0] ?? removed[0];
      await enqueueSync(() => syncSingleMatch(changedMatch, added.length === 1 ? 'add' : 'remove'));
      setErrorMessage(null);
      return;
    }

    await enqueueSync(() => syncFavoriteMatches(matches));
    setErrorMessage(null);
  }, [enqueueSync]);

  const toggleCalendarSync = useCallback(async (): Promise<void> => {
    setErrorMessage(null);

    if (isSyncEnabledRef.current) {
      isSyncEnabledRef.current = false;
      setIsSyncEnabled(false);
      try {
        await AsyncStorage.setItem(SYNC_ENABLED_KEY, 'false');
        await enqueueSync(clearAllSyncedEvents);
        previousMatchesRef.current = getCache<GameFormatted[]>('gameSelected') ?? [];
      } catch (error: unknown) {
        reportSyncError(error);
      }
      return;
    }

    if (!isAvailable) {
      setErrorMessage('Native calendar sync is only available on iOS and Android.');
      return;
    }

    try {
      const permission = await requestCalendarPermissions();
      if (!permission.granted) {
        setErrorMessage(translateWord('calendarPermissionDenied'));
        return;
      }

      await AsyncStorage.setItem(SYNC_ENABLED_KEY, 'true');
      isSyncEnabledRef.current = true;
      setIsSyncEnabled(true);
      await syncFromCache();
    } catch (error: unknown) {
      reportSyncError(error);
    }
  }, [enqueueSync, isAvailable, reportSyncError, syncFromCache]);

  const syncOneMatch = useCallback(
    async (match: GameFormatted, action: 'add' | 'remove'): Promise<void> => {
      if (!isSyncEnabledRef.current) return;
      await enqueueSync(() => syncSingleMatch(match, action));
      setErrorMessage(null);
    },
    [enqueueSync],
  );

  const downloadSingleGameIcs = useCallback(
    (match: GameFormatted): Promise<void> => exportSingleGameIcs(match),
    [],
  );

  const downloadAllFavoritesIcs = useCallback(async (): Promise<void> => {
    const matches = getCache<GameFormatted[]>('gameSelected') ?? [];
    await exportAllFavoritesIcs(matches);
  }, []);

  useEffect(() => {
    let mounted = true;
    const initialize = async (): Promise<void> => {
      try {
        const enabled = (await AsyncStorage.getItem(SYNC_ENABLED_KEY)) === 'true';
        if (!mounted || !enabled) return;

        if (!isAvailable) {
          setErrorMessage('Native calendar sync is only available on iOS and Android.');
          return;
        }

        isSyncEnabledRef.current = true;
        setIsSyncEnabled(true);
        lastAutoSyncAtRef.current = Date.now();
        const permission = await Calendar.getCalendarPermissionsAsync();
        if (!permission.granted) {
          setErrorMessage(translateWord('calendarPermissionDenied'));
          return;
        }
        await syncFromCache();
      } catch (error: unknown) {
        if (mounted) reportSyncError(error);
      } finally {
        if (mounted) setIsReady(true);
      }
    };

    void initialize();
    const appStateSubscription = AppState.addEventListener('change', (state) => {
      if (
        state === 'active' &&
        isSyncEnabledRef.current &&
        Date.now() - lastAutoSyncAtRef.current >= AUTO_SYNC_INTERVAL_MS
      ) {
        lastAutoSyncAtRef.current = Date.now();
        void syncFromCache().catch(reportSyncError);
      }
    });
    const unsubscribeGameChanges = subscribeToGameSelectionChanges(() => {
      void handleSelectionChange().catch(reportSyncError);
    });

    return () => {
      mounted = false;
      appStateSubscription.remove();
      unsubscribeGameChanges();
    };
  }, [handleSelectionChange, isAvailable, reportSyncError, syncFromCache]);

  return {
    isSyncEnabled,
    isSyncing,
    isReady,
    isAvailable,
    errorMessage,
    toggleCalendarSync,
    syncSingleMatch: syncOneMatch,
    downloadSingleGameIcs,
    downloadAllFavoritesIcs,
  };
};

export const NativeCalendarSyncProvider = ({ children }: PropsWithChildren) => {
  const value = useNativeCalendarSync();
  return createElement(NativeCalendarSyncContext.Provider, { value }, children);
};

export const useNativeCalendarSyncSettings = (): NativeCalendarSyncContextValue => {
  const context = useContext(NativeCalendarSyncContext);
  if (!context) {
    throw new Error('useNativeCalendarSyncSettings must be used within NativeCalendarSyncProvider.');
  }
  return context;
};
