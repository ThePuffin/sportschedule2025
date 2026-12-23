import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { GameFormatted } from './types';

const DEFAULT_EVENT_DURATION_MS = 3 * 60 * 60 * 1000;

const formatICSDate = (date: Date): string =>
  date.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';

const escapeICSText = (value: string): string =>
  value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/([,;])/g, (_match, character: string) => `\\${character}`);

const getMatchSummary = (match: GameFormatted): string => {
  const isFinal =
    /FINAL|FINISHED|ENDED|COMPLETED|(^|[\s/])FT($|[\s/])/i.test(match.gameStatus?.trim() ?? '') &&
    typeof match.homeTeamScore === 'number' &&
    typeof match.awayTeamScore === 'number';
  const score = isFinal ? `[${match.homeTeamScore}-${match.awayTeamScore}] ` : '';
  return `${score}${match.homeTeam} vs ${match.awayTeam}`;
};

const getMatchId = (match: GameFormatted): string => {
  const id = match.uniqueId || match._id;
  if (!id) throw new Error('A bookmarked match is missing its stable ID.');
  return id;
};

const sanitizeICSFilename = (filename: string): string =>
  filename.replace(/[^a-z0-9_.-]/gi, '_').replace(/_+/g, '_');

const utf8Length = (character: string): number => {
  const codePoint = character.codePointAt(0);
  if (codePoint === undefined) return 0;
  if (codePoint <= 0x7f) return 1;
  if (codePoint <= 0x7ff) return 2;
  if (codePoint <= 0xffff) return 3;
  return 4;
};

const foldLine = (line: string): string => {
  const folded: string[] = [];
  let current = '';
  let byteLength = 0;

  for (const character of line) {
    const characterLength = utf8Length(character);
    if (byteLength + characterLength > 75) {
      folded.push(current);
      current = ' ';
      byteLength = 1;
    }
    current += character;
    byteLength += characterLength;
  }

  folded.push(current);
  return folded.join('\r\n');
};

export const buildGamesIcsContent = (games: readonly GameFormatted[]): string => {
  if (games.length === 0) throw new Error('There are no bookmarked matches to export.');

  const timestamp = formatICSDate(new Date());
  const seenIds = new Set<string>();
  const events = games.map((game) => {
    const gameId = getMatchId(game);
    if (seenIds.has(gameId)) throw new Error(`Duplicate bookmarked match ID: ${gameId}`);
    seenIds.add(gameId);

    const startDate = new Date(game.startTimeUTC);
    if (!Number.isFinite(startDate.getTime())) {
      throw new Error(`Match ${gameId} has an invalid start time and cannot be exported.`);
    }

    const venue = [game.arenaName, game.placeName].filter(Boolean).join(', ');
    const description = [
      `Game between ${game.homeTeam} and ${game.awayTeam}`,
      game.league ? `Competition: ${game.league}` : '',
      game.gameStatus ? `Status: ${game.gameStatus}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    return [
      'BEGIN:VEVENT',
      `UID:game-${encodeURIComponent(gameId)}@skedall.app`,
      `DTSTAMP:${timestamp}`,
      `DTSTART:${formatICSDate(startDate)}`,
      `DTEND:${formatICSDate(new Date(startDate.getTime() + DEFAULT_EVENT_DURATION_MS))}`,
      `SUMMARY:${escapeICSText(getMatchSummary(game))}`,
      `LOCATION:${escapeICSText(venue)}`,
      `DESCRIPTION:${escapeICSText(description)}`,
      'TRANSP:OPAQUE',
      'END:VEVENT',
    ];
  });

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//SkedAll//Favorite Games//EN',
    'CALSCALE:GREGORIAN',
    ...events.flat(),
    'END:VCALENDAR',
  ]
    .map(foldLine)
    .join('\r\n');
};

const shareICS = async (games: readonly GameFormatted[]): Promise<void> => {
  const icsContent = buildGamesIcsContent(games);
  const baseName =
    games.length === 1
      ? `${games[0].homeTeam}_vs_${games[0].awayTeam}.ics`
      : 'My_Games.ics';
  const filename = sanitizeICSFilename(baseName);

  if (Platform.OS === 'web') {
    const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    try {
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.click();
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 100);
    }
    return;
  }

  const cacheDirectory = FileSystem.cacheDirectory;
  if (!cacheDirectory) throw new Error('The app cannot access a temporary directory to create the ICS file.');
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('File sharing is not available on this device.');
  }

  const fileUri = `${cacheDirectory}${filename}`;
  await FileSystem.writeAsStringAsync(fileUri, icsContent, {
    encoding: FileSystem.EncodingType.UTF8,
  });
  await Sharing.shareAsync(fileUri, {
    dialogTitle: filename,
    mimeType: 'text/calendar',
    UTI: 'com.apple.ical.ics',
  });
};

export const exportSingleGameIcs = (game: GameFormatted): Promise<void> => shareICS([game]);

export const exportAllFavoritesIcs = (games: readonly GameFormatted[]): Promise<void> => shareICS(games);
