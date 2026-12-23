import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Calendar from 'expo-calendar';
import { Platform } from 'react-native';
import { GameFormatted } from './types';

const CALENDAR_ID_KEY = 'nativeCalendarId';
const EVENT_MAP_KEY = 'nativeCalendarEventMap';
const CALENDAR_TITLE = 'Skedall games';
const CALENDAR_COLOR = '#3157A4';
const EVENTS_START = new Date('1970-01-01T00:00:00.000Z');
const EVENTS_END = new Date('2100-01-01T00:00:00.000Z');
const DEFAULT_EVENT_DURATION_MS = 3 * 60 * 60 * 1000;
const isFinalStatus = (status: string): boolean =>
  /FINAL|FINISHED|ENDED|COMPLETED|(^|[\s/])FT($|[\s/])/i.test(status);

interface EventSnapshot {
  startTimeUTC: string;
  status: string;
  homeScore: number | null;
  awayScore: number | null;
  title: string;
  location: string;
  notes: string;
}

interface StoredNativeEvent {
  nativeEventId: string;
  lastHash: string;
}

type NativeEventMap = Record<string, StoredNativeEvent>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isScore = (value: unknown): value is number | null =>
  value === null || (typeof value === 'number' && Number.isFinite(value));

const isSnapshot = (value: unknown): value is EventSnapshot => {
  if (!isRecord(value)) return false;
  return (
    typeof value.startTimeUTC === 'string' &&
    typeof value.status === 'string' &&
    isScore(value.homeScore) &&
    isScore(value.awayScore) &&
    typeof value.title === 'string' &&
    typeof value.location === 'string' &&
    typeof value.notes === 'string'
  );
};

const isStoredNativeEvent = (value: unknown): value is StoredNativeEvent =>
  isRecord(value) &&
  typeof value.nativeEventId === 'string' &&
  typeof value.lastHash === 'string';

const isLegacyStoredNativeEvent = (
  value: unknown,
): value is { eventId: string; snapshot: EventSnapshot } =>
  isRecord(value) && typeof value.eventId === 'string' && isSnapshot(value.snapshot);

const parseEventMap = (raw: string | null): NativeEventMap => {
  if (raw === null) return {};
  const parsed: unknown = JSON.parse(raw);
  if (!isRecord(parsed)) throw new Error('Stored native calendar event mapping is invalid.');

  const mapping: NativeEventMap = {};
  for (const [gameId, value] of Object.entries(parsed)) {
    if (isStoredNativeEvent(value)) {
      mapping[gameId] = value;
      continue;
    }
    if (isLegacyStoredNativeEvent(value)) {
      mapping[gameId] = {
        nativeEventId: value.eventId,
        lastHash: JSON.stringify(value.snapshot),
      };
      continue;
    }
    throw new Error('Stored native calendar event mapping is invalid.');
  }
  return mapping;
};

const writeEventMap = async (mapping: NativeEventMap): Promise<void> =>
  AsyncStorage.setItem(EVENT_MAP_KEY, JSON.stringify(mapping));

const readEventMap = async (): Promise<NativeEventMap> => {
  const raw = await AsyncStorage.getItem(EVENT_MAP_KEY);
  const mapping = parseEventMap(raw);
  if (raw !== null && JSON.stringify(mapping) !== raw) await writeEventMap(mapping);
  return mapping;
};

const getMatchId = (match: GameFormatted): string => {
  const id = match.uniqueId || match._id;
  if (!id) throw new Error('A bookmarked match is missing its stable ID.');
  return id;
};

