import { useEffect, useMemo, useState } from 'react'
import type { CSSProperties } from 'react'
import { AnnotationLayer } from '../../annotations/AnnotationLayer'
import type { AnnotationStorage } from '../../annotations/annotationStorage'
import { DEFAULT_TOOL } from '../../annotations/brush'
import type { MonthAnnotations, MonthKey } from '../../annotations/types'
import { monthGrid } from '../../domain/dates'
import { computeLayout } from '../../domain/layout'
import { sortItems } from '../../domain/order'
import type { DateKey, Item } from '../../domain/types'
import type { TimelineRange } from './timelineLayout'
import { computeWeekLayout, itemsByDay, weekTracks } from './weekLayout'

interface Props {
  storage: AnnotationStorage
  /** The week rows on screen, as `weeksFrom` returns them. */
  weeks: DateKey[][]
  /** The tasks the month view would lay out (folder filter applied): they decide each month row's share of height. */
  items: Item[]
  /** The hours the week rows draw: with `items`, it sizes the week rows and columns the bands follow. */
  range: TimelineRange
}

const COLS = 7
const noop = () => {}
const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0)

/** The saved annotations of each given month that has any; unreadable or missing months draw nothing. */
function useSavedAnnotations(storage: AnnotationStorage, months: readonly MonthKey[]) {
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    // Another tab wrote a note: read it again.
    const onStorage = () => setRevision((n) => n + 1)
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])
  const key = months.join(',')
  return useMemo(() => {
    void revision
    const saved = new Map<MonthKey, MonthAnnotations>()
    for (const month of key.split(',')) {
      const result = storage.load(month)
      if (result.status === 'ok' && (result.data.strokes.length > 0 || result.data.postits.length > 0)) saved.set(month, result.data)
    }
    return saved
  }, [storage, key, revision])
}

/** The vertical band [start, end] (fractions of the month area) of every row of a month grid, by the month's own layout. */
function rowBands(month: MonthKey, items: Item[]): { start: number; end: number }[] {
  const days = monthGrid(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1)
  const cells = days.map((key) => sortItems(items.filter((it) => it.date === key)))
  const { rowWeights } = computeLayout(cells)
  const total = rowWeights.reduce((a, b) => a + b, 0)
  let start = 0
  return rowWeights.map((w) => {
    const band = { start: start / total, end: (start + w) / total }
    start += w
    return band
  })
}

/** Only what touches the band stays: a stroke with a point in it, a post-it whose box overlaps it. */
function inBand(data: MonthAnnotations, { start, end }: { start: number; end: number }): MonthAnnotations {
  return {
    strokes: data.strokes.filter((s) => s.points.some((p) => p.y >= start && p.y <= end)),
    postits: data.postits.filter((p) => p.y <= end && p.y + p.h >= start),
  }
}

interface Band {
  key: string
  week: DateKey
  month: MonthKey
  row: number
  top: number
  /** Vertical squeeze (<= 1) that fits a band taller than its week row into it. */
  scale: number
  firstCol: number
  lastCol: number
  /** Cuts the band to its own days, at the edges of their (weighted) columns. */
  clip: string
  data: MonthAnnotations
}

/**
 * Week views show the notes read-only, faint and cut to the week rows they belong to. A week row shows the band
 * of its month's grid row (the row that holds its Monday), with the height share the month view gives it (the same
 * `computeLayout` and tasks; the day-name row and the 3px gaps are ignored, a few pixels at most). The bands sit on
 * the week rows and columns as WeekGrid sizes them (`computeWeekLayout`). A week that crosses two months shows each
 * month only over its own days. A note keeps its size and its offset inside the band; the band is cut to the week
 * row, and squeezed vertically when it is taller than the row. Decoration for sighted users (aria-hidden): notes are
 * edited and read in the month view.
 */
export function WeekAnnotations({ storage, weeks, items, range }: Props) {
  const months = useMemo(() => [...new Set(weeks.flat().map((d) => d.slice(0, 7)))], [weeks])
  const saved = useSavedAnnotations(storage, months)
  const { rowWeights, colWeights } = useMemo(() => computeWeekLayout(weeks, itemsByDay(items), range), [weeks, items, range])
  const bands = useMemo(() => {
    const rowShare = (row: number) => rowWeights[row] / sum(rowWeights)
    const colShare = (from: number, to: number) => (sum(colWeights.slice(from, to)) / sum(colWeights)) * 100
    const found: Band[] = []
    for (const [month, data] of saved) {
      const grid = monthGrid(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1)
      const heights = rowBands(month, items)
      weeks.forEach((week, row) => {
        const index = grid.indexOf(week[0])
        const cols = week.flatMap((d, c) => (d.startsWith(month) ? [c] : []))
        if (index < 0 || cols.length === 0) return
        const band = heights[Math.floor(index / COLS)]
        const part = inBand(data, band)
        if (part.strokes.length === 0 && part.postits.length === 0) return
        const [firstCol, lastCol] = [cols[0], cols[cols.length - 1]]
        const clip = `inset(0 ${colShare(lastCol + 1, COLS)}% 0 ${colShare(0, firstCol)}%)`
        found.push({ key: `${week[0]}|${month}`, week: week[0], month, row, top: band.start, scale: Math.min(1, rowShare(row) / (band.end - band.start)), firstCol, lastCol, clip, data: part })
      })
    }
    return found
  }, [saved, weeks, items, rowWeights, colWeights])
  if (bands.length === 0) return null
  return (
    <div className="week-annotations" aria-hidden="true" inert>
      <div className="week-bands" style={{ gridTemplateRows: weekTracks(rowWeights) }}>
        {bands.map((b) => (
          <div key={b.key} className="week-row-bands" style={{ gridRow: b.row + 1 }}>
            <div
              className="week-band"
              data-week={b.week}
              data-month={b.month}
              data-cols={`${b.firstCol}-${b.lastCol}`}
              style={{
                '--band-top': b.top,
                '--band-scale': b.scale,
                clipPath: b.clip,
              } as CSSProperties}
            >
              <div className="week-band-layer">
                <AnnotationLayer annotations={b.data} mode={false} tool={DEFAULT_TOOL} monthKey={b.month} dispatch={noop} />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
