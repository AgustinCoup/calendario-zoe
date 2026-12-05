import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { mondayOf, todayKey } from '../domain/dates'
import { GENERAL_FOLDER } from '../domain/folders'
import { MOTION_PREFS_KEY } from '../prefs/motion'
import { DEFAULT_STORAGE_KEY } from '../storage/itemStorage'
import { App } from './App'

const TODAY = todayKey()
const work = { id: 'work', name: 'Trabajo', color: '#35629a', createdAt: 2 }
const item = (id: string, over: object = {}) => ({ id, title: `Tarea ${id}`, date: TODAY, folderId: 'general', done: false, createdAt: 1, ...over })
const seed = (items: object[], prefs?: object) => {
  localStorage.clear()
  localStorage.setItem(DEFAULT_STORAGE_KEY, JSON.stringify({ version: 2, folders: [GENERAL_FOLDER, work], items }))
  if (prefs) localStorage.setItem(MOTION_PREFS_KEY, JSON.stringify({ version: 1, motion: 'system', ...prefs }))
}
const view = (name: string) => screen.getByRole('button', { name })
const gridCells = () => screen.getAllByRole('gridcell')
const heading = () => document.querySelector('h1')!.textContent
const savedPrefs = () => JSON.parse(localStorage.getItem(MOTION_PREFS_KEY) ?? '{}')

beforeEach(() => seed([item('a', { start: '09:00' }), item('b')]))

