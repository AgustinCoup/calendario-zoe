import { DURATION_MAX_MIN, toMinutes } from '../../domain/duration'
import type { Item } from '../../domain/types'
import type { TimelineRangeName } from '../../prefs/viewPref'
import { linearScale, scaleAt } from './elasticScale'
import type { ElasticScale } from './elasticScale'

/** Spec §5: a task with a start and no duration lasts an hour. */
export const DEFAULT_DURATION_MIN = 60
/** A task (or a drop ghost) wholly outside a Fixed range is pinned to the nearest edge, this many minutes tall. */
export const PINNED_SPAN_MIN = 15

export interface TimelineRange {
  startMin: number
  endMin: number
}

/** The Fixed presets (spec tanda 3 §6.5): `day` 06:00-24:00 (default), `full` 00:00-24:00, `work` 08:00-20:00. */
export const TIMELINE_RANGES: Readonly<Record<TimelineRangeName, TimelineRange>> = {
  day: { startMin: 6 * 60, endMin: DURATION_MAX_MIN },
  full: { startMin: 0, endMin: DURATION_MAX_MIN },
  work: { startMin: 8 * 60, endMin: 20 * 60 },
}

export interface TimelineBlock {
  id: string
  /** Fractions (0-1) of the range's height. */
  top: number
  height: number
  column: number
  columns: number
}

/** A timed task as drawn: its minutes cut at the range (or pinned to its edge). */
export interface Span {
  id: string
  start: number
  end: number
}

/**
 * The part of `start`-`end` (minutes) that falls inside the range. One wholly before it is pinned at the top and
 * one wholly after it (only a range that ends before 24:00, 08-20) at the bottom, PINNED_SPAN_MIN tall: the
 * nearest edge keeps "earlier" and "later" readable. A Fit range always holds every task, so this never happens
 * there. Blocks and the drop ghost share it.
 */
export function clipToRange(start: number, end: number, range: TimelineRange): { start: number; end: number } {
  if (start >= range.endMin) return { start: range.endMin - PINNED_SPAN_MIN, end: range.endMin }
  if (end <= range.startMin) return { start: range.startMin, end: range.startMin + PINNED_SPAN_MIN }
  return { start: Math.max(start, range.startMin), end: Math.min(end, range.endMin) }
}

function visibleSpan(item: Item, range: TimelineRange): Span | null {
  if (!item.start) return null
  const start = toMinutes(item.start)
  return { id: item.id, ...clipToRange(start, start + (item.durationMin ?? DEFAULT_DURATION_MIN), range) }
}

/** The drawn spans of the timed tasks (untimed ones left out), earliest first, longest first on a tie. */
export const timedSpans = (tasks: readonly Item[], range: TimelineRange): Span[] =>
  tasks
    .map((t) => visibleSpan(t, range))
    .filter((s): s is Span => s !== null)
    .sort((a, b) => a.start - b.start || b.end - a.end || a.id.localeCompare(b.id))

/** Where `start`-`end` (minutes) is drawn, as fractions of the timeline: cut or pinned like a block, then scaled. */
export function placeSpan(start: number, end: number, scale: ElasticScale): { top: number; height: number } {
  const clipped = clipToRange(start, end, scale.range)
  const top = scaleAt(scale, clipped.start)
  return { top, height: scaleAt(scale, clipped.end) - top }
}

/**
 * Positions the timed tasks of one day. Tasks that overlap (directly or through a chain) form a cluster:
 * each takes the first free column and the whole cluster shares its widest column count. Pure minutes, so a
 * clock change (a 23- or 25-hour day) never moves anything. Top and height go through the row's `scale`.
 */
export function layoutTimeline(tasks: readonly Item[], range: TimelineRange, scale: ElasticScale = linearScale(range)): TimelineBlock[] {
  const spans = timedSpans(tasks, range)
  const blocks: TimelineBlock[] = []
  let cluster: TimelineBlock[] = []
  let columnEnds: number[] = []
  let clusterEnd = -Infinity
  const close = () => {
    for (const b of cluster) b.columns = columnEnds.length
    cluster = []
    columnEnds = []
  }
  for (const s of spans) {
    if (s.start >= clusterEnd) close()
    clusterEnd = cluster.length === 0 ? s.end : Math.max(clusterEnd, s.end)
    let column = columnEnds.findIndex((end) => end <= s.start)
    if (column < 0) column = columnEnds.length
    columnEnds[column] = s.end
    const top = scaleAt(scale, s.start)
    const block = { id: s.id, top, height: scaleAt(scale, s.end) - top, column, columns: 1 }
    cluster.push(block)
    blocks.push(block)
  }
  close()
  return blocks
}

const MINUTES_PER_HOUR = 60
/** An hour label needs this much height (px) below the previous drawn one, and above the timeline's bottom. */
export const TICK_MIN_PX = 12

/**
 * The whole hours of the range (never its end) whose label fits: each at least TICK_MIN_PX below the previous
 * drawn label and above the bottom, on a timeline `heightPx` tall. Compressed hours are left out, never overlapped.
 */
export function hourLabels(scale: ElasticScale, heightPx: number): number[] {
  const { startMin, endMin } = scale.range
  const first = Math.ceil(startMin / MINUTES_PER_HOUR) * MINUTES_PER_HOUR
  const hours = Array.from({ length: Math.max(0, Math.ceil((endMin - first) / MINUTES_PER_HOUR)) }, (_, i) => first + i * MINUTES_PER_HOUR)
  return hours.reduce<{ labels: number[]; lastPx: number }>(
    (acc, minute) => {
      const top = scaleAt(scale, minute) * heightPx
      const fits = top - acc.lastPx >= TICK_MIN_PX && top <= heightPx - TICK_MIN_PX
      return fits ? { labels: [...acc.labels, minute], lastPx: top } : acc
    },
    { labels: [], lastPx: -Infinity },
  ).labels
}

/** Spec §6.7: the all-day strip of a week row is never taller than this many lines (the rest goes to "+N más"). */
export const ALLDAY_MAX_LINES = 3

/** The lines the all-day strips of a row share: its busiest day's untimed tasks, at most ALLDAY_MAX_LINES. */
export const allDayLinesOf = (days: readonly (readonly Item[])[]): number =>
  Math.min(ALLDAY_MAX_LINES, Math.max(0, ...days.map((day) => day.filter((item) => !item.start).length)))
