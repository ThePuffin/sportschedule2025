import ScoreToggle, { isScoreVisibility } from '@/components/ScoreToggle';
import Selector from '@/components/Selector';
import TeamReorderSelector from '@/components/TeamReorderSelector';
import { LeaguesEnum } from '@/constants/Leagues';
import { useAuth } from '@/context/AuthContext';
import { useThemeColor } from '@/hooks/useThemeColor';
import {
  fetchLeagues,
  fetchSelectableTeams,
  fetchTeams,
  getCache,
  getTeamLeagueFromId,
  restrictToSelectableTeams,
  saveCache,
} from '@/utils/fetchData';
import { syncToFirestore } from '@/utils/syncService';
import { GameFormatted, Team, type ScoreVisibility } from '@/utils/types';
import { translateWord } from '@/utils/utils';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Dimensions,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import { maxFavoritesNumber } from '../constants/Constants';
import { subscribeToGameSelectionChanges } from '@/utils/gameSelectionEvents';
import { useNativeCalendarSyncSettings } from '@/hooks/useNativeCalendarSync';
import { Ionicons } from '@expo/vector-icons';
import { CalendarOptionsModal } from '@/components/CalendarOptionsModal';

const FavModal = ({
  isOpen,
  favoriteTeams,
  onClose,
  onSave,
}: {
  isOpen: boolean;
  favoriteTeams: string[];
  onClose: () => void;
  onSave: (teams: string[]) => void;
}) => {
  const { user } = useAuth();
  const {
    isSyncEnabled,
    isSyncing,
    isReady: isCalendarSyncReady,
    isAvailable: isCalendarSyncAvailable,
    toggleCalendarSync,
    downloadAllFavoritesIcs,
  } = useNativeCalendarSyncSettings();
  const router = useRouter();
  const [isSmallDevice, setIsSmallDevice] = useState(Dimensions.get('window').width < 768);
  const [localFavorites, setLocalFavorites] = useState<string[]>(favoriteTeams);
  const [localLeagues, setLocalLeagues] = useState<string[]>(() => {
    const cached = getCache<string[]>('leaguesSelected');
    return cached && cached.length > 0 ? cached : Object.values(LeaguesEnum);
  });
  const [allLeagues, setAllLeagues] = useState<string[]>(() => {
    const cached = getCache<string[]>('allLeagues');
    return cached && cached.length > 0 ? cached : Object.values(LeaguesEnum);
  });
  const [scoreVisibility, setScoreVisibility] = useState<ScoreVisibility>('hide');
  const hasFavorites = favoriteTeams.length > 0;
  const [isLeagueSelectorOpen, setIsLeagueSelectorOpen] = useState(false);
  const [forceOpenTeamSelector, setForceOpenTeamSelector] = useState(false);
  const [selectedMatchesCount, setSelectedMatchesCount] = useState(
    () => getCache<GameFormatted[]>('gameSelected')?.length ?? 0,
  );
  const [calendarModalVisible, setCalendarModalVisible] = useState(false);

  const textColor = useThemeColor({}, 'text');
  const iconColor = useThemeColor({}, 'text');
  const backgroundColor = useThemeColor({ light: '#ffffff', dark: '#000' }, 'background');
  const modalBackgroundColor = backgroundColor;
  const borderColor = useThemeColor({}, 'text');

  useEffect(() => {
    if (isOpen) {
      const cached = getCache<string[]>('favoriteTeams');
      const currentFavorites = cached || favoriteTeams;
      setLocalFavorites(currentFavorites);
      setForceOpenTeamSelector(false);

      const cachedScoreVisibility = getCache<unknown>('scoreVisibility');
      setScoreVisibility(
        isScoreVisibility(cachedScoreVisibility)
          ? cachedScoreVisibility
          : getCache<boolean>('showScores')
            ? 'show'
            : 'hide',
      );

      fetchLeagues((leagues: string[]) => {
        const filtered = leagues.filter((l) => l !== 'ALL');
        setAllLeagues(filtered);
        saveCache('allLeagues', filtered);
        const cachedLeagues = getCache<string[]>('leaguesSelected');
        // If no cache, select all by default
        setLocalLeagues(cachedLeagues && cachedLeagues.length > 0 ? cachedLeagues : filtered);
      });
    }
  }, [isOpen, favoriteTeams]);

  useEffect(() => {
    const onChange = () => {
      setIsSmallDevice(Dimensions.get('window').width < 768);
    };
    const subscription = Dimensions.addEventListener('change', onChange);
    return () => {
      if (subscription?.remove) subscription.remove();
    };
  }, []);

  useEffect(() => {
    const refreshSelectedMatchesCount = (): void => {
      setSelectedMatchesCount(getCache<GameFormatted[]>('gameSelected')?.length ?? 0);
    };
    refreshSelectedMatchesCount();
    return subscribeToGameSelectionChanges(refreshSelectedMatchesCount);
  }, []);

  /**
   * Teams offered as favorites. Built from the full catalog narrowed down to the
   * selectable ones (`GET /teams?minGames=…`), so the long tail of teams that
   * never plays cannot be picked — while the user's **existing** favorites always
   * stay in the list, keeping their real label/logo, so an off-season favorite
   * remains visible and removable instead of rendering as a blank row.
   *
   * This replaces the static `TeamsEnum` constant, which carried the whole
   * catalog and had no notion of whether a team actually has games.
   */
  const [allTeams, setAllTeams] = useState<Team[]>([]);
  const [selectableTeams, setSelectableTeams] = useState<Team[]>([]);

  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;
    // The full catalog is instant (Teams.tsx or session cache) — it must be
    // displayed without waiting for the selectable list.
    fetchTeams().then((catalog) => {
      if (!cancelled) setAllTeams(catalog);
    });
    // The selectable list can wait for the API, it is loaded separately so it
    // does not block the catalog display.
    fetchSelectableTeams()
      .then((selectable) => {
        if (!cancelled) setSelectableTeams(selectable);
      })
      .catch((err) => console.error('Failed to load selectable teams for favorites', err));

    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  // Refresh the favorites catalog when the background API refresh completes.
  useEffect(() => {
    const onTeamsUpdated = async () => {
      if (!isOpen) return;
      fetchTeams().then((catalog) => {
        setAllTeams(catalog);
      });
      fetchSelectableTeams()
        .then((selectable) => {
          setSelectableTeams(selectable);
        })
        .catch((err) => console.error('Failed to refresh selectable teams for favorites', err));
    };
    if (globalThis.window !== undefined) {
      globalThis.window.addEventListener(
        'teamsSessionUpdated',
        onTeamsUpdated,
      );
      return () =>
        globalThis.window.removeEventListener(
          'teamsSessionUpdated',
          onTeamsUpdated,
        );
    }
  }, [isOpen]);

  const hasSelection = localFavorites.some((t) => t && t !== '');

  const teamsForFavorites: Team[] = restrictToSelectableTeams(
    allTeams,
    selectableTeams,
    localFavorites,
  );

  const handleSave = async () => {
    if (!hasSelection) {
      setForceOpenTeamSelector(true);
      return;
    }

    const filteredFavorites = localFavorites.filter(
      (team) =>
        team !== '' &&
        localLeagues.includes(getTeamLeagueFromId(team)),
    );
    onSave(filteredFavorites);
    saveCache('leaguesSelected', localLeagues);
    saveCache('scoreVisibility', scoreVisibility);
    saveCache('showScores', scoreVisibility !== 'hide');

    if (user) {
      // Debounced replication to Firestore; errors are handled gracefully inside syncService
      syncToFirestore(user.uid, {
        favoriteTeams: filteredFavorites,
        leaguesSelected: localLeagues,
        scoreVisibility,
        showScores: scoreVisibility !== 'hide',
      });
    }

    if (globalThis.window !== undefined) {
      globalThis.window.dispatchEvent(new Event('favoritesUpdated'));
      globalThis.window.dispatchEvent(new Event('leaguesUpdated'));
      globalThis.window.dispatchEvent(new Event('scoresUpdated'));
    }
    onClose();
  };

  const handleSelectorOpen = useCallback(() => setIsLeagueSelectorOpen(true), []);
  const handleSelectorClose = useCallback(() => setIsLeagueSelectorOpen(false), []);

  return (
<>
    <Modal
      visible={isOpen}
      transparent
      animationType="slide"
      // Prevent closing via hardware back button if no favorites exist yet
      onRequestClose={() => hasFavorites && onClose()}
    >
      <Pressable
        style={styles.centeredView}
        // Prevent closing via backdrop click if no favorites exist yet
        onPress={() => hasFavorites && onClose()}
      >
        <Pressable
          style={[styles.modalView, { backgroundColor }, isSmallDevice && { width: '90%' }]}
          onPress={(e) => e.stopPropagation()}
        >
          <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
            {!user && (
              <View style={{ alignItems: 'center', marginBottom: 20, width: '100%' }}>
                <TouchableOpacity
                  onPress={() => {
                    onClose();
                    router.push('/connection');
                  }}
                  style={{
                    backgroundColor: '#007AFF',
                    paddingVertical: 10,
                    paddingHorizontal: 20,
                    borderRadius: 20,
                    width: '100%',
                    alignItems: 'center',
                    shadowColor: '#000',
                    shadowOffset: { width: 0, height: 2 },
                    shadowOpacity: 0.1,
                    shadowRadius: 4,
                    elevation: 3,
                  }}
                >
                  <Text style={{ color: 'white', fontWeight: 'bold', fontSize: 16 }}>{translateWord('signIn')}</Text>
                </TouchableOpacity>
                <Text style={{ marginTop: 10, fontSize: 12, opacity: 0.6, fontStyle: 'italic', color: textColor }}>
                  — {translateWord('or')} —
                </Text>
              </View>
            )}

            <Text style={[styles.modalText, { color: textColor }]}>{translateWord('leagueSurveilled')}:</Text>

            <View style={{ marginBottom: 15, zIndex: 20, flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ marginRight: 5, width: 20 }} />
              <View style={{ flex: 1 }}>
                <Selector
                  key={`league-selector-${isOpen}`}
                  data={{
                    i: 999,
                    items: allLeagues,
                    itemsSelectedIds: localLeagues,
                    itemSelectedId: '',
                  }}
                  onItemSelectionChange={(ids) => {
                    const newIds = Array.isArray(ids) ? ids : [];
                    setLocalLeagues(newIds);
                  }}
                  allowMultipleSelection={true}
                  isClearable={false}
                  placeholder={translateWord('filterLeagues')}
                  startOpen={false}
                  style={{ backgroundColor, borderColor }}
                  textStyle={{ color: textColor, fontWeight: 'normal' }}
                  iconColor={textColor}
                  onOpen={handleSelectorOpen}
                  onClose={handleSelectorClose}
                />
              </View>
            </View>

            {!isLeagueSelectorOpen && (
              <>
                <Text style={[styles.modalText, { color: textColor }]}>{translateWord('yourFav')}:</Text>
                <View style={styles.selector}>
                  <TeamReorderSelector
                    teams={localFavorites}
                    allTeams={teamsForFavorites}
                    maxTeams={maxFavoritesNumber}
                    onChange={setLocalFavorites}
                    allowedLeagues={localLeagues}
                    forceOpenFirstSelector={forceOpenTeamSelector}
                    onFirstSelectorClose={() => setForceOpenTeamSelector(false)}
                  />
                </View>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginTop: 15,
                    marginBottom: 20,
                  }}
                >
                  <Text style={{ marginRight: 10, color: textColor }}>{translateWord('scoreView')} :</Text>
                  <ScoreToggle
                    value={scoreVisibility}
                    onValueChange={setScoreVisibility}
                    includeFavoriteMode
                  />
                </View>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={translateWord('addToCalendar')}
                  disabled={selectedMatchesCount === 0 && !isCalendarSyncAvailable}
                  onPress={() => setCalendarModalVisible(true)}
                  style={[
                    styles.calendarExportButton,
                    (selectedMatchesCount === 0 && !isCalendarSyncAvailable) && styles.disabledCalendarExportButton,
                  ]}
                >
                  <Ionicons name="calendar" size={20} color="#fff" />
                  <Text style={styles.calendarExportButtonText}>
                    {translateWord('addToCalendar')}
                  </Text>
                </TouchableOpacity>
              </>
            )}
          </ScrollView>

          <View style={styles.buttonsContainer}>
            {/* Only show Cancel if the user already has saved favorites to fall back on */}
            {hasFavorites && favoriteTeams.length > 0 && (
              <Pressable style={[styles.button, styles.buttonClose, styles.buttonCancel]} onPress={onClose}>
                <Text style={[styles.textStyle, styles.textStyleCancel]}>{translateWord('cancel')}</Text>
              </Pressable>
            )}
            <Pressable
              style={[styles.button, styles.buttonClose, localLeagues.length === 0 && { opacity: 0.5 }]}
              onPress={() => localLeagues.length > 0 && handleSave()}
            >
              <Text style={styles.textStyle}>{translateWord('register')}</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
      <CalendarOptionsModal
        visible={calendarModalVisible}
        onClose={() => setCalendarModalVisible(false)}
        selectedMatchesCount={selectedMatchesCount}
        isSyncEnabled={isSyncEnabled}
        isSyncing={isSyncing}
        isCalendarSyncAvailable={isCalendarSyncAvailable}
        isCalendarSyncReady={isCalendarSyncReady}
        toggleCalendarSync={toggleCalendarSync}
        downloadAllFavoritesIcs={downloadAllFavoritesIcs}
        textColor={textColor}
        iconColor={iconColor}
        modalBackgroundColor={modalBackgroundColor}
      />
    </>
  );
};
const styles = StyleSheet.create({
  centeredView: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  modalView: {
    margin: 20,
    borderRadius: 20,
    padding: 20,
    alignItems: 'stretch',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.25,
        shadowRadius: 4,
      },
      android: { elevation: 5 },
      web: { boxShadow: '0px 2px 4px rgba(0,0,0,0.25)' },
    }),
    width: '50%',
    maxHeight: '90%',
    minHeight: 300,
    justifyContent: 'space-between',
  },
  button: {
    borderRadius: 20,
    padding: 10,
    elevation: 2,
    marginTop: 20,
    flex: 1,
  },
  buttonOpen: {
    backgroundColor: '#fff',
  },
  buttonClose: {
    backgroundColor: '#000',
    zIndex: 1,
    borderWidth: 1,
    borderColor: 'white',
  },
  buttonCancel: {
    backgroundColor: 'white',
    borderColor: 'black',
  },
  buttonsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
    gap: 10,
  },
  textStyle: {
    color: 'white',
    fontWeight: 'bold',
    textAlign: 'center',
  },
  textStyleCancel: {
    color: 'black',
  },
  modalText: {
    marginBottom: 15,
    textAlign: 'center',
  },
  selector: {
    zIndex: 10,
  },
  calendarExportButton: {
    width: '100%',
    minHeight: 40,
    marginBottom: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#3157A4',
  },
  disabledCalendarExportButton: {
    opacity: 0.4,
  },
  calendarExportButtonText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  calendarSyncButton: {
    width: '100%',
    minHeight: 40,
    marginBottom: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
    backgroundColor: '#475569',
  },
  calendarSyncButtonTextContainer: {
    flex: 1,
    gap: 2,
  },
  calendarSyncButtonText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  calendarSyncButtonDescription: {
    color: '#fff',
    fontSize: 11,
    opacity: 0.85,
    textAlign: 'center',
  },
  calendarSyncDescription: {
    marginTop: 3,
    fontSize: 11,
    opacity: 0.8,
  },
  calendarSyncError: {
    marginBottom: 4,
    color: '#DB4437',
    fontSize: 12,
  },
});

export default FavModal;
