import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { StepTrack } from './StepTrack'
import type { PageKind } from './StepTrack'

type Month = { year: number; monthIndex: number }

/** One step of the pager: long enough to read as a page turn, short enough to never feel like waiting. */
export const MONTH_STEP_MS = 360

interface Props {
  month: Month
  /** False while any layer, dialog, annotate mode or drag is active: the wheel then does nothing. */
  enabled: boolean
  onShift: (delta: -1 | 1) => void
  /** Draws one month; `isLive` is false for a picture (the outgoing month, or the neighbour a gesture reveals). */
  renderMonth: (month: Month, isLive: boolean) => ReactNode
  /** The annotation layer: drawn only over the settled month, never while two months are on screen. */
  overlay: ReactNode
}

const ordinal = (m: Month) => m.year * 12 + m.monthIndex
const MONTHS: PageKind<Month> = {
  ordinal,
  shift: (m, delta) => ({ year: Math.floor((ordinal(m) + delta) / 12), monthIndex: (ordinal(m) + delta) % 12 }),
}
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
const label = (m: Month) => capitalize(format(new Date(m.year, m.monthIndex, 1), "MMMM 'de' yyyy", { locale: es }))

/**
 * Pages through months like a carousel (`StepTrack`): one month per wheel gesture, key or arrow; a trackpad moves
 * the months with it. The new month is announced politely (never the first one).
 */
export function MonthPager({ month, enabled, onShift, renderMonth, overlay }: Props) {
  const [announced, setAnnounced] = useState({ ordinal: ordinal(month), text: '' })
  if (ordinal(month) !== announced.ordinal) setAnnounced({ ordinal: ordinal(month), text: label(month) })
  return (
    <StepTrack
      className="month-pager"
      page={month}
      kind={MONTHS}
      stepMs={MONTH_STEP_MS}
      enabled={enabled}
      onShift={onShift}
      renderPane={renderMonth}
      overlay={overlay}
    >
      <div className="sr-only" role="status" aria-live="polite" aria-label="Mes mostrado">{announced.text}</div>
    </StepTrack>
  )
}
