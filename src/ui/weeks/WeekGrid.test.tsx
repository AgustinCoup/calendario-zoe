import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { DndShell } from '../../dnd/DndShell'
import { weeksFrom } from '../../domain/dates'
import { GENERAL_FOLDER } from '../../domain/folders'
import type { Folder, Item } from '../../domain/types'
import { readStyle } from '../../test-utils/cssSource'
import { resolveColor } from '../../test-utils/tokens'
import { FOLDER_PALETTE } from '../../domain/folders'
import { AA_TEXT, contrastRatio, mix } from '../contrast'
import { GRADIENT_LIGHTEN } from '../heatColors'
import { baseColors } from '../DayCell'
import { FoldersContext } from '../FoldersContext'
import { TIMELINE_RANGES } from './timelineLayout'
import { WeekGrid } from './WeekGrid'

const TODAY = '2026-11-25'
const item = (id: string, over: Partial<Item> = {}): Item => ({
  id, title: `Tarea ${id}`, date: TODAY, folderId: 'general', done: false, createdAt: 1, ...over,
})

interface Options {
  items?: Item[]
  count?: 1 | 2 | 3
  folders?: Folder[]
  onOpenDay?: (key: string, el: HTMLElement) => void
  onOpenTask?: (id: string, el: HTMLElement) => void
  range?: 'day' | 'full'
  onShiftWeeks?: (delta: -1 | 1) => void
  canStep?: boolean
}
const renderWeeks = ({ items = [], count = 2, folders = [GENERAL_FOLDER], onOpenDay = vi.fn(), onOpenTask = vi.fn(), range = 'day', onShiftWeeks, canStep = true }: Options = {}) =>
  render(
    <FoldersContext.Provider value={folders}>
      <DndShell items={items} dispatch={vi.fn()}>
        <WeekGrid
          weeks={weeksFrom(TODAY, count)}
          items={items}
          today={TODAY}
          range={TIMELINE_RANGES[range]}
          onOpenDay={onOpenDay}
          onOpenTask={onOpenTask}
          onShiftWeeks={onShiftWeeks}
          canStep={canStep}
        />
      </DndShell>
    </FoldersContext.Provider>,
  )

const cell = (key: string) => document.querySelector(`[role="gridcell"][data-date="${key}"]`) as HTMLElement

