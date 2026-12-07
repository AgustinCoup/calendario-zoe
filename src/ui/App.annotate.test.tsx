import { act, fireEvent, render, screen } from '@testing-library/react'
import { GENERAL_FOLDER } from '../domain/folders'
import userEvent from '@testing-library/user-event'
import { DEFAULT_STORAGE_KEY } from '../storage/itemStorage'
import { App } from './App'
import { applyMotionPref } from '../prefs/motion'

// Layers leave at once here; their exit has its own tests (App.layers.test.tsx).
beforeEach(() => applyMotionPref('off'))
afterEach(() => delete document.documentElement.dataset.motion)

const RECT = { left: 0, top: 0, width: 1000, height: 500, right: 1000, bottom: 500, x: 0, y: 0, toJSON: () => ({}) }

const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const cell = () => document.querySelector<HTMLElement>(`[role="gridcell"][data-date="${today()}"]`)!
const layer = () => screen.getByTestId('annotation-layer')
const toggle = () => screen.getByRole('button', { name: 'Modo anotar' })
const isAnnotating = () => toggle().getAttribute('aria-pressed') === 'true'
const strokeCount = () => layer().querySelectorAll('path').length

function draw(from: [number, number], to: [number, number]) {
  const at = (x: number, y: number) => ({
    clientX: x, clientY: y, pointerId: 1, button: 0, buttons: 1, pointerType: 'mouse', isPrimary: true,
  })
  fireEvent.pointerDown(layer(), at(...from))
  fireEvent.pointerMove(layer(), at(...to))
  fireEvent.pointerUp(layer(), at(...to))
}

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem(
    DEFAULT_STORAGE_KEY,
    JSON.stringify({
      version: 2,
      folders: [GENERAL_FOLDER],
      items: [{ id: 'x', title: 'Tarea de prueba', date: today(), folderId: 'general', done: false, createdAt: 1 }],
    }),
  )
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(RECT)
})
afterEach(() => vi.restoreAllMocks())