describe('view switching', () => {
  it('starts in the month view (42 cells) and shows no week grid', () => {
    render(<App />)
    expect(gridCells()).toHaveLength(42)
    expect(view('Mes')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByTestId('weeks')).not.toBeInTheDocument()
  })

  it.each([
    ['1 sem', 7],
    ['2 sem', 14],
    ['3 sem', 21],
  ])('%s draws %i cells, the first row being the week of today', async (name, cells) => {
    render(<App />)
    await userEvent.click(view(name))
    expect(gridCells()).toHaveLength(cells)
    expect(gridCells()[0]).toHaveAttribute('data-date', mondayOf(TODAY))
    expect(view(name)).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByRole('status', { name: 'Mes mostrado' })).not.toBeInTheDocument()
  })

  it('remembers the view, the hour preset and Fit', async () => {
    const { unmount } = render(<App />)
    await userEvent.click(view('2 sem'))
    await userEvent.click(screen.getByRole('button', { name: '08–20' }))
    await userEvent.click(screen.getByRole('button', { name: 'Ajustar a tareas' }))
    expect(savedPrefs()).toMatchObject({ view: 'weeks2', timelineRange: 'work', timelineFit: 'fit' })
    unmount()
    render(<App />)
    expect(gridCells()).toHaveLength(14)
    expect(screen.getByRole('button', { name: '08–20' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Ajustar a tareas' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('opens a saved week view on the week of today', () => {
    seed([], { view: 'weeks1' })
    render(<App />)
    expect(gridCells()[0]).toHaveAttribute('data-date', mondayOf(TODAY))
  })

  it('labels the top bar with the month of the first row, and returns to the month view anchored there', async () => {
    render(<App />)
    await userEvent.click(view('1 sem'))
    const first = mondayOf(TODAY)
    expect(heading()).toContain(first.slice(0, 4))
    await userEvent.click(view('Mes'))
    expect(gridCells()).toHaveLength(42)
    expect(document.querySelector(`[data-date="${first}"]`)).not.toBeNull()
  })
})

describe('view hotkeys', () => {
  it('1-4 switch the view from the grid', async () => {
    render(<App />)
    await userEvent.keyboard('3')
    expect(gridCells()).toHaveLength(14)
    await userEvent.keyboard('4')
    expect(gridCells()).toHaveLength(21)
    await userEvent.keyboard('2')
    expect(gridCells()).toHaveLength(7)
    await userEvent.keyboard('1')
    expect(gridCells()).toHaveLength(42)
  })

  it('ignores them in a text field, with the form open, with a day open and in annotate mode', async () => {
    render(<App />)
    await userEvent.keyboard('n')
    await userEvent.type(screen.getByLabelText(/Título/), '3')
    expect(gridCells()).toHaveLength(42)
    await userEvent.click(screen.getByRole('button', { name: /Cancelar/ }))
    await userEvent.keyboard('a')
    await userEvent.keyboard('3')
    expect(gridCells()).toHaveLength(42)
    await userEvent.keyboard('{Escape}')
    document.querySelector<HTMLElement>(`[data-date="${TODAY}"]`)!.focus()
    await userEvent.keyboard('{Enter}')
    await userEvent.keyboard('3')
    expect(gridCells()).toHaveLength(42)
  })
})

describe('annotate mode and the week views', () => {
  it('disables the annotate button, with an explanation, and A does nothing', async () => {
    render(<App />)
    await userEvent.click(view('1 sem'))
    const annotate = screen.getByRole('button', { name: 'Modo anotar' })
    expect(annotate).toBeDisabled()
    expect(annotate).toHaveAttribute('title', expect.stringMatching(/vista Mes/))
    await userEvent.keyboard('a')
    expect(annotate).toHaveAttribute('aria-pressed', 'false')
    expect(screen.queryByRole('toolbar')).not.toBeInTheDocument()
  })

  it('gives the bar to the brush strip while annotating: no switcher', async () => {
    render(<App />)
    await userEvent.keyboard('a')
    expect(screen.queryByRole('group', { name: 'Vista' })).not.toBeInTheDocument()
  })

  it('draws the saved annotations of each visible month, read-only and hidden from assistive tech', async () => {
    const month = TODAY.slice(0, 7)
    localStorage.setItem(
      `calendario-zoe:notes:v1:${month}`,
      JSON.stringify({ version: 1, strokes: [], postits: [{ id: 'p1', x: 0.1, y: 0, w: 0.2, h: 1, text: 'Recordar', color: 'amber' }] }),
    )
    render(<App />)
    await userEvent.click(view('1 sem'))
    const layers = document.querySelectorAll('.week-annotations')
    expect(layers).toHaveLength(1)
    expect(layers[0]).toHaveAttribute('aria-hidden', 'true')
    const text = layers[0].querySelector('textarea')
    expect(text).toHaveValue('Recordar')
    expect(text).toHaveAttribute('readonly')
  })
})

describe('folder filter in the week views', () => {
  it('draws only the tasks of the active folder', async () => {
    seed([item('a', { start: '09:00', folderId: 'work' }), item('b', { start: '10:00' })])
    render(<App />)
    await userEvent.click(view('1 sem'))
    expect(screen.getAllByTestId('task-block')).toHaveLength(2)
    await userEvent.click(screen.getByRole('button', { name: /Trabajo/ }))
    const blocks = screen.getAllByTestId('task-block')
    expect(blocks).toHaveLength(1)
    expect(blocks[0]).toHaveTextContent('Tarea a')
  })
})

describe('tasks in the week views', () => {
  it('opens the popover on a block and the day panel on Enter over the cell', async () => {
    render(<App />)
    await userEvent.click(view('1 sem'))
    await userEvent.click(screen.getByText('Tarea a'))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    const cell = document.querySelector<HTMLElement>(`[role="gridcell"][data-date="${TODAY}"]`)!
    cell.focus()
    await userEvent.keyboard('{Enter}')
    expect(document.querySelector('.day-panel')).not.toBeNull()
  })
})

describe('hour range of the week views (Fixed / Fit)', () => {
  const hoursShown = () => (document.querySelector('.day-timeline') as HTMLElement).style.getPropertyValue('--hours')

  it('Fixed shows the preset: 18 hours on 06–24, 12 on 08–20', async () => {
    seed([item('a', { start: '09:00' })], { view: 'weeks1' })
    render(<App />)
    expect(hoursShown()).toBe('18')
    await userEvent.click(screen.getByRole('button', { name: '08–20' }))
    expect(hoursShown()).toBe('12')
  })

  it('Fit narrows to the visible tasks (09:00 -> 06:00-12:00), and without timed tasks falls back to the preset', async () => {
    seed([item('a', { start: '09:00' })], { view: 'weeks1', timelineFit: 'fit' })
    const { unmount } = render(<App />)
    expect(hoursShown()).toBe('6')
    unmount()
    seed([item('b')], { view: 'weeks1', timelineFit: 'fit', timelineRange: 'work' })
    render(<App />)
    expect(hoursShown()).toBe('12')
  })

  it('in Fit a keyboard drag opens the range to the union with the preset, and cancelling restores the fit', async () => {
    seed([item('a', { start: '09:00' })], { view: 'weeks1', timelineFit: 'fit' })
    render(<App />)
    screen.getByTestId('task-block').focus()
    await userEvent.keyboard('m')
    await screen.findByText(/recogida/)
    expect(hoursShown()).toBe('18')
    await userEvent.keyboard('{Escape}')
    await screen.findByText(/cancelado/)
    expect(hoursShown()).toBe('6')
  })

  it('in Fit stretching a block (R) opens the range to the union, and accepting or cancelling fits again', async () => {
    seed([item('a', { start: '09:00', durationMin: 60 })], { view: 'weeks1', timelineFit: 'fit' })
    render(<App />)
    const block = screen.getByTestId('task-block')
    block.focus()
    await userEvent.keyboard('r')
    expect(hoursShown()).toBe('18')
    await userEvent.keyboard('{Escape}')
    expect(hoursShown()).toBe('6')
    block.focus()
    await userEvent.keyboard('r')
    for (let i = 0; i < 12; i++) await userEvent.keyboard('{ArrowDown}')
    expect(hoursShown()).toBe('18')
    await userEvent.keyboard('{Enter}')
    // 09:00-11:00 now: fitted to 07:00-13:00 again (six hours).
    expect(JSON.parse(localStorage.getItem(DEFAULT_STORAGE_KEY) ?? '{}').items[0].durationMin).toBe(120)
    expect(hoursShown()).toBe('6')
  })

  it('a stored 10:07 / 37 min task is untouched by opening the view, clicking it, and lifting and cancelling a drag', async () => {
    seed([item('a', { start: '10:07', durationMin: 37 })], { view: 'weeks1' })
    render(<App />)
    const stored = () => JSON.parse(localStorage.getItem(DEFAULT_STORAGE_KEY) ?? '{}').items[0]
    await userEvent.click(screen.getByTestId('task-block'))
    await userEvent.keyboard('{Escape}')
    screen.getByTestId('task-block').focus()
    await userEvent.keyboard('m')
    await screen.findByText(/recogida/)
    await userEvent.keyboard('{Escape}')
    await screen.findByText(/cancelado/)
    await userEvent.keyboard('m')
    await screen.findByText(/recogida/)
    await userEvent.keyboard('{Enter}')
    await userEvent.keyboard('r')
    await userEvent.keyboard('{Enter}')
    expect(stored()).toMatchObject({ start: '10:07', durationMin: 37 })
  })
})
