import { useCallback, useRef } from 'react'

/** Accumulated vertical delta (px) that makes a step: one mouse notch (100) or ~3 Firefox lines (48) pass it. */
export const WHEEL_THRESHOLD_PX = 40
/** A pause this long between wheel events ends a gesture, so its inertial tail cannot start a second step. */
export const WHEEL_QUIET_MS = 150
const LINE_HEIGHT_PX = 16
const PAGE_HEIGHT_PX = 800
const LINE_MODE = 1
const PAGE_MODE = 2

export interface StepScrollOptions {
  /** False while any layer, dialog, annotate mode or drag is active: the wheel is then left completely alone. */
  enabled: boolean
  /** +1 = downward (the future), -1 = upward. */
  onStep: (direction: 1 | -1) => void
  /** How long a step animates; new gestures are ignored meanwhile. A function is read at every gesture (0 = no animation). */
  stepMs: number | (() => number)
  /** A wheel the caller handles itself (it may scroll something): never steps and absorbs the rest of its gesture. */
  isIgnored?: (e: WheelEvent) => boolean
}

interface Gesture {
  accumulated: number
  lastEventAt: number
  /** The current gesture already produced its step: the rest of it (inertia) is absorbed. */
  isSpent: boolean
  lockedUntil: number
}

const toPixels = (e: WheelEvent) => {
  if (e.deltaMode === LINE_MODE) return e.deltaY * LINE_HEIGHT_PX
  return e.deltaMode === PAGE_MODE ? e.deltaY * PAGE_HEIGHT_PX : e.deltaY
}

/**
 * Wheel/trackpad scrolling that moves in whole steps: one gesture = one step. `ref` attaches a native
 * non-passive listener (React's own wheel listener is passive); `handlers.onWheel` is the same logic for direct use.
 */
export function useStepScroll(options: StepScrollOptions) {
  const optionsRef = useRef(options)
  optionsRef.current = options
  const gesture = useRef<Gesture>({ accumulated: 0, lastEventAt: -Infinity, isSpent: false, lockedUntil: -Infinity })

  const onWheel = useCallback((e: WheelEvent) => {
    const { enabled, onStep, stepMs, isIgnored } = optionsRef.current
    // Disabled: no state change and no preventDefault, so inner scrolling and text fields keep working.
    if (!enabled) return
    const g = gesture.current
    const isNewGesture = e.timeStamp - g.lastEventAt > WHEEL_QUIET_MS
    if (isIgnored?.(e)) {
      // The caller handled it (e.g. scrolled something): it belongs to the gesture, so what follows within the quiet
      // gap is the same gesture and is absorbed, never a fresh one that could step.
      g.accumulated = 0
      g.isSpent = true
      g.lastEventAt = e.timeStamp
      return
    }
    if (e.ctrlKey || e.deltaY === 0 || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return
    e.preventDefault()
    if (isNewGesture) {
      g.accumulated = 0
      g.isSpent = false
    }
    g.lastEventAt = e.timeStamp
    if (g.isSpent || e.timeStamp < g.lockedUntil) return
    const delta = toPixels(e)
    if (Math.sign(delta) !== Math.sign(g.accumulated)) g.accumulated = 0
    g.accumulated += delta
    if (Math.abs(g.accumulated) < WHEEL_THRESHOLD_PX) return
    const direction = g.accumulated > 0 ? 1 : -1
    g.accumulated = 0
    g.isSpent = true
    g.lockedUntil = e.timeStamp + (typeof stepMs === 'function' ? stepMs() : stepMs)
    onStep(direction)
  }, [])

  const element = useRef<HTMLElement | null>(null)
  const ref = useCallback(
    (el: HTMLElement | null) => {
      element.current?.removeEventListener('wheel', onWheel)
      element.current = el
      el?.addEventListener('wheel', onWheel, { passive: false })
    },
    [onWheel],
  )

  return { ref, handlers: { onWheel } }
}
