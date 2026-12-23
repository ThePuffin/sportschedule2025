import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Calendar from 'expo-calendar';
import { GameFormatted } from './types';
import {
  clearAllSyncedEvents,
  getOrCreateDedicatedCalendar,
  syncFavoriteMatches,
} from './nativeCalendarService';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock('expo-calendar', () => ({
  isAvailableAsync: jest.fn(),
  getCalendarPermissionsAsync: jest.fn(),
  requestCalendarPermissionsAsync: jest.fn(),
  getCalendarsAsync: jest.fn(),
  getDefaultCalendarAsync: jest.fn(),
  createCalendarAsync: jest.fn(),
  updateCalendarAsync: jest.fn(),
  getEventsAsync: jest.fn(),
  createEventAsync: jest.fn(),
  updateEventAsync: jest.fn(),
  deleteEventAsync: jest.fn(),
  deleteCalendarAsync: jest.fn(),
  EntityTypes: { EVENT: 'event' },
  PermissionStatus: { GRANTED: 'granted', DENIED: 'denied', UNDETERMINED: 'undetermined' },
  SourceType: { CALDAV: 'caldav' },
  CalendarAccessLevel: { OWNER: 'owner' },
  Availability: { BUSY: 'busy' },
  EventStatus: { CONFIRMED: 'confirmed' },
}));

const calendar: Calendar.Calendar = {
  id: 'calendar-1',
  title: 'Skedall games',
  source: { id: 'source-1', type: 'local', name: 'SkedAll', isLocalAccount: true },
  color: '#3157A4',
  allowsModifications: true,
  allowedAvailabilities: [Calendar.Availability.BUSY],
  isPrimary: true,
};

const createMatch = (overrides: Partial<GameFormatted> = {}): GameFormatted => ({
  uniqueId: 'match-1',
  awayTeamId: 'NFL-AWAY',
  awayTeam: 'Away Team',
  awayTeamShort: 'AWY',
  awayTeamLogo: '',
  awayTeamScore: null,
  homeTeamId: 'NFL-HOME',
  homeTeam: 'Home Team',
  homeTeamShort: 'HME',
  homeTeamScore: null,
  homeTeamLogo: '',
  arenaName: 'Stadium',
  placeName: 'City',
  gameDate: '2026-09-10',
  teamSelectedId: 'NFL-HOME',
  startTimeUTC: '2026-09-10T18:00:00.000Z',
  selectedTeam: true,
  league: 'NFL',
  awayTeamColor: '',
  awayTeamBackgroundColor: '',
  homeTeamColor: '',
  homeTeamBackgroundColor: '',
  ...overrides,
});

