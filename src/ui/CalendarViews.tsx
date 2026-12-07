import { useContext, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { AnnotationStorage } from '../annotations/annotationStorage'
import { DRAG_STEP_MIN } from '../dnd/dragStep'
import { WeekDragContext } from '../dnd/WeekDragContext'
import type { DateKey, Item } from '../domain/types'
import { MonthGrid } from './MonthGrid'
import { MonthPager } from './MonthPager'
import type { CalendarView } from './useCalendarView'
import { TIMELINE_RANGES } from './weeks/timelineLayout'
import type { TimelineRange } from './weeks/timelineLayout'
import { activeRange } from './weeks/timelineRange'
import { WeekAnnotations } from './weeks/WeekAnnotations'
import { WeekGrid } from './weeks/WeekGrid'
import { WeekStepper } from './weeks/WeekStepper'

type Month = { year: number; monthIndex: number }

interface Props {
  calendarView: CalendarView
  month: Month
  /** The tasks to draw, folder filter already applied. */
  items: Item[]
  today: DateKey
  onOpenDay: (key: DateKey, opener: HTMLElement) => void
  onOpenTask: (id: string, anchor: HTMLElement) => void
  isAnnotating: boolean
  /** The month pager and the week rows step only when nothing else is open or in progress. */
  canStep: boolean
  onShiftMonth: (delta: -1 | 1) => void
  /** The editable annotation layer of the displayed month (month view only). */
  monthOverlay: ReactNode
  annotationStorage: AnnotationStorage
  /** A drag (pointer or keyboard) is active: in Fit the hours open to the union with the Fixed preset (a resize too). */
  isDragging: boolean
}

/**
 * The hours the week rows draw: the Fixed preset, or (Fit) those the timed tasks of every visible row need, one
 * range for the whole view. Kept by value, so an edit that changes nothing in it re-lays out nothing.
 */
function useWeekRange(calendarView: CalendarView, items: readonly Item[], isDragging: boolean): TimelineRange {
  const { weeks, range, fit } = calendarView
  const timed = useMemo(() => {
    const days = new Set(weeks.flat())
    return items.filter((i) => i.start && i.date && days.has(i.date))
  }, [weeks, items])
  const { startMin, endMin } = activeRange(timed, TIMELINE_RANGES[range], fit, isDragging)
  return useMemo(() => ({ startMin, endMin }), [startMin, endMin])
}

interface WeekStepProps {
  stepMin: number
  onResizeActive: (isActive: boolean) => void
  children: ReactNode
}

/**
 * The week views' own drag precision (spec §6.6) and resize listener on top of the shell's drag state; children
 * are left as they are.
 */
function WeekStep({ stepMin, onResizeActive, children }: WeekStepProps) {
  const shell = useContext(WeekDragContext)
  const value = useMemo(() => ({ ...shell, stepMin, onResizeActive }), [shell, stepMin, onResizeActive])
  return <WeekDragContext.Provider value={value}>{children}</WeekDragContext.Provider>
}

/** The month (paged vertically, annotations editable) or the week rows (timelines, annotations read-only). */
export function CalendarViews({
  calendarView, month, items, today, onOpenDay, onOpenTask, isAnnotating, canStep, onShiftMonth, monthOverlay, annotationStorage,
  isDragging,
}: Props) {
  // A block being stretched opens the Fit hours like a drag does ("soltar y estirar", spec §6.5-6.6).
  const [isResizing, setIsResizing] = useState(false)
  const range = useWeekRange(calendarView, items, isDragging || isResizing)
  if (calendarView.isWeeks) {
    return (
      <WeekStep stepMin={DRAG_STEP_MIN[calendarView.weeks.length as 1 | 2 | 3]} onResizeActive={setIsResizing}>
        <WeekStepper firstWeek={calendarView.weeks[0][0]} enabled={canStep} onShift={calendarView.shiftWeeks}>
          <WeekGrid
            weeks={calendarView.weeks}
            items={items}
            today={today}
            range={range}
            onOpenDay={onOpenDay}
            onOpenTask={onOpenTask}
            onShiftWeeks={calendarView.shiftWeeks}
            canStep={canStep}
          />
          <WeekAnnotations storage={annotationStorage} weeks={calendarView.weeks} items={items} range={range} />
        </WeekStepper>
      </WeekStep>
    )
  }
  return (
    <MonthPager
      month={month}
      enabled={canStep}
      onShift={onShiftMonth}
      renderMonth={(m, isLive) => (
        <MonthGrid
          month={m}
          items={items}
          today={today}
          onOpenDay={onOpenDay}
          onOpenTask={onOpenTask}
          onShiftMonth={onShiftMonth}
          isInert={isAnnotating || !isLive}
        />
      )}
      overlay={monthOverlay}
    />
  )
}
