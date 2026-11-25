import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { makePostIt } from '../annotations/fixtures'
import { TEXT_IDLE_MS } from '../annotations/usePostItText'
import { App } from './App'

const RECT = { left: 0, top: 0, width: 1000, height: 500, right: 1000, bottom: 500, x: 0, y: 0, toJSON: () => ({}) }
const NOTES_PREFIX = 'calendario-zoe:notes:v1:'

const pad = (n: number) => String(n).padStart(2, '0')
const now = new Date()
const monthKey = `${now.getFullYear()}-${pad(now.getMonth() + 1)}`
const next = new Date(now.getFullYear(), now.getMonth() + 1, 1)
const nextMonthKey = `${next.getFullYear()}-${pad(next.getMonth() + 1)}`

const toggle = () => screen.getByRole('button', { name: 'Modo anotar' })
const addButton = () => screen.getByRole('button', { name: 'Nuevo post-it' })
const notes = () => screen.queryAllByTestId('postit')
const values = () => screen.getAllByRole('textbox').map((t) => (t as HTMLTextAreaElement).value)
const ptr = (x: number, y: number) => ({ clientX: x, clientY: y, pointerId: 1, button: 0, buttons: 1, pointerType: 'mouse', isPrimary: true })
type StoredPostIt = { id: string; x: number; y: number; w: number; h: number; text: string; color: string }
const stored = (key: string) =>
  JSON.parse(localStorage.getItem(NOTES_PREFIX + key) ?? 'null') as { postits: StoredPostIt[] } | null
const seed = (key: string, postits: object[]) =>
  localStorage.setItem(NOTES_PREFIX + key, JSON.stringify({ version: 1, strokes: [], postits }))

beforeEach(() => {
  localStorage.clear()
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(RECT)
})
afterEach(() => vi.restoreAllMocks())