describe('syncFavoriteMatches', () => {
  let existingEvents: Calendar.Event[];
  let eventSequence: number;

  beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    existingEvents = [];
    eventSequence = 0;

    jest.mocked(Calendar.isAvailableAsync).mockResolvedValue(true);
    jest.mocked(Calendar.getCalendarPermissionsAsync).mockResolvedValue({
      status: Calendar.PermissionStatus.GRANTED,
      granted: true,
      canAskAgain: true,
      expires: 'never',
    });
    jest.mocked(Calendar.getCalendarsAsync).mockResolvedValue([calendar]);
    jest.mocked(Calendar.getDefaultCalendarAsync).mockResolvedValue(calendar);
    jest.mocked(Calendar.createCalendarAsync).mockResolvedValue(calendar.id);
    jest.mocked(Calendar.updateCalendarAsync).mockResolvedValue(calendar.id);
    jest.mocked(Calendar.getEventsAsync).mockImplementation(async () => existingEvents);
    jest.mocked(Calendar.createEventAsync).mockImplementation(async (calendarId, details = {}) => {
      const eventId = `event-${++eventSequence}`;
      existingEvents.push({
        id: eventId,
        calendarId,
        title: details.title ?? '',
        location: details.location ?? '',
        timeZone: 'UTC',
        notes: details.notes ?? '',
        alarms: [],
        recurrenceRule: null,
        startDate: details.startDate ?? new Date(),
        endDate: details.endDate ?? new Date(),
        allDay: details.allDay ?? false,
        availability: Calendar.Availability.BUSY,
        status: Calendar.EventStatus.CONFIRMED,
      });
      return eventId;
    });
    jest.mocked(Calendar.updateEventAsync).mockImplementation(async (eventId, details = {}) => {
      const eventIndex = existingEvents.findIndex((event) => event.id === eventId);
      if (eventIndex >= 0) existingEvents[eventIndex] = { ...existingEvents[eventIndex], ...details };
      return eventId;
    });
    jest.mocked(Calendar.deleteEventAsync).mockImplementation(async (eventId) => {
      existingEvents = existingEvents.filter((event) => event.id !== eventId);
    });
  });

  it('creates missing events, updates changed matches only, and deletes unfavorited events', async () => {
    const match = createMatch();
    await syncFavoriteMatches([match]);
    expect(Calendar.createEventAsync).toHaveBeenCalledTimes(1);

    await syncFavoriteMatches([match]);
    expect(Calendar.updateEventAsync).not.toHaveBeenCalled();

    await syncFavoriteMatches([
      createMatch({
        startTimeUTC: '2026-09-10T19:00:00.000Z',
        gameStatus: 'FINAL',
        homeTeamScore: 2,
        awayTeamScore: 1,
      }),
    ]);
    expect(Calendar.updateEventAsync).toHaveBeenCalledTimes(1);
    expect(existingEvents[0].title).toBe('[2-1] Home Team vs Away Team');

    await syncFavoriteMatches([]);
    expect(Calendar.deleteEventAsync).toHaveBeenCalledTimes(1);
    expect(existingEvents).toHaveLength(0);
  });

  it('recreates a match event deleted manually from the device calendar', async () => {
    await syncFavoriteMatches([createMatch()]);
    existingEvents = [];

    await syncFavoriteMatches([createMatch()]);

    expect(Calendar.createEventAsync).toHaveBeenCalledTimes(2);
    expect(existingEvents).toHaveLength(1);
  });

  it('renames the existing dedicated calendar instead of creating another one', async () => {
    await AsyncStorage.setItem('nativeCalendarId', calendar.id);
    jest.mocked(Calendar.getCalendarsAsync).mockResolvedValue([
      { ...calendar, title: 'My Matches' },
    ]);

    const result = await getOrCreateDedicatedCalendar();

    expect(Calendar.updateCalendarAsync).toHaveBeenCalledWith(calendar.id, {
      title: 'Skedall games',
      color: '#3157A4',
    });
    expect(Calendar.createCalendarAsync).not.toHaveBeenCalled();
    expect(result.title).toBe('Skedall games');
  });

  it('migrates the prior stored event-map shape without updating unchanged events', async () => {
    const match = createMatch();
    await syncFavoriteMatches([match]);
    await AsyncStorage.setItem(
      'nativeCalendarEventMap',
      JSON.stringify({
        'match-1': {
          eventId: 'event-1',
          snapshot: {
            startTimeUTC: match.startTimeUTC,
            status: '',
            homeScore: null,
            awayScore: null,
            title: 'Home Team vs Away Team',
            location: 'Stadium, City',
            notes: 'Competition: NFL',
          },
        },
      }),
    );

    await syncFavoriteMatches([match]);

    expect(Calendar.updateEventAsync).not.toHaveBeenCalled();
    const storedMap = JSON.parse((await AsyncStorage.getItem('nativeCalendarEventMap')) ?? '{}') as Record<
      string,
      Record<string, string>
    >;
    expect(storedMap['match-1']).toMatchObject({
      nativeEventId: 'event-1',
      lastHash: expect.any(String),
    });
    expect(storedMap['match-1']).not.toHaveProperty('snapshot');
  });

  it('deletes the dedicated calendar and its remaining events when sync is cleared', async () => {
    await syncFavoriteMatches([createMatch()]);
    existingEvents.push({
      ...existingEvents[0],
      id: 'manually-added-event',
      title: 'Personal event',
    });

    await clearAllSyncedEvents();

    expect(Calendar.deleteCalendarAsync).toHaveBeenCalledWith(calendar.id);
    await expect(AsyncStorage.getItem('nativeCalendarId')).resolves.toBeNull();
    await expect(AsyncStorage.getItem('nativeCalendarEventMap')).resolves.toBeNull();
  });
});