describe('WeekGrid', () => {
  it.each([1, 2, 3] as const)('draws %i rows of 7 cells starting on the Monday of the first week', (count) => {
    renderWeeks({ count })
    const cells = screen.getAllByRole('gridcell')
    expect(cells).toHaveLength(7 * count)
    expect(cells[0]).toHaveAttribute('data-date', '2026-11-23')
    expect(screen.getAllByRole('row').length).toBeGreaterThanOrEqual(count)
    expect(screen.getAllByRole('columnheader')).toHaveLength(7)
  })

  it('marks today and names the day, its load and the date in the accessible name', () => {
    renderWeeks({ items: [item('a'), item('b', { done: true })] })
    expect(cell(TODAY)).toHaveAttribute('aria-current', 'date')
    expect(cell(TODAY)).toHaveAccessibleName(/miércoles 25 de noviembre de 2026, 2 tareas, 1 tarea pendiente/)
    expect(cell('2026-11-26')).toHaveAccessibleName(/sin tareas/)
  })

  it('shows the untimed tasks in the all-day strip and the timed ones on the timeline', () => {
    renderWeeks({ items: [item('allday'), item('timed', { start: '10:00', durationMin: 90 })] })
    const strip = within(cell(TODAY)).getByTestId('allday-strip')
    expect(within(strip).getByText('Tarea allday')).toBeInTheDocument()
    expect(within(strip).queryByText(/Tarea timed/)).not.toBeInTheDocument()
    const block = within(within(cell(TODAY)).getByTestId('day-timeline')).getByTestId('task-block')
    expect(block).toHaveTextContent('10:00')
    expect(block.style.top).toMatch(/%$/)
    expect(block.style.height).toMatch(/%$/)
  })

  it('never writes "+N más": every task is drawn however many there are', () => {
    const many = Array.from({ length: 12 }, (_, i) => item(`t${i}`, { start: '09:00' }))
    renderWeeks({ items: many })
    expect(screen.queryByText(/más/)).not.toBeInTheDocument()
    expect(screen.getAllByTestId('task-block')).toHaveLength(12)
  })

  it('splits overlapping blocks into side-by-side columns', () => {
    renderWeeks({ items: [item('a', { start: '09:00' }), item('b', { start: '09:30' })] })
    const [a, b] = within(cell(TODAY)).getAllByTestId('task-block')
    expect(a.style.width).toBe('50%')
    expect(a.style.left).toBe('0%')
    expect(b.style.left).toBe('50%')
  })

  it('shows more of the day when the range is the full day', () => {
    const { unmount } = renderWeeks({ items: [item('a', { start: '12:00', durationMin: 60 })], range: 'day' })
    const dayTop = parseFloat(within(cell(TODAY)).getByTestId('task-block').style.top)
    unmount()
    renderWeeks({ items: [item('a', { start: '12:00', durationMin: 60 })], range: 'full' })
    expect(parseFloat(within(cell(TODAY)).getByTestId('task-block').style.top)).toBeCloseTo(50)
    expect(dayTop).toBeCloseTo(((720 - 360) / 1080) * 100)
  })

  it('opens the same popover target when a block is clicked, and not the day', async () => {
    const onOpenTask = vi.fn()
    const onOpenDay = vi.fn()
    renderWeeks({ items: [item('a', { start: '09:00' })], onOpenTask, onOpenDay })
    await userEvent.click(screen.getByTestId('task-block'))
    expect(onOpenTask).toHaveBeenCalledWith('a', screen.getByTestId('task-block'))
    expect(onOpenDay).not.toHaveBeenCalled()
  })

  it('opens the day on Enter and on Space over a cell, and on a click on it', async () => {
    const onOpenDay = vi.fn()
    renderWeeks({ onOpenDay })
    const target = cell('2026-11-26')
    target.focus()
    await userEvent.keyboard('{Enter}')
    await userEvent.keyboard(' ')
    await userEvent.click(target)
    expect(onOpenDay).toHaveBeenCalledTimes(3)
    expect(onOpenDay).toHaveBeenCalledWith('2026-11-26', target)
  })

  const hexOf = (rgb: string) => '#' + (rgb.match(/\d+/g) ?? []).slice(0, 3).map((n) => Number(n).toString(16).padStart(2, '0')).join('')

  it('colours a block with its folder', () => {
    const folder: Folder = { id: 'f1', name: 'Rojo', color: '#7a1f16', createdAt: 1 }
    renderWeeks({ folders: [GENERAL_FOLDER, folder], items: [item('a', { start: '09:00', folderId: 'f1' })] })
    expect(screen.getByTestId('task-block').style.backgroundColor).toBe('rgb(122, 31, 22)')
  })

  it.each(['#ffffff', '#000000', '#ffff00', '#7a1f16', '#35629a'])('keeps the rendered block and cell text AA with the free colour %s', (color) => {
    const folder: Folder = { id: 'f1', name: 'Libre', color, createdAt: 1 }
    renderWeeks({ folders: [GENERAL_FOLDER, folder], items: [item('a', { start: '09:00', folderId: 'f1' }), item('b', { folderId: 'f1' })] })
    for (const block of screen.getAllByTestId('task-block')) {
      expect(contrastRatio(hexOf(block.style.color), hexOf(block.style.backgroundColor))).toBeGreaterThanOrEqual(AA_TEXT)
    }
    const day = cell(TODAY)
    expect(contrastRatio(hexOf(day.style.color), day.style.getPropertyValue('--bgc'))).toBeGreaterThanOrEqual(AA_TEXT)
  })

  it('gives a busy day the same tint as the month would, and leaves an empty day to its parchment', () => {
    const folder: Folder = { id: 'f1', name: 'Rojo', color: '#7a1f16', createdAt: 1 }
    renderWeeks({ folders: [GENERAL_FOLDER, folder], items: [item('a', { folderId: 'f1' })] })
    expect(cell(TODAY).style.getPropertyValue('--bgc')).toMatch(/^#[0-9a-f]{6}$/)
    expect(cell('2026-11-27').style.getPropertyValue('--bgc')).toBe('')
    expect(cell('2026-11-27')).toHaveClass('empty')
  })

  it('outlines blocks so they stand out from a tint of their own colour', () => {
    expect(readStyle('weeks.css')).toMatch(/\.week-cell \.task\s*\{[^}]*border-color:\s*var\(--ink\)/)
  })

  it('keeps AA text on an all-done day and on an empty day', () => {
    renderWeeks({ items: [item('a', { done: true })] })
    const done = cell(TODAY)
    expect(contrastRatio(hexOf(done.style.color), done.style.getPropertyValue('--bgc'))).toBeGreaterThanOrEqual(AA_TEXT)
    expect(contrastRatio(resolveColor('var(--ink)'), resolveColor('var(--empty)'))).toBeGreaterThanOrEqual(AA_TEXT)
  })

  it('paints notes under the blocks: no stacking context in the cells, blocks above the note layer', () => {
    const css = readStyle('weeks.css')
    const body = (selector: string) => new RegExp(selector.replace(/[.]/g, '\\.') + '\\s*\\{([^}]*)\\}').exec(css)?.[1] ?? ''
    for (const sel of ['.weeks', '.weeks-grid', '.week-cell', '.week-scroll', '.day-timeline', '.allday-strip']) {
      expect(body(sel), sel).not.toMatch(/z-index|opacity|transform|filter|isolation|will-change|contain:/)
    }
    const z = (text: string) => Number(/z-index:\s*(\d+)/.exec(text)?.[1])
    expect(z(body('.week-cell .task'))).toBeGreaterThan(z(body('.week-annotations')))
    expect(body('.week-cell .task')).toMatch(/position:\s*relative/)
  })

  it('keeps one Tab stop: the scrolling regions are not focusable', () => {
    renderWeeks({ items: [item('a'), item('b', { start: '09:00' })] })
    for (const el of [...document.querySelectorAll('.week-scroll, .allday-strip')]) expect(el).toHaveAttribute('tabindex', '-1')
  })
})

describe('WeekGrid keyboard', () => {
  const focused = () => (document.activeElement as HTMLElement).dataset.date

  it('has a single tab stop: today', () => {
    renderWeeks()
    const stops = screen.getAllByRole('gridcell').filter((c) => c.tabIndex === 0)
    expect(stops.map((c) => c.dataset.date)).toEqual([TODAY])
  })

  it('moves with the arrows across weeks and clamps at the edges', async () => {
    renderWeeks({ count: 2 })
    cell(TODAY).focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(focused()).toBe('2026-11-26')
    await userEvent.keyboard('{ArrowDown}')
    expect(focused()).toBe('2026-12-03')
    await userEvent.keyboard('{ArrowDown}')
    expect(focused()).toBe('2026-12-03')
    await userEvent.keyboard('{ArrowUp}{ArrowUp}')
    expect(focused()).toBe('2026-11-26')
    cell('2026-11-23').focus()
    await userEvent.keyboard('{ArrowLeft}')
    expect(focused()).toBe('2026-11-23')
    cell('2026-12-06').focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(focused()).toBe('2026-12-06')
  })

  it('wraps ArrowRight from Sunday to the next Monday', async () => {
    renderWeeks({ count: 2 })
    cell('2026-11-29').focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(focused()).toBe('2026-11-30')
  })

  it('goes to the ends of the row with Home and End', async () => {
    renderWeeks()
    cell(TODAY).focus()
    await userEvent.keyboard('{End}')
    expect(focused()).toBe('2026-11-29')
    await userEvent.keyboard('{Home}')
    expect(focused()).toBe('2026-11-23')
  })

  it('ignores PageUp and PageDown (stepping weeks is not part of this view yet)', () => {
    renderWeeks()
    cell(TODAY).focus()
    expect(() => {
      fireEvent.keyDown(cell(TODAY), { key: 'PageDown' })
      fireEvent.keyDown(cell(TODAY), { key: 'PageUp' })
    }).not.toThrow()
    expect(focused()).toBe(TODAY)
  })
})

describe('week styles', () => {
  const css = readStyle('weeks.css')
  const rule = (selector: string) => new RegExp(`${selector.replace(/[.[\]]/g, '\\$&')}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? ''

  it('scrolls the timeline inside the cell instead of clipping or growing', () => {
    expect(rule('.week-scroll')).toMatch(/overflow-y:\s*auto/)
    expect(rule('.week-scroll')).toMatch(/min-height:\s*0/)
  })

  it('gives every row the same height', () => {
    expect(rule('.weeks-grid')).toMatch(/repeat\(var\(--week-rows\),\s*minmax\(0,\s*1fr\)\)/)
  })
})

describe('hour labels on tinted days (§4)', () => {
  const tick = /\.hour-tick\s*\{[^}]*color:\s*([^;}]+)/i.exec(readStyle('weeks.css'))?.[1].trim() as string
  const TONES = [...FOLDER_PALETTE, GENERAL_FOLDER.color, '#ffffff', '#000000', '#ffff00', '#0000ff']
  const BODIES = [1, 2, 3, 5, 8]
  const NEAR = [0, 0.25, 0.5, 1]
  /** What the label draws with: the cell's own foreground when it inherits, else the declared token. */
  const labelColor = (foreground: string) => (tick === 'inherit' || tick === 'currentColor' ? foreground : resolveColor(tick))

  it('takes the cell foreground, so it is AA on every tint, load and proximity (both gradient stops)', () => {
    for (const tone of TONES) {
      for (const pending of BODIES) {
        for (const near of NEAR) {
          const { background, foreground } = baseColors(pending, pending, tone, near)
          const color = labelColor(foreground)
          for (const bg of [background, mix(background, '#ffffff', GRADIENT_LIGHTEN)]) {
            expect(contrastRatio(color, bg), `${tone} x${pending} near ${near} on ${bg}`).toBeGreaterThanOrEqual(AA_TEXT)
          }
        }
      }
    }
  })

  it('stays AA on the empty and finished-only parchments', () => {
    for (const [count, pending] of [[0, 0], [2, 0]]) {
      const { background, foreground } = baseColors(count, pending, GENERAL_FOLDER.color, 0)
      expect(contrastRatio(labelColor(foreground), background)).toBeGreaterThanOrEqual(AA_TEXT)
    }
  })
})

describe('WeekGrid page keys', () => {
  it('asks to step a week on PageDown / PageUp from a focused day', async () => {
    const onShiftWeeks = vi.fn()
    renderWeeks({ onShiftWeeks })
    cell('2026-11-25').focus()
    await userEvent.keyboard('{PageDown}{PageUp}')
    expect(onShiftWeeks.mock.calls).toEqual([[1], [-1]])
  })

  it('ignores them while stepping is disabled', async () => {
    const onShiftWeeks = vi.fn()
    renderWeeks({ onShiftWeeks, canStep: false })
    cell('2026-11-25').focus()
    await userEvent.keyboard('{PageDown}')
    expect(onShiftWeeks).not.toHaveBeenCalled()
  })

  it('keeps focus on the same position after the rows shift by a week', () => {
    const view = renderWeeks({ count: 2 })
    cell('2026-11-26').focus()
    view.rerender(
      <FoldersContext.Provider value={[GENERAL_FOLDER]}>
        <DndShell items={[]} dispatch={vi.fn()}>
          <WeekGrid weeks={weeksFrom('2026-12-02', 2)} items={[]} today={TODAY} range={TIMELINE_RANGES.day} onOpenDay={vi.fn()} onOpenTask={vi.fn()} />
        </DndShell>
      </FoldersContext.Provider>,
    )
    expect(document.activeElement).toBe(cell('2026-12-03'))
  })
})

describe('WeekGrid timelines on mount', () => {
  const offset = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetTop')!
  afterEach(() => Object.defineProperty(HTMLElement.prototype, 'offsetTop', offset))

  it('scrolls each day to its first timed task, and to the top when it has none', () => {
    Object.defineProperty(HTMLElement.prototype, 'offsetTop', {
      configurable: true,
      get(this: HTMLElement) {
        return this.matches('.task.timed') ? (this.textContent?.includes('Tarde') ? 400 : 120) : 0
      },
    })
    renderWeeks({ count: 1, items: [item('a', { title: 'Tarde', start: '15:00' }), item('b', { title: 'Alba', start: '08:00' })] })
    expect(cell(TODAY).querySelector<HTMLElement>('.week-scroll')!.scrollTop).toBe(120)
    expect(cell('2026-11-26').querySelector<HTMLElement>('.week-scroll')!.scrollTop).toBe(0)
  })
})
