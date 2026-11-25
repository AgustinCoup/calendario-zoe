import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { makePostIt } from './fixtures'
import { PostItNote } from './PostItNote'
import type { AnnotationAction, PostIt } from './types'
import { TEXT_IDLE_MS } from './usePostItText'

const BOUNDS = { w: 1000, h: 500 }
const ptr = (x: number, y: number, extra: object = {}) => ({
  clientX: x, clientY: y, pointerId: 1, button: 0, buttons: 1, pointerType: 'mouse', isPrimary: true, ...extra,
})
const SMALL: Partial<PostIt> = { x: 0.2, y: 0.3, w: 0.2, h: 0.2 }

type Dispatch = ReturnType<typeof vi.fn<(action: AnnotationAction) => void>>

function setup(overrides: Partial<PostIt> = {}, props: Partial<Parameters<typeof PostItNote>[0]> = {}) {
  const dispatch: Dispatch = vi.fn<(action: AnnotationAction) => void>()
  const postit = makePostIt('p1', { ...SMALL, ...overrides })
  const view = render(<PostItNote postit={postit} editable selected dispatch={dispatch} bounds={BOUNDS} {...props} />)
  const rerender = (next: Partial<PostIt>) =>
    view.rerender(<PostItNote postit={{ ...postit, ...next }} editable selected dispatch={dispatch} bounds={BOUNDS} {...props} />)
  const handle = () => document.querySelector<HTMLElement>('.postit-handle')!
  const grip = () => document.querySelector<HTMLElement>('.postit-resize')!
  return { dispatch, postit, view, rerender, handle, grip, note: screen.getByTestId('postit') }
}
const updates = (dispatch: Dispatch) => dispatch.mock.calls.map(([a]) => a).filter((a) => a.type === 'updatePostIt')

describe('layout', () => {
  it('is positioned and sized in percentages of the layer', () => {
    const { note } = setup()
    expect(note).toHaveStyle({ left: '20%', top: '30%', width: '20%', height: '20%' })
  })

  it('has an accessible text area and real buttons', () => {
    setup()
    expect(screen.getByRole('textbox', { name: 'Texto del post-it' })).toBeInTheDocument()
    for (const name of ['Color ámbar', 'Color musgo', 'Color arcilla', 'Borrar post-it']) {
      expect(screen.getByRole('button', { name }).tagName).toBe('BUTTON')
    }
  })

  it('renders a note smaller than the pixel floor without sticking out of the layer', () => {
    // 1000x500 layer: the floor (136 x 72 px) is 13.6% x 14.4%
    const { note } = setup({ x: 0.95, y: 0.95, w: 0.08, h: 0.08 })
    expect(parseFloat(note.style.left)).toBeCloseTo(86.4, 5)
    expect(parseFloat(note.style.top)).toBeCloseTo(85.6, 5)
    expect(note.style.width).toBe('8%') // the CSS floor (min-width) does the widening
  })

  it('is a focusable group named by its place among the notes', () => {
    setup({}, { position: { index: 2, total: 5 } })
    const frame = screen.getByRole('group', { name: 'Post-it 2 de 5' })
    expect(frame).toHaveAttribute('tabindex', '0')
  })

  it('clamps a stored post-it that does not fit the layer', () => {
    const { note } = setup({ x: 0.95, y: 0.95, w: 0.9, h: 0.9 })
    expect(note).toHaveStyle({ left: '40%', top: '40%', width: '60%', height: '60%' })
  })

  it('marks the selected post-it and reports a press on it', () => {
    const onSelect = vi.fn()
    const { note, view } = setup({}, { onSelect, selected: false })
    expect(note).not.toHaveClass('is-selected')
    fireEvent.pointerDown(note, ptr(0, 0))
    expect(onSelect).toHaveBeenCalledWith('p1')
    view.rerender(<PostItNote postit={makePostIt('p1')} editable selected dispatch={vi.fn()} bounds={BOUNDS} />)
    expect(screen.getByTestId('postit')).toHaveClass('is-selected')
  })
})

