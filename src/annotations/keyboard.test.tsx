import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useCallback, useState } from 'react'
import { AnnotationLayer } from './AnnotationLayer'
import { annotationsReducer } from './annotationsReducer'
import { BrushToolbar } from './BrushToolbar'
import { DEFAULT_TOOL } from './brush'
import { makePostIt } from './fixtures'
import type { AnnotationAction, MonthAnnotations, PostIt } from './types'
import { useAnnotateHotkeys } from './useAnnotateHotkeys'
import { KEY_COMMIT_MS } from './usePostItKeys'
import { usePostIts } from './usePostIts'

const RECT = { left: 0, top: 0, width: 1000, height: 500, right: 1000, bottom: 500, x: 0, y: 0, toJSON: () => ({}) }
const MONTH = '2026-11'

let actions: AnnotationAction[] = []
let onExit = vi.fn()

function Harness({ initial, withToolbar = true }: { initial: MonthAnnotations; withToolbar?: boolean }) {
  const [annotations, setAnnotations] = useState(initial)
  const dispatch = useCallback((action: AnnotationAction) => {
    actions.push(action)
    setAnnotations((prev) => annotationsReducer(prev, action))
  }, [])
  const postIts = usePostIts(annotations, dispatch, MONTH)
  useAnnotateHotkeys({
    isAnnotating: true, canEnter: false, isFormOpen: false, canUndo: () => false, canRedo: () => false,
    onToggle: () => {}, onExit: () => onExit(), onUndo: () => {}, onRedo: () => {},
  })
  return (
    <>
      {withToolbar && (
        <BrushToolbar
          tool={DEFAULT_TOOL} onChange={() => {}} canUndo={false} canRedo={false} onUndo={() => {}} onRedo={() => {}}
          onExit={() => onExit()} onAddPostIt={postIts.add} canAddPostIt={postIts.canAdd}
        />
      )}
      <AnnotationLayer
        annotations={annotations} mode tool={DEFAULT_TOOL} monthKey={MONTH} dispatch={dispatch}
        selectedPostIt={postIts.selectedId} onSelectPostIt={postIts.select}
        focusPostIt={postIts.focusId} onPostItFocused={postIts.clearFocus}
      />
    </>
  )
}

const POSTITS = [makePostIt('a', { x: 0.2, y: 0.3, w: 0.2, h: 0.2, text: 'uno' }), makePostIt('b', { x: 0.6, y: 0.3, w: 0.2, h: 0.2, text: 'dos' })]
const setup = (postits: PostIt[] = POSTITS, withToolbar = true) =>
  render(<Harness initial={{ strokes: [], postits }} withToolbar={withToolbar} />)
const frame = (n: number) => screen.getByRole('group', { name: `Post-it ${n} de ${screen.getAllByRole('group').length}` })
const updates = () => actions.filter((a) => a.type === 'updatePostIt')
const key = (target: Element, k: string, init: KeyboardEventInit = {}) =>
  fireEvent.keyDown(target, { key: k, ...init })
const settle = () => act(() => vi.advanceTimersByTime(KEY_COMMIT_MS))

