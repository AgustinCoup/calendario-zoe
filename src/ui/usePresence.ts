import { useEffect, useState } from 'react'
import { canAnimate } from './StepTrack'

/**
 * Keeps the last non-null `value` mounted for `exitMs` after it becomes null, so the layer can play its exit.
 * `shown` is the value to draw (the live one while it is open); `isClosing` is true during the exit. Animations
 * off: the layer leaves at once. A new value during an exit replaces it immediately; unmounting cancels the timer.
 * `value` must be referentially stable between renders (state, or memoized).
 */
export function usePresence<T>(value: T | null, exitMs: number): { shown: T | null; isClosing: boolean } {
  const [held, setHeld] = useState<T | null>(value)
  const [isClosing, setIsClosing] = useState(false)

  // Derived during render, so the new layer (or the removal) shows in the same commit.
  if (value !== null && (held !== value || isClosing)) {
    setHeld(value)
    setIsClosing(false)
  } else if (value === null && held !== null && !isClosing) {
    if (exitMs > 0 && canAnimate()) setIsClosing(true)
    else setHeld(null)
  }

  useEffect(() => {
    if (!isClosing) return
    const timer = setTimeout(() => {
      setHeld(null)
      setIsClosing(false)
    }, exitMs)
    return () => clearTimeout(timer)
  }, [isClosing, exitMs])

  return value !== null ? { shown: value, isClosing: false } : { shown: held, isClosing: isClosing && held !== null }
}