describe('drag by the header', () => {
  it('updates x and y with ONE updatePostIt on release, none while moving', () => {
    const { dispatch, handle, note } = setup()
    fireEvent.pointerDown(handle(), ptr(300, 200))
    fireEvent.pointerMove(handle(), ptr(350, 225))
    fireEvent.pointerMove(handle(), ptr(400, 250))
    expect(dispatch).not.toHaveBeenCalled()
    expect(note).toHaveStyle({ left: '30%', top: '40%' }) // live position
    fireEvent.pointerUp(handle(), ptr(400, 250, { buttons: 0 }))
    expect(updates(dispatch)).toEqual([{ type: 'updatePostIt', id: 'p1', patch: { x: 0.3, y: 0.4, w: 0.2, h: 0.2 } }])
  })

  it('converts a non-square layer with the width for x and the height for y', () => {
    const { dispatch, handle } = setup()
    fireEvent.pointerDown(handle(), ptr(0, 0))
    fireEvent.pointerUp(handle(), ptr(100, 100))
    expect(updates(dispatch)[0]).toMatchObject({ patch: { x: 0.3, y: 0.5 } })
  })

  it('keeps the post-it inside the layer when dragged outside', () => {
    const { dispatch, handle } = setup()
    fireEvent.pointerDown(handle(), ptr(0, 0))
    fireEvent.pointerUp(handle(), ptr(9000, -9000))
    expect(updates(dispatch)[0]).toMatchObject({ patch: { x: 0.8, y: 0 } })
  })

  it('commits nothing when it did not move', () => {
    const { dispatch, handle } = setup()
    fireEvent.pointerDown(handle(), ptr(10, 10))
    fireEvent.pointerUp(handle(), ptr(10, 10))
    expect(dispatch).not.toHaveBeenCalled()
  })

  it('a plain click on an oversized stored note commits nothing (it is compared with the clamped note)', () => {
    const { dispatch, handle } = setup({ x: 0.1, y: 0.1, w: 0.9, h: 0.9 })
    fireEvent.pointerDown(handle(), ptr(10, 10))
    fireEvent.pointerUp(handle(), ptr(10, 10))
    expect(dispatch).not.toHaveBeenCalled()
    const grip = document.querySelector<HTMLElement>('.postit-resize')!
    fireEvent.pointerDown(grip, ptr(10, 10))
    fireEvent.pointerUp(grip, ptr(10, 10))
    expect(dispatch).not.toHaveBeenCalled()
  })

  it('discards the drag on pointercancel and ignores the lost capture that follows', () => {
    const { dispatch, handle, note } = setup()
    fireEvent.pointerDown(handle(), ptr(0, 0))
    fireEvent.pointerMove(handle(), ptr(100, 100))
    fireEvent.pointerCancel(handle(), ptr(100, 100))
    fireEvent.lostPointerCapture(handle(), ptr(100, 100))
    expect(dispatch).not.toHaveBeenCalled()
    expect(note).toHaveStyle({ left: '20%', top: '30%' })
  })

  it('finishes with the last position when the capture is lost', () => {
    const { dispatch, handle } = setup()
    fireEvent.pointerDown(handle(), ptr(0, 0))
    fireEvent.pointerMove(handle(), ptr(100, 50))
    fireEvent.lostPointerCapture(handle(), ptr(100, 50))
    expect(updates(dispatch)).toHaveLength(1)
    expect(updates(dispatch)[0]).toMatchObject({ patch: { x: 0.3, y: 0.4 } })
  })

  it('ignores a secondary pointer, another button and a stale mouse move', () => {
    const { dispatch, handle, note } = setup()
    fireEvent.pointerDown(handle(), ptr(0, 0, { button: 2 }))
    fireEvent.pointerDown(handle(), ptr(0, 0, { isPrimary: false }))
    fireEvent.pointerMove(handle(), ptr(100, 100))
    expect(note).toHaveStyle({ left: '20%' })
    fireEvent.pointerDown(handle(), ptr(0, 0))
    fireEvent.pointerMove(handle(), ptr(100, 100, { buttons: 0 }))
    expect(note).toHaveStyle({ left: '20%' })
    expect(dispatch).not.toHaveBeenCalled()
  })

  it('drops the drag when it unmounts (month change) without dispatching', () => {
    const { dispatch, handle, view } = setup()
    fireEvent.pointerDown(handle(), ptr(0, 0))
    fireEvent.pointerMove(handle(), ptr(100, 100))
    view.unmount()
    expect(dispatch).not.toHaveBeenCalled()
  })
})