const getSnapshot = (match: GameFormatted): EventSnapshot => {
  const start = new Date(match.startTimeUTC);
  if (!Number.isFinite(start.getTime())) {
    throw new Error(`Match ${getMatchId(match)} has an invalid start time.`);
  }

  const status = match.gameStatus?.trim() ?? '';
  const hasFinalScore =
    isFinalStatus(status) &&
    typeof match.homeTeamScore === 'number' &&
    typeof match.awayTeamScore === 'number';
  const scorePrefix = hasFinalScore ? `[${match.homeTeamScore}-${match.awayTeamScore}] ` : '';
  const title = `${scorePrefix}${match.homeTeam} vs ${match.awayTeam}`;
  const location = [match.arenaName, match.placeName].filter(Boolean).join(', ');
  const notes = [
    match.league ? `Competition: ${match.league}` : '',
    status ? `Status: ${status}` : '',
    typeof match.homeTeamScore === 'number' && typeof match.awayTeamScore === 'number'
      ? `Score: ${match.homeTeamScore}-${match.awayTeamScore}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  return {
    startTimeUTC: start.toISOString(),
    status,
    homeScore: match.homeTeamScore,
    awayScore: match.awayTeamScore,
    title,
    location,
    notes,
  };
};

const getSnapshotHash = (snapshot: EventSnapshot): string => JSON.stringify(snapshot);

const getEventDetails = (snapshot: EventSnapshot) => {
  const startDate = new Date(snapshot.startTimeUTC);
  return {
    title: snapshot.title,
    startDate,
    endDate: new Date(startDate.getTime() + DEFAULT_EVENT_DURATION_MS),
    location: snapshot.location,
    notes: snapshot.notes,
    allDay: false,
  };
};

const requireCalendarPermission = async (): Promise<void> => {
  if (Platform.OS === 'web' || !(await Calendar.isAvailableAsync())) {
    throw new Error('Native calendar access is only available on iOS and Android.');
  }
  const permission = await Calendar.getCalendarPermissionsAsync();
  if (!permission.granted) {
    throw new Error('Calendar permission is not available. Enable it in the device settings and try again.');
  }
};

export const requestCalendarPermissions = async (): Promise<Calendar.PermissionResponse> => {
  if (Platform.OS === 'web' || !(await Calendar.isAvailableAsync())) {
    throw new Error('Native calendar access is only available on iOS and Android.');
  }

  const currentPermission = await Calendar.getCalendarPermissionsAsync();
  if (currentPermission.granted || !currentPermission.canAskAgain) return currentPermission;
  return Calendar.requestCalendarPermissionsAsync();
};

const createDedicatedCalendar = async (): Promise<string> => {
  const sharedDetails: Partial<Calendar.Calendar> = {
    title: CALENDAR_TITLE,
    color: CALENDAR_COLOR,
  };

  if (Platform.OS === 'ios') {
    const calendars = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
    const writableCalendars = calendars.filter(
      (calendar) => calendar.allowsModifications && calendar.source.id,
    );
    const sourceCalendar =
      writableCalendars.find((calendar) => calendar.source.type === Calendar.SourceType.CALDAV) ??
      writableCalendars.find((calendar) => calendar.isPrimary) ??
      writableCalendars[0];
    if (!sourceCalendar?.source.id) {
      throw new Error('No writable calendar source is available on this device.');
    }

    return Calendar.createCalendarAsync({
      ...sharedDetails,
      entityType: Calendar.EntityTypes.EVENT,
      sourceId: sourceCalendar.source.id,
      source: sourceCalendar.source,
    });
  }

  if (Platform.OS === 'android') {
    return Calendar.createCalendarAsync({
      ...sharedDetails,
      name: CALENDAR_TITLE,
      ownerAccount: CALENDAR_TITLE,
      accessLevel: Calendar.CalendarAccessLevel.OWNER,
      isVisible: true,
      isSynced: true,
      source: {
        isLocalAccount: true,
        name: CALENDAR_TITLE,
        type: 'local',
      },
    });
  }

  throw new Error(`Native calendar creation is not supported on ${Platform.OS}.`);
};

export const getOrCreateDedicatedCalendar = async (): Promise<Calendar.Calendar> => {
  await requireCalendarPermission();
  const calendars = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
  const storedCalendarId = await AsyncStorage.getItem(CALENDAR_ID_KEY);

  if (storedCalendarId) {
    const existingCalendar = calendars.find((calendar) => calendar.id === storedCalendarId);
    if (existingCalendar) {
      if (existingCalendar.title !== CALENDAR_TITLE) {
        await Calendar.updateCalendarAsync(existingCalendar.id, {
          title: CALENDAR_TITLE,
          color: CALENDAR_COLOR,
        });
        return { ...existingCalendar, title: CALENDAR_TITLE, color: CALENDAR_COLOR };
      }
      return existingCalendar;
    }
    await AsyncStorage.multiRemove([CALENDAR_ID_KEY, EVENT_MAP_KEY]);
  }

  const calendarId = await createDedicatedCalendar();
  const createdCalendar = (await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT)).find(
    (calendar) => calendar.id === calendarId,
  );
  if (!createdCalendar) {
    throw new Error('The native calendar was created but could not be found.');
  }
  await AsyncStorage.setItem(CALENDAR_ID_KEY, calendarId);
  return createdCalendar;
};

const readCalendarEvents = async (calendarId: string): Promise<Calendar.Event[]> =>
  Calendar.getEventsAsync([calendarId], EVENTS_START, EVENTS_END);

const createOrUpdateMatch = async (
  calendarId: string,
  match: GameFormatted,
  mapping: NativeEventMap,
  existingEventIds: Set<string>,
): Promise<void> => {
  const matchId = getMatchId(match);
  const snapshot = getSnapshot(match);
  const lastHash = getSnapshotHash(snapshot);
  const storedEvent = mapping[matchId];

  if (!storedEvent || !existingEventIds.has(storedEvent.nativeEventId)) {
    const eventId = await Calendar.createEventAsync(calendarId, getEventDetails(snapshot));
    mapping[matchId] = { nativeEventId: eventId, lastHash };
    existingEventIds.add(eventId);
    await writeEventMap(mapping);
    return;
  }

  if (storedEvent.lastHash === lastHash) return;

  const eventId = await Calendar.updateEventAsync(
    storedEvent.nativeEventId,
    getEventDetails(snapshot),
  );
  mapping[matchId] = { nativeEventId: eventId, lastHash };
  await writeEventMap(mapping);
};

export const syncFavoriteMatches = async (matches: readonly GameFormatted[]): Promise<void> => {
  const calendar = await getOrCreateDedicatedCalendar();
  const desiredMatches = new Map<string, GameFormatted>();
  for (const match of matches) {
    const matchId = getMatchId(match);
    if (desiredMatches.has(matchId)) {
      throw new Error(`Duplicate bookmarked match ID: ${matchId}`);
    }
    desiredMatches.set(matchId, match);
  }

  const mapping = await readEventMap();
  const existingEvents = await readCalendarEvents(calendar.id);
  const existingEventIds = new Set(existingEvents.map((event) => event.id));

  for (const [matchId, storedEvent] of Object.entries(mapping)) {
    if (desiredMatches.has(matchId)) continue;
    if (existingEventIds.has(storedEvent.nativeEventId)) {
      await Calendar.deleteEventAsync(storedEvent.nativeEventId);
      existingEventIds.delete(storedEvent.nativeEventId);
    }
    delete mapping[matchId];
    await writeEventMap(mapping);
  }

  for (const match of desiredMatches.values()) {
    await createOrUpdateMatch(calendar.id, match, mapping, existingEventIds);
  }
};

export const syncSingleMatch = async (
  match: GameFormatted,
  action: 'add' | 'remove',
): Promise<void> => {
  const matchId = getMatchId(match);
  const mapping = await readEventMap();
  const storedEvent = mapping[matchId];

  if (action === 'remove') {
    if (!storedEvent) return;
    const calendarId = await AsyncStorage.getItem(CALENDAR_ID_KEY);
    if (calendarId) {
      await requireCalendarPermission();
      const calendarExists = (await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT)).some(
        (calendar) => calendar.id === calendarId,
      );
      if (calendarExists) {
        const events = await readCalendarEvents(calendarId);
        if (events.some((event) => event.id === storedEvent.nativeEventId)) {
          await Calendar.deleteEventAsync(storedEvent.nativeEventId);
        }
      } else {
        await AsyncStorage.removeItem(CALENDAR_ID_KEY);
      }
    }
    delete mapping[matchId];
    await writeEventMap(mapping);
    return;
  }

  const calendar = await getOrCreateDedicatedCalendar();
  const events = await readCalendarEvents(calendar.id);
  const existingEventIds = new Set(events.map((event) => event.id));
  await createOrUpdateMatch(calendar.id, match, mapping, existingEventIds);
};

export const clearAllSyncedEvents = async (): Promise<void> => {
  const calendarId = await AsyncStorage.getItem(CALENDAR_ID_KEY);
  if (!calendarId) {
    await AsyncStorage.removeItem(EVENT_MAP_KEY);
    return;
  }

  await requireCalendarPermission();
  const calendars = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
  if (!calendars.some((calendar) => calendar.id === calendarId)) {
    await AsyncStorage.multiRemove([CALENDAR_ID_KEY, EVENT_MAP_KEY]);
    return;
  }

  const events = await readCalendarEvents(calendarId);
  for (const event of events) await Calendar.deleteEventAsync(event.id);
  await Calendar.deleteCalendarAsync(calendarId);
  await AsyncStorage.multiRemove([CALENDAR_ID_KEY, EVENT_MAP_KEY]);
};
