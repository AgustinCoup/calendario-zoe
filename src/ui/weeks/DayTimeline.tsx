import { useEffect, useMemo, useRef } from 'react'
import type { CSSProperties } from 'react'
import { DURATION_STEP_MIN, toMinutes } from '../../domain/duration'
import type { Item } from '../../domain/types'
import { prefersReducedMotion } from '../../prefs/motion'
import { TaskBlock } from '../TaskBlock'
import { layoutTimeline } from './timelineLayout'
import type { TimelineRange } from './timelineLayout'

/** Where a drag would land on this day (a start and how long the dragged task lasts). */
export interface GhostSpec {
  start: string
  durationMin: number
}

interface Props {
  /** The day's timed tasks (untimed ones belong to the all-day strip). */
  items: readonly Item[]
  range: TimelineRange
  onOpenTask: (id: string, anchor: HTMLElement) => void
  isTabStop: boolean
  ghost?: GhostSpec | null
  /** Scroll the ghost into view when it moves (keyboard drags only). */
  revealGhost?: boolean
}

const MINUTES_PER_HOUR = 60
/** A label every this many hours keeps a narrow cell readable. */
const TICK_EVERY_HOURS = 3
const toPercent = (fraction: number) => `${fraction * 100}%`

/** The vertical line of one day: hour ticks behind, tasks as absolutely positioned blocks (height follows duration). */
export function DayTimeline({ items, range, onOpenTask, isTabStop, ghost = null, revealGhost = false }: Props) {
  const blocks = useMemo(() => layoutTimeline(items, range), [items, range])
  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items])
  const ghostRef = useRef<HTMLDivElement>(null)
  const total = range.endMin - range.startMin
  const ticks = Array.from(
    { length: Math.ceil(total / MINUTES_PER_HOUR / TICK_EVERY_HOURS) },
    (_, n) => range.startMin + n * TICK_EVERY_HOURS * MINUTES_PER_HOUR,
  )
  // A keyboard drag can aim at an hour outside the visible part of the scrolling cell: bring the ghost into view.
  useEffect(() => {
    if (revealGhost) ghostRef.current?.scrollIntoView?.({ block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
  }, [ghost?.start, revealGhost])
  const ghostStyle = (spec: GhostSpec): CSSProperties => {
    const from = Math.max(range.startMin, toMinutes(spec.start))
    // Before the range start the ghost is pinned at the top, one step tall (as the blocks are).
    const to = Math.max(from + DURATION_STEP_MIN, Math.min(range.endMin, toMinutes(spec.start) + spec.durationMin))
    return { top: toPercent((from - range.startMin) / total), height: toPercent((to - from) / total) }
  }
  return (
    <div className="day-timeline" data-testid="day-timeline" style={{ '--hours': total / MINUTES_PER_HOUR } as CSSProperties}>
      {ticks.map((minute) => (
        <span key={minute} className="hour-tick" aria-hidden="true" style={{ top: toPercent((minute - range.startMin) / total) }}>
          {String(minute / MINUTES_PER_HOUR).padStart(2, '0')}
        </span>
      ))}
      {blocks.map((b) => {
        const item = byId.get(b.id) as Item
        const placement: CSSProperties = {
          top: toPercent(b.top),
          height: toPercent(b.height),
          left: toPercent(b.column / b.columns),
          width: toPercent(1 / b.columns),
        }
        return <TaskBlock key={b.id} item={item} onOpen={onOpenTask} isTabStop={isTabStop} timeline={placement} timelineRange={range} />
      })}
      {ghost && <div ref={ghostRef} className="drop-ghost" aria-hidden="true" style={ghostStyle(ghost)} />}
    </div>
  )
}