describe('resize from the corner', () => {
  it('updates w and h with ONE updatePostIt and keeps x and y', () => {
    const { dispatch, grip, note } = setup()
    fireEvent.pointerDown(grip(), ptr(400, 300))
    fireEvent.pointerMove(grip(), ptr(450, 325))
    fireEvent.pointerMove(grip(), ptr(500, 350))
    expect(dispatch).not.toHaveBeenCalled()
    expect(note).toHaveStyle({ width: '30%', height: '30%' })
    fireEvent.pointerUp(grip(), ptr(500, 350))
    expect(updates(dispatch)).toEqual([{ type: 'updatePostIt', id: 'p1', patch: { x: 0.2, y: 0.3, w: 0.3, h: 0.3 } }])
  })

  it('respects the minimum size', () => {
    const { dispatch, grip } = setup()
    fireEvent.pointerDown(grip(), ptr(0, 0))
    fireEvent.pointerUp(grip(), ptr(-5000, -5000))
    expect(updates(dispatch)[0]).toMatchObject({ patch: { w: 0.08, h: 0.08 } })
  })

  it('respects the maximum size', () => {
    const { dispatch, grip } = setup()
    fireEvent.pointerDown(grip(), ptr(0, 0))
    fireEvent.pointerUp(grip(), ptr(5000, 5000))
    expect(updates(dispatch)[0]).toMatchObject({ patch: { w: 0.6, h: 0.6 } })
  })

  it('discards the resize on pointercancel', () => {
    const { dispatch, grip } = setup()
    fireEvent.pointerDown(grip(), ptr(0, 0))
    fireEvent.pointerMove(grip(), ptr(100, 100))
    fireEvent.pointerCancel(grip(), ptr(100, 100))
    expect(dispatch).not.toHaveBeenCalled()
  })
})

