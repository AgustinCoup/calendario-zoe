import { useLayoutEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import type { DateKey } from '../../domain/types'
import { canAnimate } from '../MonthPager'
import { useStepScroll } from '../useStepScroll'

/** A week step only eases the rows in: short, because weeks are stepped often. */
export const WEEK_STEP_MS = 220
const EASE = 'cubic-bezier(0.2, 0.8, 0.3, 1)'
const SLIDE = '5%'
const RESIZING = '.task.resizing'
const TIMELINE_SCROLLER = '.week-scroll'

/** Shift+wheel over a day: scrolls that day's timeline vertically (browsers send it as deltaX). True when handled. */
function scrollTimeline(e: WheelEvent): boolean {
  const scroller = e.shiftKey && e.target instanceof Element ? e.target.closest<HTMLElement>(TIMELINE_SCROLLER) : null
  if (!scroller) return false
  e.preventDefault()
  scroller.scrollTop += e.deltaY || e.deltaX
  return true
}

interface Props {
  /** Monday of the first visible row: when it changes, the weeks moved. */
  firstWeek: DateKey
  /** False while any layer, dialog, annotate mode or drag is active: the wheel then does nothing. */
  enabled: boolean
  onShift: (delta: -1 | 1) => void
  children: ReactNode
}

/**
 * The wheel and the entry animation of the week views. A wrapper OUTSIDE the grid takes the transform (the grid
 * and its cells must stay free of stacking contexts), and only while it plays; reduced motion or the in-app
 * switch skips it. Rows are state (the app's anchor), never scroll position, so one gesture is one week.
 */
export function WeekStepper({ firstWeek, enabled, onShift, children }: Props) {
  const wrap = useRef<HTMLDivElement | null>(null)
  const previous = useRef(firstWeek)
  const { ref } = useStepScroll({
    enabled,
    onStep: onShift,
    stepMs: () => (canAnimate() ? WEEK_STEP_MS : 0),
    // A block being resized (R or its handle) owns the gesture; Shift+wheel scrolls a timeline. Any other wheel steps.
    isIgnored: (e) => wrap.current?.querySelector(RESIZING) != null || scrollTimeline(e),
  })
  const attach = (el: HTMLDivElement | null) => {
    wrap.current = el
    ref(el)
  }

  useLayoutEffect(() => {
    const el = wrap.current
    const from = previous.current
    previous.current = firstWeek
    if (!el || from === firstWeek || !canAnimate()) return
    const direction = firstWeek > from ? 1 : -1
    const animation = el.animate(
      [{ transform: `translateY(${direction > 0 ? '' : '-'}${SLIDE})`, opacity: 0.5 }, { transform: 'translateY(0)', opacity: 1 }],
      { duration: WEEK_STEP_MS, easing: EASE },
    )
    return () => animation.cancel()
  }, [firstWeek])

  return (
    <div className="weeks-wrap" ref={attach}>
      {children}
    </div>
  )
}
