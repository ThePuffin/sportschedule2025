import {
  getScoreRevealGameKey,
  shouldHideFavoriteGameScore,
  shouldResetRevealedScore,
} from './scoreVisibility';

describe('shouldHideFavoriteGameScore', () => {
  it('hides favorite games in favorite-only mode whether live or past', () => {
    expect(
      shouldHideFavoriteGameScore({
        showScores: true,
        isFavorite: true,
        isLive: true,
        hideFavoriteScores: true,
      }),
    ).toBe(true);
    expect(
      shouldHideFavoriteGameScore({
        showScores: true,
        isFavorite: true,
        isLive: false,
        hideFavoriteScores: true,
      }),
    ).toBe(true);
  });

  it('keeps non-favorite game scores visible in favorite-only mode', () => {
    expect(
      shouldHideFavoriteGameScore({
        showScores: true,
        isFavorite: false,
        isLive: false,
        hideFavoriteScores: true,
      }),
    ).toBe(false);
  });

  it('preserves the legacy behavior when no favorite-only mode is provided', () => {
    expect(
      shouldHideFavoriteGameScore({
        showScores: true,
        isFavorite: true,
        isLive: false,
      }),
    ).toBe(true);
    expect(
      shouldHideFavoriteGameScore({
        showScores: true,
        isFavorite: true,
        isLive: true,
      }),
    ).toBe(false);
  });
});

describe('shouldResetRevealedScore', () => {
  it('preserves a revealed score when a hidden card mounts again after navigation', () => {
    expect(
      shouldResetRevealedScore(null, { gameKey: 'game-1', policy: 'hide' }),
    ).toBe(false);
  });

  it('resets a score when the same game enters a hidden policy', () => {
    expect(
      shouldResetRevealedScore(
        { gameKey: 'game-1', policy: 'show' },
        { gameKey: 'game-1', policy: 'hide-favorites' },
      ),
    ).toBe(true);
  });

  it('does not reset a reveal when a different game mounts', () => {
    expect(
      shouldResetRevealedScore(
        { gameKey: 'game-1', policy: 'hide' },
        { gameKey: 'game-2', policy: 'hide' },
      ),
    ).toBe(false);
  });
});

describe('getScoreRevealGameKey', () => {
  it('uses the two teams and UTC start hour instead of a game ID', () => {
    const first = getScoreRevealGameKey({
      homeTeamId: 'home',
      awayTeamId: 'away',
      startTimeUTC: '2026-12-06T10:15:00Z',
    });
    const sameGame = getScoreRevealGameKey({
      homeTeamId: 'away',
      awayTeamId: 'home',
      startTimeUTC: '2026-12-06T10:59:00Z',
    });

    expect(sameGame).toBe(first);
  });

  it('distinguishes games with different teams, dates, or start hours', () => {
    const game = {
      homeTeamId: 'home',
      awayTeamId: 'away',
      startTimeUTC: '2026-12-06T10:15:00Z',
    };

    expect(getScoreRevealGameKey({ ...game, awayTeamId: 'other' })).not.toBe(getScoreRevealGameKey(game));
    expect(getScoreRevealGameKey({ ...game, startTimeUTC: '2026-12-07T10:15:00Z' })).not.toBe(
      getScoreRevealGameKey(game),
    );
    expect(getScoreRevealGameKey({ ...game, startTimeUTC: '2026-12-06T11:15:00Z' })).not.toBe(
      getScoreRevealGameKey(game),
    );
  });
});