describe('adding a post-it', () => {
  it('shows the add button only in annotate mode', async () => {
    render(<App />)
    expect(screen.queryByRole('button', { name: 'Nuevo post-it' })).toBeNull()
    await userEvent.keyboard('a')
    expect(addButton()).toBeEnabled()
  })

  it('creates an amber post-it at the centre, selects it and focuses its text', async () => {
    render(<App />)
    await userEvent.keyboard('a')
    await userEvent.click(addButton())
    expect(notes()).toHaveLength(1)
    expect(notes()[0]).toHaveAttribute('data-color', 'amber')
    expect(notes()[0]).toHaveClass('is-selected')
    expect(notes()[0]).toHaveStyle({ left: '42%', top: '40%', width: '16%', height: '20%' })
    expect(screen.getByRole('textbox', { name: 'Texto del post-it 1 de 1' })).toHaveFocus()
    expect(screen.getByRole('button', { name: 'Color ámbar' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('saves the new post-it with its text under the month', async () => {
    render(<App />)
    await userEvent.keyboard('a')
    await userEvent.click(addButton())
    await userEvent.keyboard('comprar pan')
    await userEvent.tab() // blur commits
    const [saved] = stored(monthKey)!.postits
    expect(saved).toMatchObject({ text: 'comprar pan', color: 'amber', w: 0.16, h: 0.2 })
    expect(saved.x).toBeCloseTo(0.42)
    expect(saved.y).toBeCloseTo(0.4)
  })

  it('Ctrl+Z inside the text area belongs to the text area: the post-it is not undone', async () => {
    render(<App />)
    await userEvent.keyboard('a')
    await userEvent.click(addButton())
    await userEvent.keyboard('hola{Control>}z{/Control}')
    expect(notes()).toHaveLength(1)
  })

  it('disables the add button at the limit of 100, with a visible reason', async () => {
    seed(monthKey, Array.from({ length: 100 }, (_, i) => makePostIt(`p${i}`, { text: '' })))
    render(<App />)
    await userEvent.keyboard('a')
    expect(notes()).toHaveLength(100)
    expect(addButton()).toBeDisabled()
    expect(addButton()).toHaveAttribute('title', 'Límite de 100 post-its')
    expect(screen.getByText('Límite de 100 post-its')).toBeVisible()
  })

  it('an added post-it is one undo step', async () => {
    render(<App />)
    await userEvent.keyboard('a')
    await userEvent.click(addButton())
    ;(document.activeElement as HTMLElement).blur()
    await userEvent.keyboard('{Control>}z{/Control}')
    expect(notes()).toHaveLength(0)
  })
})

describe('Esc and selection', () => {
  it('Esc leaves annotate mode from a post-it text area and keeps the typed text', async () => {
    render(<App />)
    await userEvent.keyboard('a')
    await userEvent.click(addButton())
    await userEvent.keyboard('nota rapida')
    expect(screen.getByRole('textbox')).toHaveFocus()
    await userEvent.keyboard('{Escape}')
    expect(toggle()).toHaveAttribute('aria-pressed', 'false')
    expect(stored(monthKey)!.postits[0].text).toBe('nota rapida')
    expect(notes()[0]).not.toHaveClass('is-selected')
  })

  it('the other keys stay the text area own: A types an a and does not toggle the mode', async () => {
    render(<App />)
    await userEvent.keyboard('a')
    await userEvent.click(addButton())
    await userEvent.keyboard('a')
    expect(toggle()).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('textbox')).toHaveValue('a')
  })

  it('does not keep a selection across a month change', async () => {
    seed(monthKey, [makePostIt('p1')])
    render(<App />)
    await userEvent.keyboard('a')
    await userEvent.click(addButton())
    expect(notes().some((n) => n.classList.contains('is-selected'))).toBe(true)
    await userEvent.click(screen.getByRole('button', { name: 'Mes siguiente' }))
    await userEvent.click(screen.getByRole('button', { name: 'Mes anterior' }))
    expect(notes().some((n) => n.classList.contains('is-selected'))).toBe(false)
  })

  it('does not keep a selection (or a pending focus) after the post-it is deleted', async () => {
    render(<App />)
    await userEvent.keyboard('a')
    await userEvent.click(addButton())
    await userEvent.click(screen.getByRole('button', { name: 'Borrar post-it' }))
    expect(notes()).toHaveLength(0)
    // Undo brings back the SAME id: a stale selection or pending focus would select / focus it again.
    await userEvent.keyboard('{Control>}z{/Control}')
    expect(notes()).toHaveLength(1)
    expect(notes()[0]).not.toHaveClass('is-selected')
    expect(screen.getByRole('textbox')).not.toHaveFocus()
    // And a new note is the only selected one.
    await userEvent.click(addButton())
    expect(notes().filter((n) => n.classList.contains('is-selected'))).toHaveLength(1)
    expect(notes()[1]).toHaveClass('is-selected')
  })

  it('after deleting at the limit of 100 the focus lands on the re-enabled add button', async () => {
    seed(monthKey, Array.from({ length: 100 }, (_, i) => makePostIt(`p${i}`, { text: '' })))
    render(<App />)
    await userEvent.keyboard('a')
    expect(addButton()).toBeDisabled()
    await userEvent.click(within(notes()[3]).getByRole('button', { name: 'Borrar post-it' }))
    expect(notes()).toHaveLength(99)
    expect(addButton()).toBeEnabled()
    expect(addButton()).toHaveFocus()
  })

  it('after deleting with notes left the focus lands on the add button (it is always enabled then)', async () => {
    seed(monthKey, [makePostIt('p1'), makePostIt('p2', { text: 'vecino' })])
    render(<App />)
    await userEvent.keyboard('a')
    await userEvent.click(within(notes()[0]).getByRole('textbox'))
    await userEvent.click(within(notes()[0]).getByRole('button', { name: 'Borrar post-it' }))
    expect(screen.getByRole('textbox')).toHaveValue('vecino')
    expect(addButton()).toHaveFocus()
  })
})

describe('editing', () => {
  it('drag and resize each make one history step', async () => {
    seed(monthKey, [makePostIt('p1', { x: 0.2, y: 0.3, w: 0.2, h: 0.2 })])
    render(<App />)
    await userEvent.keyboard('a')
    const note = notes()[0]
    const handle = note.querySelector<HTMLElement>('.postit-handle')!
    const grip = note.querySelector<HTMLElement>('.postit-resize')!
    fireEvent.pointerDown(handle, ptr(0, 0))
    fireEvent.pointerMove(handle, ptr(50, 25))
    fireEvent.pointerUp(handle, ptr(100, 50))
    fireEvent.pointerDown(grip, ptr(0, 0))
    fireEvent.pointerMove(grip, ptr(50, 25))
    fireEvent.pointerUp(grip, ptr(100, 50))
    expect(notes()[0]).toHaveStyle({ left: '30%', top: '40%', width: '30%', height: '30%' })
    await userEvent.keyboard('{Control>}z{/Control}')
    expect(notes()[0]).toHaveStyle({ left: '30%', top: '40%', width: '20%', height: '20%' })
    await userEvent.keyboard('{Control>}z{/Control}')
    expect(notes()[0]).toHaveStyle({ left: '20%', top: '30%', width: '20%', height: '20%' })
  })

  it('changes colour and deletes, moving the focus somewhere real', async () => {
    seed(monthKey, [makePostIt('p1')])
    render(<App />)
    await userEvent.keyboard('a')
    await userEvent.click(screen.getByRole('button', { name: 'Color arcilla' }))
    expect(notes()[0]).toHaveAttribute('data-color', 'clay')
    expect(stored(monthKey)!.postits[0].color).toBe('clay')
    await userEvent.click(screen.getByRole('button', { name: 'Borrar post-it' }))
    expect(notes()).toHaveLength(0)
    expect(stored(monthKey)!.postits).toHaveLength(0)
    expect(document.activeElement).not.toBe(document.body)
  })

  it('commits typing after the idle delay', () => {
    seed(monthKey, [makePostIt('p1', { text: '' })])
    render(<App />)
    vi.useFakeTimers()
    try {
      fireEvent.change(screen.getByRole('textbox'), { target: { value: 'sin salir' } })
      expect(stored(monthKey)!.postits[0].text).toBe('')
      act(() => vi.advanceTimersByTime(TEXT_IDLE_MS))
      expect(stored(monthKey)!.postits[0].text).toBe('sin salir')
    } finally {
      vi.useRealTimers()
    }
  })

  it('pending text survives leaving annotate mode', async () => {
    seed(monthKey, [makePostIt('p1', { text: '' })])
    render(<App />)
    await userEvent.keyboard('a')
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'a medias' } })
    await userEvent.click(screen.getByRole('button', { name: 'Salir' }))
    expect(stored(monthKey)!.postits[0].text).toBe('a medias')
  })
})

describe('outside annotate mode', () => {
  it('post-its stay visible but read-only: no controls, no Tab stops, typing changes nothing', async () => {
    seed(monthKey, [makePostIt('p1', { text: 'visible' })])
    render(<App />)
    expect(toggle()).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('textbox')).toHaveValue('visible')
    expect(screen.getByRole('textbox')).toHaveAttribute('readonly')
    expect(screen.getByRole('grid')).not.toHaveAttribute('inert')
    expect(within(notes()[0]).queryByRole('button')).toBeNull()
    await userEvent.click(screen.getByRole('textbox'))
    await userEvent.keyboard('hola')
    expect(screen.getByRole('textbox')).toHaveValue('visible')
    expect(screen.getByRole('textbox')).not.toHaveFocus()
  })

  it('a click on a post-it does not expand the day below, and Tab skips the post-its', async () => {
    seed(monthKey, [makePostIt('p1', { x: 0, y: 0, w: 1, h: 1 })])
    render(<App />)
    await userEvent.click(notes()[0])
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.querySelector('.day-expanded')).toBeNull()
    for (let i = 0; i < 40; i++) {
      await userEvent.tab()
      expect(notes()[0].contains(document.activeElement)).toBe(false)
    }
  })

  it('while annotating the post-it is not inert (it lives in the layer, not in the grid)', async () => {
    seed(monthKey, [makePostIt('p1')])
    render(<App />)
    await userEvent.keyboard('a')
    expect(notes()[0].closest('[inert]')).toBeNull()
    expect(screen.getByRole('grid')).toHaveAttribute('inert')
  })

  it('keeps the toolbar and month navigation outside the post-it layer', async () => {
    seed(monthKey, [makePostIt('p1')])
    render(<App />)
    await userEvent.keyboard('a')
    expect(screen.getByRole('button', { name: 'Mes siguiente' }).closest('.postit-layer')).toBeNull()
    expect(addButton().closest('.postit-layer')).toBeNull()
  })
})

