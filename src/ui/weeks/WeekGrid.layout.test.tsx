import { screen } from '@testing-library/react'
import { weeksFrom } from '../../domain/dates'
import { readStyle } from '../../test-utils/cssSource'
import { TODAY, item, renderWeeks } from '../../test-utils/weekGridHarness'
import { TIMELINE_RANGES } from './timelineLayout'
import { computeWeekLayout, itemsByDay } from './weekLayout'

// Spec tanda 3 §6.2-6.3: the week rows and the weekday columns take the shares their load asks for.
const grid = () => screen.getByRole('grid')
/** The fr shares of `minmax(…, Nfr)` tracks (jsdom drops trailing zeros). */
const tracksOf = (template: string) => [...template.matchAll(/([\d.]+)fr\)/g)].map((m) => Number(m[1]))
/** The px floors of the row tracks, `minmax(min(Fpx, …), Nfr)`. */
const floorsOf = (template: string) => [...template.matchAll(/minmax\(min\(([\d.]+)px/g)].map((m) => Number(m[1]))
const rounded = (weights: number[]) => weights.map((w) => Number(w.toFixed(2)))
const crowd = Array.from({ length: 6 }, (_, i) => item(`c${i}`, { start: `09:${String(i * 5).padStart(2, '0')}`, durationMin: 5, folderId: 'work' }))
const overlapping = [item('a', { start: '10:00' }), item('b', { start: '10:15' }), item('c', { start: '10:30' })]

describe('WeekGrid rows and columns by load', () => {
  it('draws the rows and columns of the layout it is given (computeWeekLayout), after the day-name row', () => {
    const items = [...crowd, ...overlapping]
    renderWeeks({ count: 3, items })
    const { rowWeights, colWeights } = computeWeekLayout(weeksFrom(TODAY, 3), itemsByDay(items), TIMELINE_RANGES.day)
    expect(grid().style.gridTemplateRows).toMatch(/^var\(--dow-h\) /)
    expect(tracksOf(grid().style.gridTemplateRows)).toEqual(rounded(rowWeights))
    expect(tracksOf(grid().style.gridTemplateColumns)).toEqual(rounded(colWeights))
  })

  it('keeps each row at least its floor, never more than an even split of the rows height (spec §6.1: nothing scrolls)', () => {
    const items = [...crowd, item('u', { date: '2026-12-02' })]
    renderWeeks({ count: 3, items })
    const { rowFloorsPx } = computeWeekLayout(weeksFrom(TODAY, 3), itemsByDay(items), TIMELINE_RANGES.day)
    const rows = grid().style.gridTemplateRows
    expect(floorsOf(rows)).toEqual(rowFloorsPx)
    expect(rows.match(/calc\(\(100% - var\(--dow-h\) - 9px\) \/ 3\)/g)).toHaveLength(3)
    expect(tracksOf(grid().style.gridTemplateColumns)).toHaveLength(7)
    expect(grid().style.gridTemplateColumns).not.toContain('min(')
  })

  it('gives the busy row a larger track than the empty ones, and the busy weekday a wider column', () => {
    renderWeeks({ count: 3, items: [...crowd, ...overlapping] })
    const [busy, empty, other] = tracksOf(grid().style.gridTemplateRows)
    expect(busy).toBeGreaterThan(empty)
    expect(empty).toBe(other)
    const cols = tracksOf(grid().style.gridTemplateColumns)
    expect(cols).toHaveLength(7)
    expect(cols[2]).toBeGreaterThan(cols[3])
    expect(cols[3]).toBe(cols[4])
  })

  it('keeps one row moot but still adapts the columns in one week', () => {
    renderWeeks({ count: 1, items: overlapping })
    expect(tracksOf(grid().style.gridTemplateRows)).toHaveLength(1)
    const cols = tracksOf(grid().style.gridTemplateColumns)
    expect(cols[2]).toBeGreaterThan(cols[0])
  })

  it('animates the tracks when the load changes (spec §9.2), with the layout timing', () => {
    const rule = /\.weeks-grid\s*\{([^}]*)\}/.exec(readStyle('weeks.css'))?.[1] ?? ''
    expect(rule).toMatch(/transition:\s*grid-template-rows var\(--layout-ms\) var\(--layout-ease\), grid-template-columns var\(--layout-ms\) var\(--layout-ease\)/)
  })
})
