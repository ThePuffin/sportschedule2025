import type { GameFormatted } from './types';

type CalendarGameStart = Pick<GameFormatted, 'uniqueId' | 'startTimeUTC'>;

/**
 * Returns the ID of the game with the earliest start time at or after `now`.
 * If no upcoming game exists, falls back to the most recent past game.
 * If no valid game date is available, returns null.
 */
export const getClosestCalendarGameId = (
  games: readonly CalendarGameStart[],
  now: number = Date.now(),
): string | null => {
  let closestUpcoming: CalendarGameStart | null = null;
  let closestUpcomingTime = Number.POSITIVE_INFINITY;
  let closestPast: CalendarGameStart | null = null;
  let closestPastTime = Number.NEGATIVE_INFINITY;

  for (const game of games) {
    const startTime = Date.parse(game.startTimeUTC);
    if (!Number.isFinite(startTime) || !game.uniqueId) continue;

    if (startTime >= now && startTime < closestUpcomingTime) {
      closestUpcoming = game;
      closestUpcomingTime = startTime;
    } else if (startTime < now && startTime > closestPastTime) {
      closestPast = game;
      closestPastTime = startTime;
    }
  }

  return closestUpcoming?.uniqueId ?? closestPast?.uniqueId ?? null;
};