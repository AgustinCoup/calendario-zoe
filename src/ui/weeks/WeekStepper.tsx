import { differenceInCalendarDays } from 'date-fns'
import type { ReactNode } from 'react'
import { parseDateKey, shiftDays } from '../../domain/dates'
import type { DateKey } from '../../domain/types'
import { StepTrack } from '../StepTrack'
import type { PageKind } from '../StepTrack'

/** A week step slides the rows by one pane: short, because weeks are stepped often. */
export const WEEK_STEP_MS = 220
const DAYS_PER_WEEK = 7
const RESIZING = '.task.resizing'
const EPOCH_MONDAY = parseDateKey('2000-01-03')

const WEEKS: PageKind<DateKey> = {
  ordinal: (monday) => Math.round(differenceInCalendarDays(parseDateKey(monday), EPOCH_MONDAY) / DAYS_PER_WEEK),
  shift: (monday, delta) => shiftDays(monday, delta * DAYS_PER_WEEK),
}

interface Props {
  /** Monday of the first visible row: when it changes, the weeks moved. */
  firstWeek: DateKey
  /** False while any layer, dialog, annotate mode or drag is active: the wheel then does nothing. */
  enabled: boolean
  onShift: (delta: -1 | 1) => void
  /**
   * Draws the rows that start at `firstWeek`. `isLive` is false for a picture (the outgoing rows, or the neighbour a
   * trackpad reveals). `layoutWeek` is the settled first week: the Fit hours and the row and column weights follow it,
   * so they are recomputed only once a step settles.
   */
  renderWeeks: (firstWeek: DateKey, isLive: boolean, layoutWeek: DateKey) => ReactNode
}

/**
 * The week rows as a carousel (`StepTrack`), like the month pager: rows are state (the app's anchor), never scroll
 * position, so one gesture is one week at most. The track takes a transform only while it moves (the grid and its
 * cells stay free of stacking contexts once settled).
 */
export function WeekStepper({ firstWeek, enabled, onShift, renderWeeks }: Props) {
  return (
    <StepTrack
      className="weeks-wrap"
      page={firstWeek}
      kind={WEEKS}
      stepMs={WEEK_STEP_MS}
      enabled={enabled}
      onShift={onShift}
      // A block being resized (R or its handle) owns the gesture. Any other wheel steps: no timeline scrolls (spec §6.1).
      isIgnored={(viewport) => viewport.querySelector(RESIZING) !== null}
      renderPane={renderWeeks}
    />
  )
}
