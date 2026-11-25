import { useEffect, useRef, useState } from 'react'
import { todayKey } from '../domain/dates'
import type { DateKey } from '../domain/types'

/** The timer fires this long after midnight, so the new date is certainly the new date. */
const MIDNIGHT_SLACK_MS = 250

const msUntilMidnight = (now: Date): number => {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
  return next.getTime() - now.getTime() + MIDNIGHT_SLACK_MS
}

/**
 * Today's date key, kept current: it changes at local midnight (a timer) and when a page that slept through
 * midnight becomes visible again (timers of hidden or suspended pages are late or lost). `clock` is injectable.
 */
export function useToday(clock: () => Date = () => new Date()): DateKey {
  const clockRef = useRef(clock)
  useEffect(() => {
    clockRef.current = clock
  })
  const [today, setToday] = useState(() => todayKey(clock()))

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const refresh = () => {
      clearTimeout(timer)
      const now = clockRef.current()
      setToday(todayKey(now)) // same string: React bails out
      timer = setTimeout(refresh, msUntilMidnight(now))
    }
    const onVisible = () => document.visibilityState === 'visible' && refresh()
    refresh()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  return today
}
