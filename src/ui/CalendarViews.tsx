import type { ReactNode } from 'react'
import type { AnnotationStorage } from '../annotations/annotationStorage'
import type { DateKey, Item } from '../domain/types'
import { MonthGrid } from './MonthGrid'
import { MonthPager } from './MonthPager'
import type { CalendarView } from './useCalendarView'
import { TIMELINE_RANGES } from './weeks/timelineLayout'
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
}

/** The month (paged vertically, annotations editable) or the week rows (timelines, annotations read-only). */
export function CalendarViews({
  calendarView, month, items, today, onOpenDay, onOpenTask, isAnnotating, canStep, onShiftMonth, monthOverlay, annotationStorage,
}: Props) {
  if (calendarView.isWeeks) {
    return (
      <WeekStepper firstWeek={calendarView.weeks[0][0]} enabled={canStep} onShift={calendarView.shiftWeeks}>
        <WeekGrid
          weeks={calendarView.weeks}
          items={items}
          today={today}
          range={TIMELINE_RANGES[calendarView.range]}
          onOpenDay={onOpenDay}
          onOpenTask={onOpenTask}
          onShiftWeeks={calendarView.shiftWeeks}
          canStep={canStep}
        />
        <WeekAnnotations storage={annotationStorage} weeks={calendarView.weeks} items={items} />
      </WeekStepper>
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
