import { useCallback, useEffect, useRef } from 'react'
import { isTrackpadWheel } from './wheelKind'

/** Accumulated vertical delta (px) that makes a step: one mouse notch (100) or ~3 Firefox lines (48) pass it. */
export const WHEEL_THRESHOLD_PX = 40
/** A pause this long between wheel events ends a gesture, so its inertial tail cannot start a second step. */
export const WHEEL_QUIET_MS = 150
/** A trackpad gesture that ends this far (a fraction of one pane) from where it started steps; a shorter one springs back. */
export const FOLLOW_COMMIT_FRACTION = 0.25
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
  /**
   * A trackpad gesture moves the content with it: `offsetPx` (> 0 = toward the future) at every event, clamped to
   * ±`followLimitPx()`. When the gesture ends it steps (`onStep`) or, short of the threshold, calls `onFollow(0)`,
   * which the caller animates back. Nothing follows with animations off (`stepMs` 0) or while the limit is 0.
   */
  onFollow?: (offsetPx: number) => void
  /** One pane (px): the furthest the content follows a gesture. */
  followLimitPx?: () => number
}

interface Gesture {
  accumulated: number
  lastEventAt: number
  /** The current gesture already produced its step (or began while one animated): the rest of it is absorbed. */
  isSpent: boolean
  lockedUntil: number
  /** A trackpad gesture: the content follows it and it is settled when it ends. */
  isFollowing: boolean
  offset: number
  previous?: WheelEvent
}

const toPixels = (e: WheelEvent) => {
  if (e.deltaMode === LINE_MODE) return e.deltaY * LINE_HEIGHT_PX
  return e.deltaMode === PAGE_MODE ? e.deltaY * PAGE_HEIGHT_PX : e.deltaY
}
const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value))
const readMs = (stepMs: StepScrollOptions['stepMs']) => (typeof stepMs === 'function' ? stepMs() : stepMs)

/**
 * Wheel/trackpad scrolling that moves in whole steps: one gesture = one step at most. A mouse steps as soon as its
 * gesture passes the threshold; a trackpad (`isTrackpadWheel`) is followed and settles when it ends. `ref` attaches
 * a native non-passive listener (React's own wheel listener is passive); `handlers.onWheel` is the same logic.
 */
export function useStepScroll(options: StepScrollOptions) {
  const optionsRef = useRef(options)
  optionsRef.current = options
  const gesture = useRef<Gesture>({ accumulated: 0, lastEventAt: -Infinity, isSpent: false, lockedUntil: -Infinity, isFollowing: false, offset: 0 })
  const endTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const clearEndTimer = () => {
    if (endTimer.current !== null) clearTimeout(endTimer.current)
    endTimer.current = null
  }

  /** The followed gesture is over: one step if it went far enough (and stepping is still allowed), else back to 0. */
  const settleFollow = useCallback(() => {
    clearEndTimer()
    const { enabled, onStep, stepMs, onFollow, followLimitPx } = optionsRef.current
    const g = gesture.current
    const { offset } = g
    g.isFollowing = false
    g.offset = 0
    const limit = followLimitPx?.() ?? 0
    if (!enabled || limit <= 0 || Math.abs(offset) < FOLLOW_COMMIT_FRACTION * limit) return onFollow?.(0)
    g.isSpent = true
    // In the events' clock: the gesture ended a quiet gap after its last event, and the step animates from then.
    g.lockedUntil = g.lastEventAt + WHEEL_QUIET_MS + readMs(stepMs)
    onStep(offset > 0 ? 1 : -1)
  }, [])

  useEffect(() => clearEndTimer, [])

  const onWheel = useCallback((e: WheelEvent) => {
    const { enabled, onStep, stepMs, isIgnored, onFollow, followLimitPx } = optionsRef.current
    // Disabled: no state change and no preventDefault, so inner scrolling and text fields keep working.
    if (!enabled) return
    const g = gesture.current
    const previous = g.previous
    g.previous = e
    const isNewGesture = e.timeStamp - g.lastEventAt > WHEEL_QUIET_MS
    // The end of the last gesture has not been handled yet (a busy frame): settle it before this one starts.
    if (isNewGesture && g.isFollowing) settleFollow()
    if (isIgnored?.(e)) {
      // The caller handled it (e.g. scrolled something): it belongs to the gesture, so what follows within the quiet
      // gap is the same gesture and is absorbed, never a fresh one that could step. Followed content goes back.
      if (g.isFollowing) {
        clearEndTimer()
        g.isFollowing = false
        g.offset = 0
        onFollow?.(0)
      }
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
    // A gesture that begins while a step animates is that step's tail (or a slow frame split it): all of it is absorbed.
    if (e.timeStamp < g.lockedUntil) g.isSpent = true
    if (g.isSpent) return
    const delta = toPixels(e)
    const ms = readMs(stepMs)
    if (!g.isFollowing && onFollow && ms > 0 && isTrackpadWheel(e, previous)) {
      const limit = followLimitPx?.() ?? 0
      if (limit > 0) {
        g.isFollowing = true
        g.offset = g.accumulated
        g.accumulated = 0
      }
    }
    if (g.isFollowing) {
      g.offset = clamp(g.offset + delta, followLimitPx?.() ?? 0)
      onFollow?.(g.offset)
      clearEndTimer()
      endTimer.current = setTimeout(settleFollow, WHEEL_QUIET_MS)
      return
    }
    if (Math.sign(delta) !== Math.sign(g.accumulated)) g.accumulated = 0
    g.accumulated += delta
    if (Math.abs(g.accumulated) < WHEEL_THRESHOLD_PX) return
    const direction = g.accumulated > 0 ? 1 : -1
    g.accumulated = 0
    g.isSpent = true
    g.lockedUntil = e.timeStamp + ms
    onStep(direction)
  }, [settleFollow])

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
