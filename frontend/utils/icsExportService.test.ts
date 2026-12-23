import { GameFormatted } from './types';
import { buildGamesIcsContent } from './icsExportService';

const createGame = (overrides: Partial<GameFormatted> = {}): GameFormatted => ({
  uniqueId: 'game/1',
  awayTeamId: 'NFL-AWAY',
  awayTeam: 'Away Team',
  awayTeamShort: 'AWY',
  awayTeamLogo: '',
  awayTeamScore: null,
  homeTeamId: 'NFL-HOME',
  homeTeam: 'Home; Team',
  homeTeamShort: 'HME',
  homeTeamScore: null,
  homeTeamLogo: '',
  arenaName: 'Arena, One',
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

describe('buildGamesIcsContent', () => {
  it('emits deterministic game UIDs, escaped values, and folded RFC 5545 lines', () => {
    const ics = buildGamesIcsContent([
      createGame({ homeTeam: `${'Long Team '.repeat(12)}; One` }),
    ]);

    expect(ics).toContain('UID:game-game%2F1@skedall.app');
    expect(ics).toContain('SUMMARY:Long Team ');
    expect(ics).toContain('Arena\\, One\\, City');
    expect(ics.split('\r\n').every((line) => line.length <= 75)).toBe(true);
  });

  it('rejects empty exports and invalid game times', () => {
    expect(() => buildGamesIcsContent([])).toThrow('There are no bookmarked matches to export.');
    expect(() => buildGamesIcsContent([createGame({ startTimeUTC: 'invalid' })])).toThrow(
      'has an invalid start time',
    );
  });
});
