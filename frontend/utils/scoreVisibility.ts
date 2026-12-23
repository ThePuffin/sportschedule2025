import type { GameFormatted } from './types';

interface FavoriteScoreVisibilityOptions {
  showScores: boolean;
  isFavorite: boolean;
  isLive: boolean;
  hideFavoriteScores?: boolean;
}

type ScoreRevealGame = Pick<GameFormatted, 'homeTeamId' | 'awayTeamId' | 'startTimeUTC'>;

export type ScoreRevealPolicy = 'show' | 'hide' | 'hide-favorites';

export interface ScoreRevealPolicyState {
  gameKey: string;
  policy: ScoreRevealPolicy;
}

export const shouldHideFavoriteGameScore = ({
  showScores,
  isFavorite,
  isLive,
  hideFavoriteScores,
}: FavoriteScoreVisibilityOptions): boolean =>
  hideFavoriteScores === undefined
    ? showScores && isFavorite && !isLive
    : hideFavoriteScores && isFavorite;

export const getScoreRevealGameKey = ({
  homeTeamId,
  awayTeamId,
  startTimeUTC,
}: ScoreRevealGame): string => {
  const parsedStartTime = Date.parse(startTimeUTC);
  const utcStartHour = Number.isFinite(parsedStartTime)
    ? new Date(parsedStartTime).toISOString().slice(0, 13)
    : startTimeUTC;
  const teamIds = [homeTeamId, awayTeamId].sort();
  return JSON.stringify([teamIds, utcStartHour]);
};

export const shouldResetRevealedScore = (
  previous: ScoreRevealPolicyState | null,
  current: ScoreRevealPolicyState,
): boolean =>
  current.policy !== 'show' &&
  previous?.gameKey === current.gameKey &&
  previous.policy !== current.policy;
