import type { DateKey, Item } from '../../domain/types'
import { MIN_BLOCK_PX, elasticDemandPx } from './elasticScale'
import { allDayLinesOf, layoutTimeline } from './timelineLayout'
import type { TimelineRange } from './timelineLayout'

/*
 * Spec tanda 3 §6.2-6.3: the week rows and the weekday columns share the grid by load, as the month does
 * (`computeLayout`, src/domain/layout.ts), with their own measure of need. Weights are `fr` shares.
 */

/** One line of the all-day strip with its gap (weeks.css: --allday-line 17px + --allday-gap 2px). */
export const ALLDAY_LINE_PX = 19
/** A row without tasks: a little less than a light one, so a busy row can take the height it frees. */
export const EMPTY_ROW_WEIGHT = 0.8
/** Any row with a task starts here and grows by its need. */
const ROW_BASE_WEIGHT = 1
/** Each this many px of need add one weight: a light row (a block or two, ~16-40 px) stays near 1. */
const ROW_NEED_PX_PER_WEIGHT = 200
/** However crowded, a row keeps the others readable: at most this weight. */
export const ROW_WEIGHT_MAX = 3
/** A weekday without tasks in any visible row (as the month's COL_WEIGHT_EMPTY). */
export const COL_WEIGHT_EMPTY = 1
/** A weekday with at least one task. */
const COL_WEIGHT_WITH_ITEMS = 1.2
/** Each overlap column past the first (side-by-side blocks on that weekday's timeline). */
const COL_WEIGHT_PER_OVERLAP = 0.3
/** Title length counts up to this many characters; longer ones are cut with an ellipsis anyway. */
const TITLE_CHARS_CAP = 30
const COL_WEIGHT_PER_TITLE_CHAR = 0.01
/** No weekday widens past this, so no other day becomes unreadable (spec §6.3). */
export const COL_WEIGHT_MAX = 2.2

/**
 * A week cell's height around its strip and timeline (base.css .cell 1px borders, weeks.css .week-cell 2px padding,
 * the 17px day number and the 2px gap after it; today trades 1px of padding for its thicker border).
 */
export const CELL_CHROME_PX = 2 * 1 + 2 * 2 + 17 + 2
/** The gap between grid tracks (base.css .grid, weeks.css .week-bands). */
export const GRID_GAP_PX = 3
/** The least timeline a row keeps under its strip: one block's title line. */
export const MIN_TIMELINE_PX = MIN_BLOCK_PX

export interface WeekLayout {
  rowWeights: number[]
  colWeights: number[]
  /**
   * The px each row asks before its share counts: its chrome, its strip (ALLDAY_LINE_PX per line: lines and gaps,
   * the strip's own gap to the timeline included) and MIN_TIMELINE_PX. Small viewports only: elsewhere the shares
   * are larger.
   */
  rowFloorsPx: number[]
}

/** The dated tasks of each day, in the order given (undated ones left out). */
export function itemsByDay(items: readonly Item[]): Map<DateKey, Item[]> {
  const map = new Map<DateKey, Item[]>()
  for (const item of items) if (item.date) map.set(item.date, [...(map.get(item.date) ?? []), item])
  return map
}

/**
 * What a week row needs (px). Spec §6.2 gives more height to "la semana que necesita más espacio vertical"; with
 * §6.4 the seven days share one elastic scale and one strip height, so the row needs what that shared scale needs:
 * the elastic demand of all its timed tasks together (tasks at the same time on different days count once, at
 * different times they add up) plus the lines of its busiest strip (`allDayLinesOf`, as WeekRow draws it). Read
 * this way, not as the single busiest day: a day with a full strip and another with a crowded hour need both.
 */
function rowNeedPx(days: readonly (readonly Item[])[], range: TimelineRange): number {
  const timed = days.flat().filter((item) => item.start)
  return elasticDemandPx(timed, range) + allDayLinesOf(days) * ALLDAY_LINE_PX
}

function rowWeight(week: readonly DateKey[], byDay: ReadonlyMap<DateKey, readonly Item[]>, range: TimelineRange): number {
  const need = rowNeedPx(week.map((key) => byDay.get(key) ?? []), range)
  return need === 0 ? EMPTY_ROW_WEIGHT : Math.min(ROW_WEIGHT_MAX, ROW_BASE_WEIGHT + need / ROW_NEED_PX_PER_WEIGHT)
}

/** The side-by-side columns a day's timeline draws at its most crowded (0 without timed tasks). */
const overlapColumns = (items: readonly Item[], range: TimelineRange): number =>
  Math.max(0, ...layoutTimeline(items, range).map((block) => block.columns))

function colWeight(days: readonly (readonly Item[])[], range: TimelineRange): number {
  const items = days.flat()
  if (items.length === 0) return COL_WEIGHT_EMPTY
  const columns = Math.max(...days.map((day) => overlapColumns(day, range)))
  const titleChars = Math.min(TITLE_CHARS_CAP, Math.max(...items.map((item) => item.title.length)))
  const weight = COL_WEIGHT_WITH_ITEMS + Math.max(0, columns - 1) * COL_WEIGHT_PER_OVERLAP + titleChars * COL_WEIGHT_PER_TITLE_CHAR
  return Math.min(COL_WEIGHT_MAX, weight)
}

/**
 * The weights of the visible week rows and of the seven weekday columns. A row weighs by what its shared scale
 * and strip need; a column by the busiest timeline and the longest title of that weekday across every visible row. Only the tasks
 * given count (the caller applies the folder filter). Pure minutes and date keys: a 23- or 25-hour day weighs like
 * any other. With one week the row weight is moot; the columns still adapt.
 */
export function computeWeekLayout(weeks: DateKey[][], byDay: ReadonlyMap<DateKey, readonly Item[]>, range: TimelineRange): WeekLayout {
  const rowWeights = weeks.map((week) => rowWeight(week, byDay, range))
  const rowFloorsPx = weeks.map((week) => CELL_CHROME_PX + allDayLinesOf(week.map((key) => byDay.get(key) ?? [])) * ALLDAY_LINE_PX + MIN_TIMELINE_PX)
  const colWeights = Array.from({ length: weeks[0]?.length ?? 0 }, (_, c) =>
    colWeight(weeks.map((week) => byDay.get(week[c]) ?? []), range),
  )
  return { rowWeights, colWeights, rowFloorsPx }
}

/** Grid tracks for `weights`: shrinkable (`minmax(0, …)`), so a track never grows past its share and nothing scrolls. */
export const weekTracks = (weights: readonly number[]): string =>
  weights.map((weight) => `minmax(0, ${weight.toFixed(2)}fr)`).join(' ')

/**
 * The row tracks: each row's fr share, but never less than its floor (`rowFloorsPx`), and no floor more than an
 * even split of `room` (a CSS length expression: the height the rows share, e.g. `100% - 9px`), so the floors fit
 * together whatever the viewport: the grid never overflows and nothing scrolls. A row whose share is under its floor
 * takes the floor; the rest is shared by weight.
 */
export const weekRowTracks = ({ rowWeights, rowFloorsPx }: WeekLayout, room: string): string =>
  rowWeights
    .map((weight, i) => `minmax(min(${rowFloorsPx[i]}px, calc((${room}) / ${rowWeights.length})), ${weight.toFixed(2)}fr)`)
    .join(' ')