describe('months', () => {
  it('each month shows only its own post-its', async () => {
    seed(monthKey, [makePostIt('p1', { text: 'este mes' })])
    seed(nextMonthKey, [makePostIt('p1', { text: 'el siguiente' }), makePostIt('p2', { text: 'otro' })])
    render(<App />)
    expect(values()).toEqual(['este mes'])
    await userEvent.click(screen.getByRole('button', { name: 'Mes siguiente' }))
    expect(values()).toEqual(['el siguiente', 'otro'])
    await userEvent.click(screen.getByRole('button', { name: 'Mes anterior' }))
    expect(values()).toEqual(['este mes'])
  })
})

describe('keyboard on the post-it frame', () => {
  const frame = () => screen.getByRole('group', { name: 'Post-it 1 de 1' })

  it('moves with the arrows, saves once the burst ends and survives a remount', async () => {
    seed(monthKey, [makePostIt('p1', { x: 0.2, y: 0.3, w: 0.2, h: 0.2 })])
    const { unmount } = render(<App />)
    await userEvent.keyboard('a')
    frame().focus()
    await userEvent.keyboard('{ArrowRight}{ArrowRight}{Shift>}{ArrowDown}{/Shift}')
    await userEvent.tab() // leaving the frame commits the burst
    expect(stored(monthKey)!.postits[0]).toMatchObject({ x: 0.22, y: 0.35, w: 0.2, h: 0.2 })
    unmount()
    render(<App />)
    expect(frame()).toHaveStyle({ left: '22%', top: '35%' })
  })

  it('Ctrl+Z right after an arrow burst undoes the burst, even as the first action of the month', async () => {
    seed(monthKey, [makePostIt('p1', { x: 0.2, y: 0.3, w: 0.2, h: 0.2 })])
    render(<App />)
    await userEvent.keyboard('a')
    frame().focus()
    await userEvent.keyboard('{ArrowRight}{ArrowRight}{Control>}z{/Control}')
    expect(frame()).toHaveStyle({ left: '20%' })
    await act(async () => { await new Promise((r) => setTimeout(r, 400)) }) // the old timer must not bring it back
    expect(frame()).toHaveStyle({ left: '20%' })
    expect(stored(monthKey)!.postits[0].x).toBe(0.2)
  })

  it('Delete on the frame removes it for good and focus does not fall to the page', async () => {
    seed(monthKey, [makePostIt('p1'), makePostIt('p2', { x: 0.6 })])
    render(<App />)
    await userEvent.keyboard('a')
    screen.getByRole('group', { name: 'Post-it 1 de 2' }).focus()
    await userEvent.keyboard('{Delete}')
    expect(notes()).toHaveLength(1)
    expect(stored(monthKey)!.postits.map((p) => p.id)).toEqual(['p2'])
    expect(document.activeElement).not.toBe(document.body)
  })

  it('outside annotate mode the frame is no stop and the keys do nothing', async () => {
    seed(monthKey, [makePostIt('p1', { x: 0.2, w: 0.2 })])
    render(<App />)
    expect(toggle()).toHaveAttribute('aria-pressed', 'false')
    expect(frame()).not.toHaveAttribute('tabindex')
    fireEvent.keyDown(frame(), { key: 'ArrowRight', shiftKey: true })
    fireEvent.keyDown(frame(), { key: 'Delete' })
    await userEvent.tab()
    expect(notes()).toHaveLength(1)
    expect(stored(monthKey)!.postits[0].x).toBe(0.2)
  })
})

