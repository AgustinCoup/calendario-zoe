import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { prefersReducedMotion } from '../prefs/motion'
import { useStepScroll } from './useStepScroll'

type Month = { year: number; monthIndex: number }

/** One step of the pager: long enough to read as a page turn, short enough to never feel like waiting. */
export const MONTH_STEP_MS = 360
const EASE = 'cubic-bezier(0.2, 0.8, 0.3, 1)'

interface Props {
  month: Month
  /** False while any layer, dialog, annotate mode or drag is active: the wheel then does nothing. */
  enabled: boolean
  onShift: (delta: -1 | 1) => void
  /** Draws one month; `isLive` is false for the outgoing month, which is a picture only. */
  renderMonth: (month: Month, isLive: boolean) => ReactNode
  /** The annotation layer: drawn only over the settled month, never while two months are on screen. */
  overlay: ReactNode
}

const ordinal = (m: Month) => m.year * 12 + m.monthIndex
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
const label = (m: Month) => capitalize(format(new Date(m.year, m.monthIndex, 1), "MMMM 'de' yyyy", { locale: es }))
export const canAnimate = () => !prefersReducedMotion() && typeof Element.prototype.animate === 'function'

/**
 * Pages through months: a controlled transform, not scroll-snap, so exactly one month moves per step and the
 * month shown is always the app's `month` (state, focus, annotations stay in one place). Settled, one month is
 * mounted; while stepping, the outgoing one sits next to it in a track that slides by one pane (2 mounted).
 */
export function MonthPager({ month, enabled, onShift, renderMonth, overlay }: Props) {
  const [shown, setShown] = useState(month)
  const [step, setStep] = useState<{ from: Month; direction: 1 | -1 } | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const trackRef = useRef<HTMLDivElement>(null)
  const { ref } = useStepScroll({ enabled, onStep: onShift, stepMs: () => (canAnimate() ? MONTH_STEP_MS : 0) })

  // Derived during render: the new month and the outgoing one must appear in the same commit (no flash).
  if (ordinal(month) !== ordinal(shown)) {
    const delta = ordinal(month) - ordinal(shown)
    setShown(month)
    setStep(Math.abs(delta) === 1 && canAnimate() ? { from: shown, direction: delta > 0 ? 1 : -1 } : null)
    setAnnouncement(label(month))
  }

  useLayoutEffect(() => {
    const track = trackRef.current
    if (!step || !track) return
    const { direction } = step
    const keyframes = [{ transform: 'translateY(0)' }, { transform: 'translateY(-50%)' }]
    const animation = track.animate(direction > 0 ? keyframes : [...keyframes].reverse(), {
      duration: MONTH_STEP_MS,
      easing: EASE,
      fill: 'forwards',
    })
    animation.onfinish = () => setStep(null)
    // Already over (an environment without animation, e.g. a test stand-in): settle now.
    if (animation.playState === 'finished') setStep(null)
    return () => animation.cancel()
  }, [step])

  return (
    <div className="month-pager" ref={ref}>
      <div className="pager-track" ref={trackRef} data-stepping={step !== null}>
        {step && (
          <div className="pager-pane" key="out" style={{ order: step.direction > 0 ? 0 : 1 }} aria-hidden="true" inert>
            {renderMonth(step.from, false)}
          </div>
        )}
        <div className="pager-pane" key="cur" style={{ order: step && step.direction < 0 ? 0 : 1 }}>
          {renderMonth(month, true)}
        </div>
      </div>
      {!step && overlay}
      <div className="sr-only" role="status" aria-live="polite" aria-label="Mes mostrado">{announcement}</div>
    </div>
  )
}
