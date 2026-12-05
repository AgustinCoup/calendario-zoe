import { DURATION_MAX_MIN, toMinutes } from '../../domain/duration'
import type { Item } from '../../domain/types'
import type { TimelineRangeName } from '../../prefs/viewPref'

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

interface Span {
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

/**
 * Positions the timed tasks of one day. Tasks that overlap (directly or through a chain) form a cluster:
 * each takes the first free column and the whole cluster shares its widest column count. Pure minutes, so a
 * clock change (a 23- or 25-hour day) never moves anything.
 */
export function layoutTimeline(tasks: readonly Item[], range: TimelineRange): TimelineBlock[] {
  const spans = tasks
    .map((t) => visibleSpan(t, range))
    .filter((s): s is Span => s !== null)
    .sort((a, b) => a.start - b.start || b.end - a.end || a.id.localeCompare(b.id))
  const total = range.endMin - range.startMin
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
    const block = { id: s.id, top: (s.start - range.startMin) / total, height: (s.end - s.start) / total, column, columns: 1 }
    cluster.push(block)
    blocks.push(block)
  }
  close()
  return blocks
}
