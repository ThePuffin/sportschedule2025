import { getClosestScheduleGameId } from './scheduleScrollTarget';

describe('getClosestScheduleGameId', () => {
  const now = Date.parse('2026-12-06T10:00:00Z');

  it('chooses the nearest upcoming game even when a closer past game is present', () => {
    expect(
      getClosestScheduleGameId(
        [
          { uniqueId: 'past', startTimeUTC: '2026-12-06T09:30:00Z' },
          { uniqueId: 'later', startTimeUTC: '2026-12-06T12:00:00Z' },
          { uniqueId: 'soon', startTimeUTC: '2026-12-06T10:30:00Z' },
        ],
        now,
      ),
    ).toBe('soon');
  });

  it('falls back to the most recent past game when no upcoming game exists', () => {
    expect(
      getClosestScheduleGameId(
        [
          { uniqueId: 'older', startTimeUTC: '2026-12-05T19:00:00Z' },
          { uniqueId: 'closest', startTimeUTC: '2026-12-06T09:45:00Z' },
          { uniqueId: 'oldest', startTimeUTC: '2026-12-04T20:00:00Z' },
        ],
        now,
      ),
    ).toBe('closest');
  });

  it('returns null when no valid game date is available', () => {
    expect(getClosestScheduleGameId([{ uniqueId: 'invalid', startTimeUTC: 'invalid' }], now)).toBeNull();
  });
});
