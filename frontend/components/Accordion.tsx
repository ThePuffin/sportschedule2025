import NoResults from '@/components/NoResults';
import { useThemeColor } from '@/hooks/useThemeColor';
import { ListItem } from '@rneui/themed';
import React, { useEffect, useState } from 'react';
import { useWindowDimensions } from 'react-native';
import CardLarge from './CardLarge';
import { ACCORDION_MAX_WIDTH } from './FilterAccordion';

import { getScheduleScrollOffset } from '@/utils/scroll';
import { GameFormatted } from '@/utils/types';
import { translateWord } from '@/utils/utils';
import type { AccordionProps } from '../utils/types';

export default function Accordion({
  i = 0,
  filter = '',
  gamesFiltred = [],
  open = false,
  showDate = false,
  disableToggle = false,
  onRetry,
  showScores,
  hideFavoriteScores,
  gamesSelected,
  onSelection,
  onRemoveFromFavorites,
  onToggleBulkSelection,
  isBulkSelected,
  showTime = false,
  forceShowScores = false,
  filtersHeaderHeight = 0,
  homeGameVisibility = 'all',
  hideEventCount = false,
}: Readonly<
  AccordionProps & {
    onRetry?: () => void;
    showScores?: boolean;
    hideFavoriteScores?: boolean;
    onSelection?: (game: GameFormatted) => void;
    forceShowScores?: boolean;
  }
>) {
  const [expanded, setExpanded] = useState(disableToggle ? true : (open ?? i === 0));
  const { width } = useWindowDimensions();
  const isSmallDevice = width < 768;
  const isMedium = width < 1200;
  let containerWidth = '75%';
  if (isSmallDevice) {
    containerWidth = '100%';
  } else if (isMedium) {
    containerWidth = '95%';
  }
  const badgeBackgroundColor = 'rgba(120, 120, 120, 0.1)';
  const badgeTextColor = useThemeColor({ light: '#404040', dark: '#8E8E93' }, 'text');
  const titleColor = useThemeColor({ light: '#48484A', dark: '#8E8E93' }, 'text');
  const borderColor = useThemeColor({ light: '#D1D1D6', dark: '#38383A' }, 'text');

  useEffect(() => {
    setExpanded(disableToggle ? true : (open ?? i === 0));
  }, [open, disableToggle, i]);

  const makeCards = () => {
    if (!gamesFiltred?.length) return <NoResults onRetry={onRetry} />;

    return gamesFiltred.map((game, index) => {
      const isSelected = gamesSelected?.some((g) => {
        const sameTeams = g.homeTeamId === game.homeTeamId && g.awayTeamId === game.awayTeamId;
        if (!sameTeams) return false;

        const d1 = new Date(g.startTimeUTC);
        const d2 = new Date(game.startTimeUTC);
        return (
          d1.getUTCFullYear() === d2.getUTCFullYear() &&
          d1.getUTCMonth() === d2.getUTCMonth() &&
          d1.getUTCDate() === d2.getUTCDate() &&
          d1.getUTCHours() === d2.getUTCHours()
        );
      });
      // The sticky filter band is an accordion on phones AND tablets, so the scroll offset
      // must follow the accordion breakpoint (not the < 768 card layout breakpoint)
      const scrollMarginTopValue = getScheduleScrollOffset({
        isSmallDevice: width < ACCORDION_MAX_WIDTH,
        filtersHeaderHeight: width < ACCORDION_MAX_WIDTH ? filtersHeaderHeight : 0,
      });
      const gameStartTime = Date.parse(game.startTimeUTC);
      const isPastFavorite =
        Boolean(onRemoveFromFavorites) &&
        Number.isFinite(gameStartTime) &&
        gameStartTime < Date.now();

      return (
        <div
          id={`game-${game.uniqueId}`}
          key={game.uniqueId || game._id || `${game.homeTeamId}-${game.startTimeUTC}-${index}`}
          style={{
            width: isSmallDevice ? '100%' : 'calc((100% - 30px) / 3)',
            scrollMarginTop: `${scrollMarginTopValue}px`,
            opacity: isPastFavorite ? 0.55 : 1,
          }}
        >
          <CardLarge
            data={game}
            numberSelected={1}
            showDate={showDate}
            showButtons={true}
            showScores={showScores}
            hideFavoriteScores={hideFavoriteScores}
            forceShowScores={forceShowScores}
            onSelection={onSelection}
            onRemoveFromFavorites={onRemoveFromFavorites ? () => onRemoveFromFavorites(game) : undefined}
            onToggleBulkSelection={onToggleBulkSelection}
            isBulkSelected={isBulkSelected?.(game)}
            isSelected={isSelected}
            showTime={showTime}
            animateEntry={true}
            delay={index * 15}
            homeGameVisibility={homeGameVisibility}
          />
        </div>
      );
    });
  };

  return (
    <div style={{ width: containerWidth, margin: 'auto' }}>
      <ListItem.Accordion
        content={
          <ListItem.Content
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingBottom: 8,
              borderBottomWidth: hideEventCount ? 0 : 1,
              borderBottomColor: borderColor,
              marginHorizontal: 10,
            }}
          >
            <ListItem.Title
              style={{
                color: titleColor,
                fontSize: 13,
                fontWeight: 'bold',
                fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
              }}
            >
              {filter.toLocaleUpperCase()}
            </ListItem.Title>

            {/* Event count badge — hidden when hideEventCount is set (e.g. favorites modal) */}
            {!hideEventCount && (
              <div
                style={{
                  backgroundColor: badgeBackgroundColor,
                  padding: '2px 8px',
                  borderRadius: '4px',
                }}
              >
                <span
                  style={{
                    color: badgeTextColor,
                    fontSize: 10,
                    fontWeight: '800',
                    letterSpacing: 0.5,
                    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
                  }}
                >
                  {(gamesFiltred || []).length} {translateWord('events').toUpperCase()}
                </span>
              </div>
            )}
          </ListItem.Content>
        }
        isExpanded={expanded}
        noIcon={disableToggle}
        icon={{ name: 'chevron-down', type: 'font-awesome', color: titleColor, size: 15 }}
        onPress={disableToggle ? undefined : () => setExpanded(!expanded)}
        containerStyle={{
          backgroundColor: 'transparent',
          borderBottomWidth: 0,
          paddingTop: 20, // Space above the line
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: '15px',

            justifyContent: isSmallDevice ? 'center' : 'flex-start',
          }}
        >
          {makeCards()}
        </div>
      </ListItem.Accordion>
    </div>
  );
}
