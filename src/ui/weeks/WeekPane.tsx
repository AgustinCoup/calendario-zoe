import { useMemo } from 'react'
import type { AnnotationStorage } from '../../annotations/annotationStorage'
import { weeksFrom } from '../../domain/dates'
import type { DateKey, Item } from '../../domain/types'
import type { TimelineFit, TimelineRangeName } from '../../prefs/viewPref'
import { TIMELINE_RANGES } from './timelineLayout'
import type { TimelineRange } from './timelineLayout'
import { activeRange } from './timelineRange'
import { WeekAnnotations } from './WeekAnnotations'
import { WeekGrid } from './WeekGrid'
import { computeWeekLayout, itemsByDay } from './weekLayout'

type WeekCount = 1 | 2 | 3

interface Props {
  /** Monday of the pane's first row. */
  firstWeek: DateKey
  /** Monday of the settled view's first row: its tasks decide the Fit hours of every pane while a step slides. */
  layoutWeek: DateKey
  count: WeekCount
  /** False for a picture of the rows (outgoing, or revealed by a gesture): inert, and out of drag and drop. */
  isLive: boolean
  /** The tasks to draw, folder filter already applied. */
  items: Item[]
  today: DateKey
  preset: TimelineRangeName
  fit: TimelineFit
  /** A drag or a resize is on: in Fit the hours open to the union with the Fixed preset. */
  isStretching: boolean
  onOpenDay: (key: DateKey, opener: HTMLElement) => void
  onOpenTask: (id: string, anchor: HTMLElement) => void
  onShiftWeeks: (delta: -1 | 1) => void
  canStep: boolean
  annotationStorage: AnnotationStorage
}

/**
 * The hours the week rows draw: the Fixed preset, or (Fit) those the timed tasks of every row of `weeks` need, one
 * range for the whole view. Kept by value, so an edit that changes nothing in it re-lays out nothing.
 */
function useWeekRange(weeks: DateKey[][], items: readonly Item[], preset: TimelineRangeName, fit: TimelineFit, isStretching: boolean): TimelineRange {
  const timed = useMemo(() => {
    const days = new Set(weeks.flat())
    return items.filter((i) => i.start && i.date && days.has(i.date))
  }, [weeks, items])
  const { startMin, endMin } = activeRange(timed, TIMELINE_RANGES[preset], fit, isStretching)
  return useMemo(() => ({ startMin, endMin }), [startMin, endMin])
}

/** One pane of the week carousel: the rows (timelines) and the read-only annotations over them. */
export function WeekPane(props: Props) {
  const { firstWeek, layoutWeek, count, isLive, items, preset, fit, isStretching } = props
  const weeks = useMemo(() => weeksFrom(firstWeek, count), [firstWeek, count])
  const layoutWeeks = useMemo(() => weeksFrom(layoutWeek, count), [layoutWeek, count])
  const range = useWeekRange(layoutWeeks, items, preset, fit, isStretching)
  // Computed once for the rows and the notes over them, so the two can never disagree.
  const layout = useMemo(() => computeWeekLayout(weeks, itemsByDay(items), range), [weeks, items, range])
  return (
    <>
      <WeekGrid
        weeks={weeks}
        items={items}
        today={props.today}
        range={range}
        layout={layout}
        onOpenDay={props.onOpenDay}
        onOpenTask={props.onOpenTask}
        onShiftWeeks={props.onShiftWeeks}
        canStep={props.canStep}
        isInert={!isLive}
      />
      <WeekAnnotations storage={props.annotationStorage} weeks={weeks} items={items} layout={layout} />
    </>
  )
}