beforeEach(() => {
  actions = []
  onExit = vi.fn()
  vi.useFakeTimers()
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(RECT)
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('the post-it frame', () => {
  it('is a focusable group named by its place, described by the keyboard hint', () => {
    setup()
    const first = frame(1)
    expect(first).toHaveAttribute('tabindex', '0')
    expect(frame(2)).toBeInTheDocument()
    const hint = document.getElementById(first.getAttribute('aria-describedby')!)
    expect(hint).toHaveTextContent(/Flechas para mover/)
    expect(hint).toHaveTextContent(/Mayús\+flechas para mover más/)
    expect(hint).toHaveTextContent(/Supr para borrar/)
    expect(hint).toHaveTextContent(/Alt\+flechas o corchetes para redimensionar/)
  })

  it('selects the post-it when it takes the focus', () => {
    setup()
    act(() => frame(2).focus())
    expect(frame(2)).toHaveClass('is-selected')
    expect(frame(1)).not.toHaveClass('is-selected')
  })
})

describe('Tab order', () => {
  it('walks the toolbar, then each post-it: frame, text, colours, delete (DOM order)', async () => {
    vi.useRealTimers()
    setup()
    screen.getByRole('button', { name: 'Salir' }).focus()
    const names: string[] = []
    for (let i = 0; i < 12; i++) {
      await userEvent.tab()
      const el = document.activeElement as HTMLElement
      names.push(el.getAttribute('aria-label') ?? el.textContent ?? '')
    }
    expect(names).toEqual([
      'Post-it 1 de 2', 'Texto del post-it 1 de 2', 'Color ámbar', 'Color musgo', 'Color arcilla', 'Borrar post-it',
      'Post-it 2 de 2', 'Texto del post-it 2 de 2', 'Color ámbar', 'Color musgo', 'Color arcilla', 'Borrar post-it',
    ])
  })

  it('Shift+Tab goes back from the first post-it to the toolbar tools', async () => {
    vi.useRealTimers()
    setup()
    act(() => frame(1).focus())
    await userEvent.tab({ shift: true })
    expect(screen.getByRole('button', { name: 'Salir' })).toHaveFocus()
  })
})

describe('moving with the arrows', () => {
  it('moves 1% of the layer per arrow and 5% with Shift', () => {
    setup()
    const note = frame(1)
    act(() => note.focus())
    key(note, 'ArrowRight')
    settle()
    expect(updates().at(-1)).toMatchObject({ id: 'a', patch: { x: 0.21, y: 0.3 } })
    key(note, 'ArrowDown', { shiftKey: true })
    settle()
    expect(updates().at(-1)).toMatchObject({ patch: { x: 0.21, y: 0.35 } })
    key(note, 'ArrowLeft')
    key(note, 'ArrowUp', { shiftKey: true })
    settle()
    expect(updates().at(-1)).toMatchObject({ patch: { x: 0.2, y: 0.3 } })
  })

  it('shows each step at once but commits ONE updatePostIt per burst', () => {
    setup()
    const note = frame(1)
    act(() => note.focus())
    for (let i = 0; i < 3; i++) key(note, 'ArrowRight')
    expect(note).toHaveStyle({ left: '23%' })
    expect(updates()).toHaveLength(0)
    settle()
    expect(updates()).toEqual([{ type: 'updatePostIt', id: 'a', patch: { x: 0.23, y: 0.3, w: 0.2, h: 0.2 } }])
    settle()
    expect(updates()).toHaveLength(1)
  })

  it('commits the burst when the focus leaves the frame', () => {
    setup()
    const note = frame(1)
    act(() => note.focus())
    key(note, 'ArrowRight')
    expect(updates()).toHaveLength(0)
    act(() => screen.getByRole('textbox', { name: 'Texto del post-it 1 de 2' }).focus())
    expect(updates()).toHaveLength(1)
  })

  it('prevents the default of a handled arrow (the page must not scroll)', () => {
    setup()
    const note = frame(1)
    act(() => note.focus())
    expect(key(note, 'ArrowRight')).toBe(false)
    expect(key(note, 'Tab')).toBe(true)
  })

  it('never leaves 0-1: a note at an edge stays and commits nothing', () => {
    setup([makePostIt('a', { x: 0, y: 0, w: 0.2, h: 0.2 })])
    const note = frame(1)
    act(() => note.focus())
    key(note, 'ArrowLeft', { shiftKey: true })
    key(note, 'ArrowUp', { shiftKey: true })
    settle()
    expect(updates()).toHaveLength(0)
    for (let i = 0; i < 30; i++) key(note, 'ArrowRight', { shiftKey: true })
    for (let i = 0; i < 30; i++) key(note, 'ArrowDown', { shiftKey: true })
    settle()
    expect(updates()).toHaveLength(1)
    expect(updates()[0]).toMatchObject({ patch: { x: 0.8, y: 0.8 } })
  })

  it('leaves the arrows to the text area: no move, default not prevented', () => {
    setup()
    const area = screen.getByRole('textbox', { name: 'Texto del post-it 1 de 2' })
    act(() => area.focus())
    expect(key(area, 'ArrowRight')).toBe(true)
    expect(key(area, 'Delete')).toBe(true)
    settle()
    expect(actions).toEqual([])
  })
})

describe('resizing with Alt+arrows', () => {
  it('grows and shrinks by 1% (Shift: 5%) without moving the corner', () => {
    setup()
    const note = frame(1)
    act(() => note.focus())
    key(note, 'ArrowRight', { altKey: true })
    key(note, 'ArrowDown', { altKey: true, shiftKey: true })
    settle()
    expect(updates()).toEqual([{ type: 'updatePostIt', id: 'a', patch: { x: 0.2, y: 0.3, w: 0.21, h: 0.25 } }])
    key(note, 'ArrowLeft', { altKey: true, shiftKey: true })
    key(note, 'ArrowUp', { altKey: true })
    settle()
    expect(updates().at(-1)).toMatchObject({ patch: { x: 0.2, y: 0.3, w: 0.16, h: 0.24 } })
  })

  it('respects the minimum and maximum size and the room to the edge', () => {
    setup([makePostIt('a', { x: 0.5, y: 0.5, w: 0.6, h: 0.08 })])
    const note = frame(1)
    act(() => note.focus())
    for (let i = 0; i < 5; i++) {
      key(note, 'ArrowRight', { altKey: true, shiftKey: true })
      key(note, 'ArrowUp', { altKey: true, shiftKey: true })
    }
    settle()
    expect(updates()).toEqual([]) // the note is already at its maximum width and minimum height
  })
})

describe('Delete', () => {
  it('on the frame removes the post-it and moves the focus on (never to the page)', async () => {
    setup()
    const note = frame(1)
    act(() => note.focus())
    key(note, 'Delete')
    await act(async () => {})
    expect(actions).toEqual([{ type: 'removePostIt', id: 'a' }])
    expect(screen.getAllByRole('group')).toHaveLength(1)
    expect(document.activeElement).not.toBe(document.body)
    expect(screen.getByRole('button', { name: 'Nuevo post-it' })).toHaveFocus()
  })

  it('drops a pending move instead of committing it for the deleted note', () => {
    setup()
    const note = frame(1)
    act(() => note.focus())
    key(note, 'ArrowRight')
    key(note, 'Delete')
    settle()
    expect(updates()).toHaveLength(0)
  })

  it('does not delete from inside the text area, the colours or the delete button', () => {
    setup()
    key(screen.getByRole('textbox', { name: 'Texto del post-it 1 de 2' }), 'Delete')
    key(screen.getAllByRole('button', { name: 'Color musgo' })[0], 'Delete')
    expect(actions).toEqual([])
  })
})

describe('Esc', () => {
  it.each([
    ['the frame', () => frame(1)],
    ['the text area', () => screen.getByRole('textbox', { name: 'Texto del post-it 1 de 2' })],
    ['the toolbar', () => screen.getByRole('button', { name: 'Goma' })],
  ])('leaves annotate mode from %s', (_name, target) => {
    setup()
    key(target(), 'Escape')
    expect(onExit).toHaveBeenCalledTimes(1)
  })

  it('does not leave while an IME composition is being cancelled (Safari reports isComposing=false, keyCode 229)', () => {
    setup()
    const area = screen.getByRole('textbox', { name: 'Texto del post-it 1 de 2' })
    key(area, 'Escape', { isComposing: true })
    key(area, 'Escape', { keyCode: 229 })
    expect(onExit).not.toHaveBeenCalled()
  })

  it('ignores the Esc that arrives right after compositionend, but not a later one', () => {
    setup()
    const area = screen.getByRole('textbox', { name: 'Texto del post-it 1 de 2' })
    fireEvent.compositionEnd(area)
    key(area, 'Escape')
    expect(onExit).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(500))
    key(area, 'Escape')
    expect(onExit).toHaveBeenCalledTimes(1)
  })
})

describe('Delete and Backspace on the frame (final review fixes)', () => {
  it('ignores a held key and any modifier: nothing is deleted', () => {
    setup()
    const note = frame(1)
    act(() => note.focus())
    for (const init of [{ repeat: true }, { ctrlKey: true }, { shiftKey: true }, { altKey: true }, { metaKey: true }]) {
      expect(key(note, 'Delete', init)).toBe(false) // still handled, so the browser does nothing either
      key(note, 'Backspace', init)
    }
    expect(actions).toEqual([])
  })

  it('Backspace on the frame deletes (Mac keyboards), inside the text it still edits', async () => {
    setup()
    key(screen.getByRole('textbox', { name: 'Texto del post-it 1 de 2' }), 'Backspace')
    expect(actions).toEqual([])
    act(() => frame(1).focus())
    key(frame(1), 'Backspace')
    await act(async () => {})
    expect(actions).toEqual([{ type: 'removePostIt', id: 'a' }])
  })

  it('the focus lands on the neighbour FRAME, so a key still held down never erases its text', async () => {
    setup(POSTITS, false)
    act(() => frame(1).focus())
    key(frame(1), 'Delete')
    await act(async () => {})
    const next = screen.getByRole('group', { name: 'Post-it 1 de 1' })
    expect(next).toHaveFocus()
    expect(screen.getByRole('textbox')).toHaveValue('dos')
    key(document.activeElement!, 'Delete', { repeat: true }) // auto-repeat of the held key
    expect(actions).toEqual([{ type: 'removePostIt', id: 'a' }])
    expect(screen.getByRole('textbox')).toHaveValue('dos')
  })
})

describe('[ and ] resize', () => {
  it('] grows and [ shrinks by 1 % (Shift: 5 %), also as typed with Shift on US layouts', () => {
    setup()
    const note = frame(1)
    act(() => note.focus())
    expect(key(note, ']')).toBe(false)
    settle()
    expect(updates().at(-1)).toMatchObject({ patch: { x: 0.2, y: 0.3, w: 0.21, h: 0.21 } })
    key(note, '{', { shiftKey: true, code: 'BracketLeft' })
    settle()
    expect(updates().at(-1)).toMatchObject({ patch: { w: 0.16, h: 0.16 } })
    key(note, ']', { code: 'BracketRight', ctrlKey: true, altKey: true }) // AltGr
    settle()
    expect(updates().at(-1)).toMatchObject({ patch: { w: 0.17, h: 0.17 } })
  })

  it('leaves Ctrl+] alone and does not resize from inside the text', () => {
    setup()
    act(() => frame(1).focus())
    expect(key(frame(1), ']', { ctrlKey: true })).toBe(true)
    key(screen.getByRole('textbox', { name: 'Texto del post-it 1 de 2' }), ']')
    settle()
    expect(actions).toEqual([])
  })
})

describe('a pending keyboard move and the mouse', () => {
  const ptr = (x: number, y: number) => ({ clientX: x, clientY: y, pointerId: 1, button: 0, buttons: 1, pointerType: 'mouse', isPrimary: true })

  it('is committed first on pointer-down, and the drag then starts from it and wins', () => {
    setup()
    const note = frame(1)
    act(() => note.focus())
    key(note, 'ArrowRight')
    key(note, 'ArrowRight')
    const handle = note.querySelector<HTMLElement>('.postit-handle')!
    fireEvent.pointerDown(handle, ptr(0, 0)) // within the 300 ms
    expect(updates()).toEqual([{ type: 'updatePostIt', id: 'a', patch: { x: 0.22, y: 0.3, w: 0.2, h: 0.2 } }])
    fireEvent.pointerMove(handle, ptr(100, 50))
    act(() => vi.advanceTimersByTime(KEY_COMMIT_MS * 2)) // the old timer must not fire mid-drag
    expect(updates()).toHaveLength(1)
    fireEvent.pointerUp(handle, ptr(100, 50))
    expect(updates()).toHaveLength(2)
    expect(updates()[1]).toMatchObject({ patch: { x: 0.32, y: 0.4 } })
    expect(note).toHaveStyle({ left: '32%', top: '40%' })
  })
})

describe('leaving the page', () => {
  it('pagehide and a hidden visibilitychange commit a pending move and a pending text draft', () => {
    setup()
    const note = frame(1)
    act(() => note.focus())
    key(note, 'ArrowRight')
    fireEvent.change(screen.getByRole('textbox', { name: 'Texto del post-it 2 de 2' }), { target: { value: 'dos!' } })
    expect(actions).toEqual([])
    act(() => { window.dispatchEvent(new Event('pagehide')) })
    expect(actions.map((a) => a.type)).toEqual(['updatePostIt', 'updatePostIt'])

    key(note, 'ArrowRight')
    const state = vi.spyOn(document, 'visibilityState', 'get')
    state.mockReturnValue('visible')
    act(() => { document.dispatchEvent(new Event('visibilitychange')) })
    expect(actions).toHaveLength(2)
    state.mockReturnValue('hidden')
    act(() => { document.dispatchEvent(new Event('visibilitychange')) })
    expect(actions).toHaveLength(3)
    state.mockRestore()
  })
})
