import { screen } from '@testing-library/react'
import { DndShell } from '../../dnd/DndShell'
import { weeksFrom } from '../../domain/dates'
import { GENERAL_FOLDER } from '../../domain/folders'
import type { Item } from '../../domain/types'
import { readStyle } from '../../test-utils/cssSource'
import { TODAY, item, renderWeeks } from '../../test-utils/weekGridHarness'
import { FoldersContext } from '../FoldersContext'
import { TIMELINE_RANGES } from './timelineLayout'
import { WeekGrid } from './WeekGrid'
import { computeWeekLayout, itemsByDay } from './weekLayout'

// Spec tanda 3 §6.2-6.3: the week rows and the weekday columns take the shares their load asks for.
const grid = () => screen.getByRole('grid')
/** The fr shares of `minmax(0, Nfr)` tracks (jsdom writes `0px` and drops trailing zeros). */
const tracksOf = (template: string) => [...template.matchAll(/minmax\(0(?:px)?, ([\d.]+)fr\)/g)].map((m) => Number(m[1]))
const rounded = (weights: number[]) => weights.map((w) => Number(w.toFixed(2)))
const crowd = Array.from({ length: 6 }, (_, i) => item(`c${i}`, { start: `09:${String(i * 5).padStart(2, '0')}`, durationMin: 5, folderId: 'work' }))
const overlapping = [item('a', { start: '10:00' }), item('b', { start: '10:15' }), item('c', { start: '10:30' })]

describe('WeekGrid rows and columns by load', () => {
  it('draws the rows and columns with the weights of computeWeekLayout, after the day-name row', () => {
    const items = [...crowd, ...overlapping]
    renderWeeks({ count: 3, items })
    const { rowWeights, colWeights } = computeWeekLayout(weeksFrom(TODAY, 3), itemsByDay(items), TIMELINE_RANGES.day)
    expect(grid().style.gridTemplateRows).toMatch(/^var\(--dow-h\) /)
    expect(tracksOf(grid().style.gridTemplateRows)).toEqual(rounded(rowWeights))
    expect(tracksOf(grid().style.gridTemplateColumns)).toEqual(rounded(colWeights))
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

  it('recomputes the weights when the folder filter changes the visible tasks', () => {
    const all: Item[] = [...crowd, item('g', { start: '10:00' })]
    const view = renderWeeks({ count: 2, items: all, folders: [GENERAL_FOLDER] })
    const before = tracksOf(grid().style.gridTemplateRows)
    const shown = all.filter((i) => i.folderId === 'general')
    view.rerender(
      <FoldersContext.Provider value={[GENERAL_FOLDER]}>
        <DndShell items={shown} dispatch={vi.fn()}>
          <WeekGrid weeks={weeksFrom(TODAY, 2)} items={shown} today={TODAY} range={TIMELINE_RANGES.day} onOpenDay={vi.fn()} onOpenTask={vi.fn()} />
        </DndShell>
      </FoldersContext.Provider>,
    )
    const after = tracksOf(grid().style.gridTemplateRows)
    expect(after[0]).toBeLessThan(before[0])
    expect(after[0]).toBeGreaterThan(after[1])
  })

  it('keeps one row moot but still adapts the columns in one week', () => {
    renderWeeks({ count: 1, items: overlapping })
    expect(tracksOf(grid().style.gridTemplateRows)).toHaveLength(1)
    const cols = tracksOf(grid().style.gridTemplateColumns)
    expect(cols[2]).toBeGreaterThan(cols[0])
  })

  it('does not animate the tracks yet (the size animations come with the rest, spec §9)', () => {
    const rule = /\.weeks-grid\s*\{([^}]*)\}/.exec(readStyle('weeks.css'))?.[1] ?? ''
    expect(rule).toMatch(/transition:\s*none/)
  })
})
