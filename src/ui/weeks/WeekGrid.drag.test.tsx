import { fireEvent, render } from '@testing-library/react'
import { WeekDragContext } from '../../dnd/WeekDragContext'
import type { WeekDragValue } from '../../dnd/WeekDragContext'
import { weeksFrom } from '../../domain/dates'
import { GENERAL_FOLDER } from '../../domain/folders'
import type { Item } from '../../domain/types'
import { readStyle } from '../../test-utils/cssSource'
import { layoutFor } from '../../test-utils/weekGridHarness'
import { FoldersContext } from '../FoldersContext'
import { TIMELINE_RANGES } from './timelineLayout'
import { WeekGrid } from './WeekGrid'

const TODAY = '2026-11-25'
const item = (id: string, over: Partial<Item> = {}): Item => ({
  id, title: `Tarea ${id}`, date: TODAY, folderId: 'general', done: false, createdAt: 1, ...over,
})
const TIMED = item('t', { start: '09:00', durationMin: 60 })
const ALLDAY = item('d', { order: 0 })

const renderWeeks = (items: Item[], value: Partial<WeekDragValue> = {}, range = TIMELINE_RANGES.day) => {
  const context: WeekDragValue = { target: null, durationMin: 60, onResize: vi.fn(), stepMin: 15, onResizeActive: vi.fn(), ...value }
  render(
    <FoldersContext.Provider value={[GENERAL_FOLDER]}>
      <WeekDragContext.Provider value={context}>
        <WeekGrid weeks={weeksFrom(TODAY, 1)} items={items} today={TODAY} range={range} layout={layoutFor(weeksFrom(TODAY, 1), items, range)} onOpenDay={vi.fn()} onOpenTask={vi.fn()} />
      </WeekDragContext.Provider>
    </FoldersContext.Provider>,
  )
  return context
}
const cell = (key: string) => document.querySelector(`[role="gridcell"][data-date="${key}"]`) as HTMLElement

describe('the drop ghost', () => {
  it('draws a block at the target day and hour, as tall as the dragged task', () => {
    renderWeeks([], { target: { date: '2026-11-26', start: '10:15' }, durationMin: 30 })
    const ghost = cell('2026-11-26').querySelector('.drop-ghost') as HTMLElement
    expect(ghost).toBeInTheDocument()
    expect(ghost).toHaveAttribute('aria-hidden', 'true')
    // 10:15 is minute 615: (615 - 360) / 1080 of the 06:00-24:00 timeline; 30 minutes tall.
    expect(parseFloat(ghost.style.top)).toBeCloseTo((255 / 1080) * 100, 3)
    expect(parseFloat(ghost.style.height)).toBeCloseTo((30 / 1080) * 100, 3)
    expect(document.querySelectorAll('.drop-ghost')).toHaveLength(1)
  })

  it('keeps the ghost inside the day: a long task near midnight is cut at 24:00', () => {
    renderWeeks([], { target: { date: '2026-11-26', start: '23:00' }, durationMin: 180 })
    const ghost = cell('2026-11-26').querySelector('.drop-ghost') as HTMLElement
    expect(parseFloat(ghost.style.height)).toBeCloseTo((60 / 1080) * 100, 3)
  })

  it('the all-day target shows a bar over the top of the cell, even for a day without all-day tasks', () => {
    renderWeeks([TIMED], { target: { date: '2026-11-26', start: null } })
    expect(cell('2026-11-26').querySelector('.drop-ghost.allday')).toBeInTheDocument()
  })

  it('a target before the range start is pinned at the top and stays visible', () => {
    renderWeeks([], { target: { date: '2026-11-26', start: '03:00' }, durationMin: 60 })
    const ghost = cell('2026-11-26').querySelector('.drop-ghost') as HTMLElement
    expect(parseFloat(ghost.style.top)).toBe(0)
    expect(parseFloat(ghost.style.height)).toBeGreaterThan(0)
  })

  it('a target after the range end (08-20, a task kept at 21:00) is pinned at the bottom and stays visible', () => {
    renderWeeks([], { target: { date: '2026-11-26', start: '21:00' }, durationMin: 60 }, TIMELINE_RANGES.work)
    const ghost = cell('2026-11-26').querySelector('.drop-ghost') as HTMLElement
    const [top, height] = [parseFloat(ghost.style.top), parseFloat(ghost.style.height)]
    expect(height).toBeGreaterThan(0)
    expect(top + height).toBeCloseTo(100, 3)
  })

  it('nothing is drawn without a target', () => {
    renderWeeks([TIMED, ALLDAY])
    expect(document.querySelector('.drop-ghost')).toBeNull()
  })

  it('is above the tasks and does not take pointer events, with no stacking context on the cell parts', () => {
    const css = readStyle('weeks.css')
    const body = /\.drop-ghost\s*\{([^}]*)\}/.exec(css)?.[1] ?? ''
    expect(body).toMatch(/pointer-events:\s*none/)
    expect(body).toMatch(/z-index:\s*7/)
  })
})

describe('the resize handle', () => {
  it('timed blocks have one at the bottom edge; all-day blocks do not', () => {
    renderWeeks([TIMED, ALLDAY])
    const timed = document.querySelector('[data-item-id="t"]') as HTMLElement
    const allDay = document.querySelector('[data-item-id="d"]') as HTMLElement
    expect(timed.querySelector('.resize-handle')).toBeInTheDocument()
    expect(allDay.querySelector('.resize-handle')).toBeNull()
  })

  it('R then arrows resizes the block live and Enter saves it', () => {
    const context = renderWeeks([TIMED])
    const block = document.querySelector('[data-item-id="t"]') as HTMLElement
    const status = block.nextElementSibling as HTMLElement
    fireEvent.keyDown(block, { key: 'r' })
    expect(status).toHaveTextContent('Duración 1 h')
    fireEvent.keyDown(block, { key: 'ArrowDown' })
    fireEvent.keyDown(block, { key: 'ArrowDown' })
    expect(parseFloat(block.style.height)).toBeCloseTo((90 / 1080) * 100, 3)
    expect(status).toHaveTextContent('Duración 1 h 30 min, termina a las 10:30')
    fireEvent.keyDown(block, { key: 'Enter' })
    expect(context.onResize).toHaveBeenCalledExactlyOnceWith('t', 90)
    expect(status).toBeEmptyDOMElement()
  })

  it('Escape cancels and restores the height', () => {
    const context = renderWeeks([TIMED])
    const block = document.querySelector('[data-item-id="t"]') as HTMLElement
    const before = block.style.height
    fireEvent.keyDown(block, { key: 'r' })
    fireEvent.keyDown(block, { key: 'ArrowDown' })
    fireEvent.keyDown(block, { key: 'Escape' })
    expect(block.style.height).toBe(before)
    expect(context.onResize).not.toHaveBeenCalled()
  })
})