describe('entering and leaving annotate mode', () => {
  it('toggles with the top-bar button and shows the toolbar in place of +', async () => {
    render(<App />)
    expect(isAnnotating()).toBe(false)
    expect(screen.queryByRole('button', { name: 'Salir' })).toBeNull()
    await userEvent.click(toggle())
    expect(isAnnotating()).toBe(true)
    expect(screen.getByRole('button', { name: 'Salir' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Nueva tarea' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Salir' }))
    expect(isAnnotating()).toBe(false)
    expect(screen.getByRole('button', { name: 'Nueva tarea' })).toBeInTheDocument()
  })

  it('toggles with the A key', async () => {
    render(<App />)
    await userEvent.keyboard('a')
    expect(isAnnotating()).toBe(true)
    await userEvent.keyboard('A')
    expect(isAnnotating()).toBe(false)
  })

  it('Esc always leaves annotate mode', async () => {
    render(<App />)
    await userEvent.keyboard('a{Escape}')
    expect(isAnnotating()).toBe(false)
  })

  it('A is ignored while typing in a field', async () => {
    render(<App />)
    await userEvent.keyboard('n')
    const input = screen.getByLabelText('Título')
    await userEvent.type(input, 'abc')
    expect(input).toHaveValue('abc')
    expect(isAnnotating()).toBe(false)
  })

  it('A is ignored with a day panel open, and Esc then closes only the panel', async () => {
    render(<App />)
    await userEvent.click(cell())
    await userEvent.keyboard('a')
    expect(isAnnotating()).toBe(false)
    expect(document.querySelector('.day-panel')).not.toBeNull()
    await userEvent.keyboard('{Escape}')
    expect(document.querySelector('.day-panel')).toBeNull()
    expect(isAnnotating()).toBe(false)
  })

  it('A is ignored with a task popover open', async () => {
    render(<App />)
    await userEvent.click(await screen.findByTestId('task-block'))
    await userEvent.keyboard('a')
    expect(isAnnotating()).toBe(false)
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('entering with the button closes an open popover', async () => {
    render(<App />)
    await userEvent.click(await screen.findByTestId('task-block'))
    await userEvent.click(toggle())
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(isAnnotating()).toBe(true)
  })

  it('Esc inside the form only closes the form', async () => {
    render(<App />)
    await userEvent.keyboard('n')
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(isAnnotating()).toBe(false)
  })
})

describe('while annotating the calendar is inert', () => {
  it('a click on a day does not expand it', async () => {
    render(<App />)
    await userEvent.keyboard('a')
    fireEvent.click(cell())
    fireEvent.pointerDown(layer(), { clientX: 10, clientY: 10, pointerId: 1, button: 0, isPrimary: true })
    fireEvent.pointerUp(layer(), { clientX: 10, clientY: 10, pointerId: 1, button: 0, isPrimary: true })
    expect(document.querySelector('.day-panel')).toBeNull()
  })

  it('tasks do not open', async () => {
    render(<App />)
    await userEvent.keyboard('a')
    fireEvent.click(await screen.findByTestId('task-block'))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('N does not open the form', async () => {
    render(<App />)
    await userEvent.keyboard('an')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('the grid and tray are inert for the browser, the toolbar and month navigation are not', async () => {
    render(<App />)
    await userEvent.keyboard('a')
    expect(screen.getByRole('grid')).toHaveAttribute('inert')
    expect(screen.getByText('Carpetas').closest('[inert]')).not.toBeNull()
    expect(screen.getByRole('button', { name: 'Mes siguiente' }).closest('[inert]')).toBeNull()
    expect(screen.getByRole('button', { name: 'Salir' }).closest('[inert]')).toBeNull()
  })

  it('everything works again after leaving', async () => {
    render(<App />)
    await userEvent.keyboard('a{Escape}')
    expect(screen.getByRole('grid')).not.toHaveAttribute('inert')
    await userEvent.click(cell())
    expect(document.querySelector('.day-panel')).not.toBeNull()
  })
})

describe('drawing and history', () => {
  it('a drawn stroke appears; Ctrl+Z removes it; Ctrl+Shift+Z and Ctrl+Y bring it back', async () => {
    render(<App />)
    await userEvent.keyboard('a')
    draw([100, 100], [600, 300])
    expect(strokeCount()).toBe(1)
    await userEvent.keyboard('{Control>}z{/Control}')
    expect(strokeCount()).toBe(0)
    await userEvent.keyboard('{Control>}{Shift>}z{/Shift}{/Control}')
    expect(strokeCount()).toBe(1)
    await userEvent.keyboard('{Control>}z{/Control}{Control>}y{/Control}')
    expect(strokeCount()).toBe(1)
  })

  it('the toolbar buttons undo and redo', async () => {
    render(<App />)
    await userEvent.keyboard('a')
    draw([100, 100], [600, 300])
    await userEvent.click(screen.getByRole('button', { name: 'Deshacer' }))
    expect(strokeCount()).toBe(0)
    await userEvent.click(screen.getByRole('button', { name: 'Rehacer' }))
    expect(strokeCount()).toBe(1)
  })

  it('Ctrl+Z with an empty history does nothing and keeps the browser default', async () => {
    render(<App />)
    await userEvent.keyboard('a')
    const event = new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, cancelable: true })
    expect(() => act(() => void document.body.dispatchEvent(event))).not.toThrow()
    expect(event.defaultPrevented).toBe(false)
    expect(strokeCount()).toBe(0)
  })

  it('Ctrl+Z is left alone inside a text field', async () => {
    render(<App />)
    await userEvent.keyboard('a')
    draw([100, 100], [600, 300])
    const input = document.createElement('input')
    document.body.append(input)
    input.focus()
    await userEvent.keyboard('{Control>}z{/Control}')
    expect(strokeCount()).toBe(1)
    input.remove()
  })

  it('Ctrl+Z does nothing outside annotate mode', async () => {
    render(<App />)
    await userEvent.keyboard('a')
    draw([100, 100], [600, 300])
    await userEvent.keyboard('{Escape}{Control>}z{/Control}')
    expect(strokeCount()).toBe(1)
  })

  it('the eraser removes a whole stroke', async () => {
    render(<App />)
    await userEvent.keyboard('a')
    draw([100, 100], [600, 100])
    await userEvent.click(screen.getByRole('button', { name: 'Goma' }))
    draw([300, 100], [300, 100])
    expect(strokeCount()).toBe(0)
  })

  it('each month shows its own strokes, the mode stays on when changing month', async () => {
    render(<App />)
    await userEvent.keyboard('a')
    draw([100, 100], [600, 300])
    await userEvent.click(screen.getByRole('button', { name: 'Mes siguiente' }))
    expect(isAnnotating()).toBe(true)
    expect(strokeCount()).toBe(0)
    draw([200, 200], [700, 400])
    draw([200, 300], [700, 450])
    expect(strokeCount()).toBe(2)
    await userEvent.click(screen.getByRole('button', { name: 'Mes anterior' }))
    expect(strokeCount()).toBe(1)
  })

  it('keeps working in memory when the annotation storage is unavailable', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota')
    })
    render(<App />)
    await userEvent.keyboard('a')
    draw([100, 100], [600, 300])
    expect(strokeCount()).toBe(1)
  })
})

describe('focus and announcements', () => {
  it('entering moves focus into the toolbar and announces it politely', async () => {
    render(<App />)
    await userEvent.keyboard('a')
    expect(screen.getByRole('toolbar')).toContainElement(document.activeElement as HTMLElement)
    expect(screen.getByRole('status', { name: 'Estado del modo anotar' })).toHaveTextContent('Modo anotar activado')
  })

  it('leaving returns focus to where it was and announces it', async () => {
    render(<App />)
    cell().focus()
    await userEvent.keyboard('a{Escape}')
    expect(cell()).toHaveFocus()
    expect(screen.getByRole('status', { name: 'Estado del modo anotar' })).toHaveTextContent('Modo anotar desactivado')
  })

  it('leaving falls back to the pencil when the old focus is gone', async () => {
    render(<App />)
    await userEvent.click(toggle())
    await userEvent.click(screen.getByRole('button', { name: 'Salir' }))
    expect(toggle()).toHaveFocus()
  })

  it('the live region is silent until the mode changes', () => {
    render(<App />)
    expect(screen.getByRole('status', { name: 'Estado del modo anotar' })).toHaveTextContent('')
  })

  it('emptying the history does not leave focus on a disabled button or the page body', async () => {
    render(<App />)
    await userEvent.keyboard('a')
    draw([100, 100], [600, 300])
    await userEvent.click(screen.getByRole('button', { name: 'Deshacer' }))
    expect(screen.getByRole('button', { name: 'Deshacer' })).toBeDisabled()
    const active = document.activeElement as HTMLElement
    expect(active).not.toBe(document.body)
    expect(active).not.toBeDisabled()
    expect(screen.getByRole('toolbar')).toContainElement(active)
  })
})
