import { HomeGameFilter } from '@/components/HomeGameToggle';
import { ButtonProps } from '@rneui/themed';

export type ScoreVisibility = 'hide' | 'hide-favorites' | 'show';

export interface GameFormatted {
  _id?: string;
  uniqueId: string;
  awayTeamId: string;
  awayTeam: string;
  awayTeamShort: string;
  awayTeamLogo: string;
  awayTeamLogoDark?: string;
  awayTeamScore: number | null;
  awayTeamRecord?: string;
  homeTeamId: string;
  homeTeam: string;
  homeTeamShort: string;
  homeTeamScore: number | null;
  homeTeamLogo: string;
  homeTeamLogoDark?: string;
  homeTeamRecord?: string;
  arenaName: string;
  placeName: string;
  gameDate: string;
  teamSelectedId: string;
  startTimeUTC: string;
  selectedTeam: boolean;
  league: string;
  updateDate?: Date;
  /**
   * ISO timestamp of the last time `gameClock` / `gamePeriod` / scores / status
   * actually changed value (as opposed to `updateDate`, refreshed on every sync).
   * Absent on documents synced before this field existed.
   */
  dataChangedAt?: string;
  isActive?: boolean;
  urlLive?: string;
  awayTeamColor: string;
  awayTeamBackgroundColor: string;
  homeTeamColor: string;
  homeTeamBackgroundColor: string;
  gameStatus?: string;
  gameClock?: string;
  gamePeriod?: number;
  /**
   * Normalized ending type for finished games that went beyond regulation
   * (e.g. `"OT"`, `"2OT"`, `"SO"`, `"AET"`, `"PEN"`, `"11 INN"`).
   */
  gameEndType?: string;
  seriesSummary?: string;
  seriesStatus?: string;
}

export interface League {
  label: string;
  value: string;
  uniqueId: string;
}

export interface Team {
  uniqueId: string;
  id: string;
  label: string;
  teamLogo: string;
  teamCommonName: string;
  league: string;
  abbrev: string;
  updateDate: string;
  record?: string;
  color?: string;
  backgroundColor?: string;
  awayTeamColor?: string;
  awayTeamBackgroundColor?: string;
  homeTeamColor?: string;
  homeTeamBackgroundColor?: string;
  teamLogoDark?: string;
  wins?: number;
  losses?: number;
  ties?: number;
  otLosses?: number;
}

export interface FilterGames {
  [date: string]: GameFormatted[];
}

/**
 * One section of the league-grouped day payload returned by
 * `GET /games/league-day/:gameDate` (used for past dates): `key` is a league
 * code (`NHL`, `NBA`, …). The route never returns a favorites section — the
 * day screen filters favorite-team games client-side (star chip of the league
 * filter), inside each league group.
 */
export interface LeagueDayGroup {
  key: string;
  games: GameFormatted[];
}

export type AccordionProps = {
  readonly i?: number;
  readonly filter?: string;
  readonly gamesFiltred: readonly GameFormatted[];
  readonly open?: boolean;
  readonly isCounted?: boolean;
  readonly disableToggle?: boolean;
  readonly showDate?: boolean;
  readonly gamesSelected?: readonly GameFormatted[];
  readonly showTime?: boolean;
  readonly onSelection?: (game: GameFormatted) => void;
  readonly filtersHeaderHeight?: number;
  readonly homeGameVisibility?: HomeGameFilter;
  readonly hideEventCount?: boolean;
  /**
   * When provided (favorites/bookmarks modal), tapping a card opens the game
   * details modal instead of toggling the selection, and the details modal
   * shows a "remove from favorites" button.
   */
  readonly onRemoveFromFavorites?: (game: GameFormatted) => void;
  readonly onToggleBulkSelection?: (game: GameFormatted) => void;
  readonly isBulkSelected?: (game: GameFormatted) => boolean;
};

export interface ButtonsProps {
  data: { selectedTeamsNumber: number; selectedGamesNumber: number; loadingTeams: boolean; maxTeamsNumber?: number };
  onClicks: (clickedButton: string) => void;
}

interface DateRange {
  startDate: Date;
  endDate: Date;
}

export interface DateRangePickerProps {
  onDateChange: (startDate: Date, endDate: Date) => void;
  dateRange?: DateRange;
  selectDate?: Date;
  readonly?: boolean;
  /** When false, hides the input box so the calendar can be opened imperatively via ref. Defaults to true. */
  showInput?: boolean;
  /** Notifies when the calendar dropdown opens/closes (imperatively or via date selection / click-outside). */
  onOpenChange?: (open: boolean) => void;
  /** Modal title shown at the top of the calendar card. Auto-derived when omitted: "Filter by period" for single-date mode, "Filter by interval" for range mode. */
  title?: string;
}

export interface IconButtonProps extends ButtonProps {
  iconName: string;
  iconColor?: string;
  buttonColor?: string;
  borderColor?: string;
}

export interface GamesSelectedProps {
  readonly data?: GameFormatted[];
  readonly teamNumber?: number;
  readonly onAction: (game: GameFormatted) => void;
  /**
   * When provided, tapping a card opens the game details modal (with a
   * "remove from favorites" button) instead of removing the card directly.
   */
  readonly onRemoveFromFavorites?: (game: GameFormatted) => void;
  readonly onToggleBulkSelection?: (game: GameFormatted) => void;
  readonly isBulkSelected?: (game: GameFormatted) => boolean;
}

export interface SelectorProps {
  data: {
    itemsSelectedIds: string[];
    items: Team[] | string[];
    i: number;
    itemSelectedId: string;
  };
  onItemSelectionChange: (itemSelectedId: string | string[], i: number) => void;
  allowMultipleSelection?: boolean;
  isClearable?: boolean;
}

export interface CardsProps {
  data: GameFormatted;
  showDate: boolean;
  onSelection?: (game: GameFormatted) => void;
  showButtons?: boolean;
  numberSelected?: number;
  animateExit?: boolean;
  animateEntry?: boolean;
  isSelected?: boolean;
  verticalMode?: boolean;
  showTime?: boolean;
  forceShowScores?: boolean;
  homeGameVisibility?: HomeGameFilter;
  /**
   * When provided, tapping the card opens the game details modal instead of
   * toggling the selection, and the details modal shows a "remove from
   * favorites" button next to the `.ics` / "locate arena" actions.
   */
  onRemoveFromFavorites?: (game: GameFormatted) => void;
  onToggleBulkSelection?: (game: GameFormatted) => void;
  isBulkSelected?: boolean;
}
