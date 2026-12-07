import type { DateKey, Item } from '../../domain/types'
import { elasticDemandPx } from './elasticScale'
import { ALLDAY_MAX_LINES, layoutTimeline } from './timelineLayout'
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

export interface WeekLayout {
  rowWeights: number[]
  colWeights: number[]
}

/** The dated tasks of each day, in the order given (undated ones left out). */
export function itemsByDay(items: readonly Item[]): Map<DateKey, Item[]> {
  const map = new Map<DateKey, Item[]>()
  for (const item of items) if (item.date) map.set(item.date, [...(map.get(item.date) ?? []), item])
  return map
}

/**
 * What one day needs (px): the height its timed blocks need to be readable on the elastic scale (§6.4: shorter
 * and denser tasks ask more) plus its all-day lines (the strip never holds more than ALLDAY_MAX_LINES).
 */
function dayNeedPx(items: readonly Item[], range: TimelineRange): number {
  const timed = items.filter((item) => item.start)
  const allDayLines = Math.min(ALLDAY_MAX_LINES, items.length - timed.length)
  return elasticDemandPx(timed, range) + allDayLines * ALLDAY_LINE_PX
}

function rowWeight(week: readonly DateKey[], byDay: ReadonlyMap<DateKey, readonly Item[]>, range: TimelineRange): number {
  const need = Math.max(0, ...week.map((key) => dayNeedPx(byDay.get(key) ?? [], range)))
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
 * The weights of the visible week rows and of the seven weekday columns. A row weighs by its most demanding day;
 * a column by the busiest timeline and the longest title of that weekday across every visible row. Only the tasks
 * given count (the caller applies the folder filter). Pure minutes and date keys: a 23- or 25-hour day weighs like
 * any other. With one week the row weight is moot; the columns still adapt.
 */
export function computeWeekLayout(weeks: DateKey[][], byDay: ReadonlyMap<DateKey, readonly Item[]>, range: TimelineRange): WeekLayout {
  const rowWeights = weeks.map((week) => rowWeight(week, byDay, range))
  const colWeights = Array.from({ length: weeks[0]?.length ?? 0 }, (_, c) =>
    colWeight(weeks.map((week) => byDay.get(week[c]) ?? []), range),
  )
  return { rowWeights, colWeights }
}

/** Grid tracks for `weights`: shrinkable (`minmax(0, …)`), so a track never grows past its share and nothing scrolls. */
export const weekTracks = (weights: readonly number[]): string =>
  weights.map((weight) => `minmax(0, ${weight.toFixed(2)}fr)`).join(' ')