describe('text', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())
  const area = () => screen.getByRole('textbox', { name: 'Texto del post-it' }) as HTMLTextAreaElement
  const type = (value: string) => fireEvent.change(area(), { target: { value } })
  const textPatch = (a: AnnotationAction) => (a as Extract<AnnotationAction, { type: 'updatePostIt' }>).patch.text

  it('commits once on blur, not per keystroke', () => {
    const { dispatch } = setup({ text: '' })
    type('h')
    type('ho')
    type('hol')
    expect(dispatch).not.toHaveBeenCalled()
    expect(area().value).toBe('hol')
    fireEvent.blur(area())
    expect(updates(dispatch)).toEqual([{ type: 'updatePostIt', id: 'p1', patch: { text: 'hol' } }])
    act(() => vi.advanceTimersByTime(TEXT_IDLE_MS * 3))
    expect(updates(dispatch)).toHaveLength(1)
  })

  it('commits once after the idle delay, restarting on every keystroke', () => {
    const { dispatch } = setup({ text: '' })
    type('a')
    act(() => vi.advanceTimersByTime(TEXT_IDLE_MS - 1))
    type('ab')
    act(() => vi.advanceTimersByTime(TEXT_IDLE_MS - 1))
    expect(dispatch).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(1))
    expect(updates(dispatch)).toEqual([{ type: 'updatePostIt', id: 'p1', patch: { text: 'ab' } }])
    act(() => vi.advanceTimersByTime(TEXT_IDLE_MS * 3))
    expect(updates(dispatch)).toHaveLength(1)
  })

  it('flushes pending text on unmount so nothing is lost', () => {
    const { dispatch, view } = setup({ text: '' })
    type('pendiente')
    view.unmount()
    expect(updates(dispatch)).toEqual([{ type: 'updatePostIt', id: 'p1', patch: { text: 'pendiente' } }])
    act(() => vi.advanceTimersByTime(TEXT_IDLE_MS * 3))
    expect(updates(dispatch)).toHaveLength(1)
  })

  it('flushes pending text when the flush key changes (annotate mode on/off)', () => {
    const dispatch: Dispatch = vi.fn<(action: AnnotationAction) => void>()
    const postit = makePostIt('p1', { text: '' })
    const { rerender } = render(<PostItNote postit={postit} editable selected dispatch={dispatch} bounds={BOUNDS} flushKey={true} />)
    type('modo')
    rerender(<PostItNote postit={postit} editable selected dispatch={dispatch} bounds={BOUNDS} flushKey={false} />)
    expect(updates(dispatch)).toHaveLength(1)
  })

  it('accepts empty text as valid', () => {
    const { dispatch } = setup({ text: 'hola' })
    type('')
    fireEvent.blur(area())
    expect(updates(dispatch)).toEqual([{ type: 'updatePostIt', id: 'p1', patch: { text: '' } }])
  })

  it('does not dispatch when the text ends up unchanged', () => {
    const { dispatch } = setup({ text: 'hola' })
    type('hola!')
    type('hola')
    fireEvent.blur(area())
    expect(dispatch).not.toHaveBeenCalled()
  })

  it('a 5000-character paste shows 500 at once, with the visible warning, and is stored as 500', () => {
    const { dispatch, rerender } = setup({ text: '' })
    expect(screen.queryByText(/500 máx\./)).toBeNull()
    type('x'.repeat(5000))
    expect(area().value).toHaveLength(500) // trimmed synchronously, before any blur or idle
    expect(screen.getByText(/500 máx\./)).toBeInTheDocument() // words, not only colour
    expect(dispatch).not.toHaveBeenCalled()
    fireEvent.blur(area())
    const stored = textPatch(updates(dispatch)[0])
    expect(stored).toHaveLength(500)
    rerender({ text: stored })
    expect(area().value).toHaveLength(500)
    expect(screen.getByRole('status')).toHaveTextContent('500 máx.')
  })

  it('does not commit while an IME composition is open, and commits once when it ends', () => {
    const { dispatch } = setup({ text: '' })
    fireEvent.compositionStart(area())
    type('に')
    act(() => vi.advanceTimersByTime(TEXT_IDLE_MS * 3))
    expect(dispatch).not.toHaveBeenCalled()
    type('日本')
    act(() => vi.advanceTimersByTime(TEXT_IDLE_MS * 3))
    expect(dispatch).not.toHaveBeenCalled()
    fireEvent.compositionEnd(area())
    expect(updates(dispatch)).toEqual([{ type: 'updatePostIt', id: 'p1', patch: { text: '日本' } }])
    act(() => vi.advanceTimersByTime(TEXT_IDLE_MS * 3))
    expect(updates(dispatch)).toHaveLength(1)
  })

  it('still commits on blur in the middle of a composition', () => {
    const { dispatch } = setup({ text: '' })
    fireEvent.compositionStart(area())
    type('に')
    fireEvent.blur(area())
    expect(updates(dispatch)).toHaveLength(1)
  })

  it('uses the label it is given, so several notes can be told apart', () => {
    setup({}, { label: 'Texto del post-it 2 de 5' })
    expect(screen.getByRole('textbox', { name: 'Texto del post-it 2 de 5' })).toBeInTheDocument()
  })

  it('keeps the caret where a paste ended when the limit trims the text after it', async () => {
    vi.useRealTimers()
    setup({ text: 'x'.repeat(450) })
    // 100 characters pasted at position 10 of a 450-character text: 550 in all, the caret right after the paste.
    const pasted = 'x'.repeat(10) + 'P'.repeat(100) + 'x'.repeat(440)
    const setValue = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!
    setValue.call(area(), pasted)
    area().setSelectionRange(110, 110)
    fireEvent.input(area())
    await act(async () => {})
    expect(area().value).toHaveLength(500)
    expect(area().selectionStart).toBe(110)
    expect(area().selectionEnd).toBe(110)
  })

  it('puts the caret at the end of the trimmed text when the paste ran past the limit', async () => {
    vi.useRealTimers()
    setup({ text: '' })
    const setValue = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!
    setValue.call(area(), 'y'.repeat(5000))
    area().setSelectionRange(5000, 5000)
    fireEvent.input(area())
    await act(async () => {})
    expect(area().selectionStart).toBe(500)
  })

  it('does not split a surrogate pair at the limit', () => {
    const { dispatch } = setup({ text: '' })
    type('a'.repeat(499) + '😀')
    fireEvent.blur(area())
    expect(textPatch(updates(dispatch)[0])).toBe('a'.repeat(499))
  })

  it('shows hostile text as plain text only', () => {
    setup({ text: '<img src=x onerror=alert(1)><script>alert(2)</script>' })
    expect(area().value).toBe('<img src=x onerror=alert(1)><script>alert(2)</script>')
    expect(document.querySelector('.postit img, .postit script')).toBeNull()
  })

  it('leaves Ctrl+Z to the text area: the keydown is not prevented', async () => {
    vi.useRealTimers()
    setup({ text: '' })
    const results: boolean[] = []
    const onKey = (e: KeyboardEvent) => results.push(e.defaultPrevented)
    document.addEventListener('keydown', onKey)
    await userEvent.type(area(), 'a{Control>}z{/Control}')
    document.removeEventListener('keydown', onKey)
    expect(results.length).toBeGreaterThan(0)
    expect(results.every((prevented) => !prevented)).toBe(true)
  })
})

describe('colour, delete and focus', () => {
  it('shows the current colour as pressed and applies another one', async () => {
    const { dispatch } = setup({ color: 'moss' })
    expect(screen.getByRole('button', { name: 'Color musgo' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Color ámbar' })).toHaveAttribute('aria-pressed', 'false')
    await userEvent.click(screen.getByRole('button', { name: 'Color arcilla' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'updatePostIt', id: 'p1', patch: { color: 'clay' } })
  })

  it('deletes with one removePostIt', async () => {
    const { dispatch } = setup()
    await userEvent.click(screen.getByRole('button', { name: 'Borrar post-it' }))
    expect(dispatch).toHaveBeenCalledTimes(1)
    expect(dispatch).toHaveBeenCalledWith({ type: 'removePostIt', id: 'p1' })
  })

  it('focuses the text area of a post-it that was just created, once', () => {
    const onFocused = vi.fn()
    setup({}, { autoFocus: true, onFocused })
    expect(screen.getByRole('textbox')).toHaveFocus()
    expect(onFocused).toHaveBeenCalledTimes(1)
  })
})
