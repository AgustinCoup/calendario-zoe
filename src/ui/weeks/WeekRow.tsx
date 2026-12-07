import { useMemo, useRef } from 'react'
import { sortItems } from '../../domain/order'
import type { DateKey, Item } from '../../domain/types'
import { useElementHeight } from '../useElementHeight'
import { useFirstPaintDone } from '../useFirstPaintDone'
import { buildElasticScale } from './elasticScale'
import { allDayLinesOf } from './timelineLayout'
import type { TimelineRange } from './timelineLayout'
import { WeekDayCell } from './WeekDayCell'

interface Props {
  /** Monday to Sunday. */
  week: DateKey[]
  byDay: ReadonlyMap<DateKey, Item[]>
  today: DateKey
  range: TimelineRange
  /** The grid's single tab stop (it may be in another row). */
  tabKey: DateKey
  onOpenDay: (key: DateKey, opener: HTMLElement) => void
  onOpenTask: (id: string, anchor: HTMLElement) => void
}

/**
 * One week row (spec §6.4, §6.7). Its seven days share one all-day strip height (the busiest day's, capped), so
 * their timelines are equally tall; that height, measured on Monday's timeline, and the timed tasks of the seven
 * days give the row's elastic scale, so one hour sits at one height from Monday to Sunday.
 */
export function WeekRow({ week, byDay, today, range, tabKey, onOpenDay, onOpenTask }: Props) {
  const measured = useRef<HTMLDivElement>(null)
  const heightPx = useElementHeight(measured)
  const days = useMemo(() => week.map((key) => sortItems(byDay.get(key) ?? [])), [week, byDay])
  const timed = useMemo(() => days.flat().filter((item) => item.start), [days])
  const scale = useMemo(() => buildElasticScale(timed, range, heightPx), [timed, range, heightPx])
  const allDayLines = allDayLinesOf(days)
  // Until its measured scale has been drawn once, the row places everything at once (weeks.css [data-entering]):
  // hours and blocks never glide in from the unmeasured, linear layout.
  const isPlaced = useFirstPaintDone(heightPx > 0)
  return (
    <div role="row" style={{ display: 'contents' }} data-entering={isPlaced ? undefined : ''}>
      {week.map((key, i) => (
        <WeekDayCell
          key={key}
          dateKey={key}
          isToday={key === today}
          items={days[i]}
          today={today}
          scale={scale}
          heightPx={heightPx}
          allDayLines={allDayLines}
          measureRef={i === 0 ? measured : undefined}
          tabIndex={key === tabKey ? 0 : -1}
          onOpenDay={onOpenDay}
          onOpenTask={onOpenTask}
        />
      ))}
    </div>
  )
}
