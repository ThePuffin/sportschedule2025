import type { GameFormatted } from './types';

type ScheduleGameStart = Pick<GameFormatted, 'uniqueId' | 'startTimeUTC'>;

export const getClosestScheduleGameId = (
  games: readonly ScheduleGameStart[],
  now: number = Date.now(),
): string | null => {
  let closestUpcoming: ScheduleGameStart | null = null;
  let closestUpcomingTime = Number.POSITIVE_INFINITY;
  let closestPast: ScheduleGameStart | null = null;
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
