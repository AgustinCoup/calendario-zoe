import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { shiftDays, weeksFrom } from '../domain/dates'
import type { DateKey } from '../domain/types'
import { loadTimelineFit, loadTimelineRange, loadViewPref, saveTimelineFit, saveTimelineRange, saveViewPref } from '../prefs/viewPref'
import type { TimelineFit, TimelineRangeName, ViewMode } from '../prefs/viewPref'
import { useViewHotkeys } from './useViewHotkeys'
import { endViewTransition, withViewTransition } from './viewTransition'

type Month = { year: number; monthIndex: number }

const WEEK_COUNT: Record<ViewMode, 0 | 1 | 2 | 3> = { month: 0, weeks1: 1, weeks2: 2, weeks3: 3 }
const DAYS_PER_WEEK = 7
const monthOf = (key: DateKey): Month => ({ year: Number(key.slice(0, 4)), monthIndex: Number(key.slice(5, 7)) - 1 })

interface Options {
  today: DateKey
  month: Month
  setMonth: (month: Month) => void
  /** False while any layer, dialog, annotate mode or drag is up: the 1-4 keys then do nothing. */
  hotkeysEnabled: boolean
  /** Called before the view changes (closes the day panel and the popover). */
  onBeforeChange: () => void
}

const focusIsInGrid = () => document.activeElement?.closest('[role="grid"]') != null

/**
 * Which calendar view is showing (month, or 1/2/3 week rows) and what it needs: the weeks on screen, the timeline
 * range (a Fixed preset, or Fit to the tasks), the month the top bar names. Month -> weeks starts from the week of today; weeks -> month goes to the
 * month of the first visible row; stepping moves the anchor one week. The view, the preset and Fit
 * are remembered in the prefs. A view change from a focused cell leaves focus on the new grid's tab stop.
 */
export function useCalendarView({ today, month, setMonth, hotkeysEnabled, onBeforeChange }: Options) {
  const [view, setView] = useState<ViewMode>(loadViewPref)
  const [range, setRange] = useState<TimelineRangeName>(loadTimelineRange)
  const [fit, setFit] = useState<TimelineFit>(loadTimelineFit)
  const [anchor, setAnchor] = useState<DateKey>(today)
  const keepGridFocus = useRef(false)
  const count = WEEK_COUNT[view]
  const weeks = useMemo(() => (count === 0 ? [] : weeksFrom(anchor, count)), [anchor, count])

  // The state a switch starts from: current even when an earlier switch is still waiting for the browser's transition.
  const latest = useRef({ view, weeks })
  latest.current = { view, weeks }

  const changeView = useCallback(
    (next: ViewMode) => {
      endViewTransition()
      const { view, weeks } = latest.current
      if (next === view) return
      onBeforeChange()
      // A short fade of the calendar area; the update itself is the same with or without it.
      withViewTransition(() => {
        keepGridFocus.current = focusIsInGrid()
        if (view === 'month') setAnchor(today)
        else if (next === 'month') setMonth(monthOf(weeks[0][0]))
        setView(next)
        saveViewPref(next)
      })
    },
    [today, setMonth, onBeforeChange],
  )
  const shiftWeeks = useCallback(
    (delta: -1 | 1) => {
      onBeforeChange()
      setAnchor((a) => shiftDays(a, delta * DAYS_PER_WEEK))
    },
    [onBeforeChange],
  )
  // The old grid is gone (month <-> weeks): focus would fall to <body>. A grid that kept its own focus is left alone.
  useLayoutEffect(() => {
    if (!keepGridFocus.current) return
    keepGridFocus.current = false
    if (document.activeElement?.getAttribute('role') !== 'gridcell') document.querySelector<HTMLElement>('[role="gridcell"][tabindex="0"]')?.focus({ preventScroll: true })
  }, [view, count])
  const changeRange = useCallback((next: TimelineRangeName) => {
    setRange(next)
    saveTimelineRange(next)
  }, [])
  const changeFit = useCallback((next: TimelineFit) => {
    setFit(next)
    saveTimelineFit(next)
  }, [])
  useViewHotkeys(changeView, hotkeysEnabled)
  useEffect(() => endViewTransition, [])

  return {
    view,
    changeView,
    range,
    changeRange,
    fit,
    changeFit,
    weeks,
    shiftWeeks,
    isWeeks: count > 0,
    /** The month the top bar names: the displayed one, or the one of the first visible week. */
    labelMonth: count > 0 ? monthOf(weeks[0][0]) : month,
  }
}

export type CalendarView = ReturnType<typeof useCalendarView>