describe('deleting the only post-it in annotate mode', () => {
  const onlyNote = () => seed(monthKey, [makePostIt('p1')])

  it('with the button: the focus lands on the add button, not on the page', async () => {
    onlyNote()
    render(<App />)
    await userEvent.keyboard('a')
    await userEvent.click(within(notes()[0]).getByRole('textbox'))
    await userEvent.click(screen.getByRole('button', { name: 'Borrar post-it' }))
    expect(notes()).toHaveLength(0)
    expect(document.activeElement).toBe(addButton())
  })

  it.each(['{Delete}', '{Backspace}'])('with %s on the frame: the focus lands on the add button', async (keys) => {
    onlyNote()
    render(<App />)
    await userEvent.keyboard('a')
    screen.getByRole('group', { name: 'Post-it 1 de 1' }).focus()
    await userEvent.keyboard(keys)
    expect(notes()).toHaveLength(0)
    expect(document.activeElement).toBe(addButton())
  })

  it('with two notes the focus lands on the add button too', async () => {
    seed(monthKey, [makePostIt('p1'), makePostIt('p2', { x: 0.6 })])
    render(<App />)
    await userEvent.keyboard('a')
    screen.getByRole('group', { name: 'Post-it 2 de 2' }).focus()
    await userEvent.keyboard('{Delete}')
    expect(document.activeElement).toBe(addButton())
  })
})
