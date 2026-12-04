import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { makePostIt } from './fixtures'
import { PostItNote } from './PostItNote'
import type { AnnotationAction, PostIt } from './types'
import { TEXT_IDLE_MS } from './usePostItText'

const BOUNDS = { w: 1000, h: 500 }
const SMALL: Partial<PostIt> = { x: 0.2, y: 0.3, w: 0.2, h: 0.2 }
const ptr = (x: number, y: number, extra: object = {}) => ({
  clientX: x, clientY: y, pointerId: 1, button: 0, buttons: 1, pointerType: 'mouse', isPrimary: true, ...extra,
})

type Dispatch = ReturnType<typeof vi.fn<(action: AnnotationAction) => void>>
const updates = (dispatch: Dispatch) => dispatch.mock.calls.map(([a]) => a).filter((a) => a.type === 'updatePostIt')

function setup(editable: boolean, overrides: Partial<PostIt> = {}, movable = false) {
  const dispatch: Dispatch = vi.fn<(action: AnnotationAction) => void>()
  const postit = makePostIt('p1', { ...SMALL, text: 'hola mundo', ...overrides })
  const jsx = (on: boolean) => (
    <PostItNote postit={postit} editable={on} movable={movable} selected dispatch={dispatch} bounds={BOUNDS} position={{ index: 1, total: 1 }} />
  )
  const view = render(jsx(editable))
  return {
    dispatch,
    note: screen.getByTestId('postit'),
    area: screen.getByRole('textbox') as HTMLTextAreaElement,
    setEditable: (on: boolean) => view.rerender(jsx(on)),
  }
}

describe('read-only outside annotate mode', () => {
  it('renders no handle, resize corner or controls, and keeps the group name', () => {
    const { note } = setup(false)
    expect(note.querySelector('.postit-handle, .postit-resize, .postit-controls')).toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByRole('group', { name: 'Post-it 1 de 1' })).toBe(note)
  })

  it('is no Tab stop: the frame has no tabindex and the text is read-only with tabindex -1', () => {
    const { note, area } = setup(false)
    expect(note).not.toHaveAttribute('tabindex')
    expect(area).toHaveAttribute('readonly')
    expect(area).toHaveAttribute('tabindex', '-1')
  })

  it('typing changes nothing and dispatches nothing', async () => {
    const { dispatch, area } = setup(false)
    await userEvent.type(area, 'xyz')
    expect(area).toHaveValue('hola mundo')
    expect(dispatch).not.toHaveBeenCalled()
  })

  it('arrows, Alt+arrows, brackets, Delete and Backspace do nothing', () => {
    const { dispatch, note } = setup(false)
    for (const key of ['ArrowRight', 'ArrowDown', '[', ']', 'Delete', 'Backspace']) {
      fireEvent.keyDown(note, { key })
      fireEvent.keyDown(note, { key, altKey: true })
    }
    expect(dispatch).not.toHaveBeenCalled()
    expect(note).toHaveStyle({ left: '20%', top: '30%' })
  })

  it('a pointer drag on the frame dispatches nothing and moves nothing', () => {
    const { dispatch, note } = setup(false)
    fireEvent.pointerDown(note, ptr(0, 0))
    fireEvent.pointerMove(note, ptr(200, 100))
    fireEvent.pointerUp(note, ptr(200, 100))
    expect(dispatch).not.toHaveBeenCalled()
    expect(note).toHaveStyle({ left: '20%', top: '30%' })
  })

  it('a press is held back (no focus, no selection) and wheel events are not stopped', () => {
    const { note, area } = setup(false)
    expect(fireEvent.pointerDown(area, ptr(0, 0))).toBe(false)
    expect(fireEvent.mouseDown(area)).toBe(false)
    const wheel = vi.fn()
    document.addEventListener('wheel', wheel)
    fireEvent.wheel(note, { deltaY: 100 })
    document.removeEventListener('wheel', wheel)
    expect(wheel).toHaveBeenCalledTimes(1)
  })

  it('leaving annotate mode commits pending text and takes the focus off the text', () => {
    const { dispatch, area, setEditable } = setup(true, { text: '' })
    area.focus()
    fireEvent.change(area, { target: { value: 'pendiente' } })
    setEditable(false)
    expect(updates(dispatch)).toEqual([{ type: 'updatePostIt', id: 'p1', patch: { text: 'pendiente' } }])
    expect(area).not.toHaveFocus()
  })

  it('entering annotate mode restores every control and stop', () => {
    const { note, area, setEditable } = setup(false)
    setEditable(true)
    expect(note).toHaveAttribute('tabindex', '0')
    expect(area).not.toHaveAttribute('readonly')
    expect(area).not.toHaveAttribute('tabindex')
    expect(note.querySelector('.postit-handle')).not.toBeNull()
    expect(note.querySelector('.postit-resize')).not.toBeNull()
    expect(screen.getAllByRole('button')).toHaveLength(4)
  })
})

describe('drag from anywhere (annotate mode)', () => {
  it('a drag from the unfocused text moves the post-it, leaving no focus and no selection', () => {
    const { dispatch, area } = setup(true)
    fireEvent.pointerDown(area, ptr(300, 200))
    fireEvent.pointerMove(area, ptr(400, 250))
    fireEvent.pointerUp(area, ptr(400, 250, { buttons: 0 }))
    expect(updates(dispatch)).toEqual([{ type: 'updatePostIt', id: 'p1', patch: { x: 0.3, y: 0.4, w: 0.2, h: 0.2 } }])
    expect(area).not.toHaveFocus()
    expect(window.getSelection()?.toString()).toBe('')
  })

  it('a drag from the frame padding moves it', () => {
    const { dispatch, note } = setup(true)
    fireEvent.pointerDown(note, ptr(300, 200))
    fireEvent.pointerMove(note, ptr(400, 200))
    fireEvent.pointerUp(note, ptr(400, 200))
    expect(updates(dispatch)).toHaveLength(1)
    expect(updates(dispatch)[0]).toMatchObject({ patch: { x: 0.3, y: 0.3 } })
  })

  it('a press without movement (under 4 px) moves nothing and focuses the text with the caret at the end', () => {
    const { dispatch, area } = setup(true)
    fireEvent.pointerDown(area, ptr(300, 200))
    fireEvent.pointerMove(area, ptr(302, 201))
    fireEvent.pointerUp(area, ptr(302, 201))
    expect(dispatch).not.toHaveBeenCalled()
    expect(area).toHaveFocus()
    expect([area.selectionStart, area.selectionEnd]).toEqual([10, 10])
  })

  it('a press on the padding without movement does not focus the text', () => {
    const { dispatch, note, area } = setup(true)
    fireEvent.pointerDown(note, ptr(300, 200))
    fireEvent.pointerUp(note, ptr(300, 200))
    expect(dispatch).not.toHaveBeenCalled()
    expect(area).not.toHaveFocus()
  })

  it('holds back the native mouse press on the unfocused text but not on the focused one', () => {
    const { area } = setup(true)
    expect(fireEvent.mouseDown(area)).toBe(false)
    area.focus()
    expect(fireEvent.mouseDown(area)).toBe(true)
  })

  it('a drag inside the focused text does not move the post-it', () => {
    const { dispatch, area } = setup(true)
    area.focus()
    expect(fireEvent.pointerDown(area, ptr(300, 200))).toBe(true)
    fireEvent.pointerMove(area, ptr(400, 250))
    fireEvent.pointerUp(area, ptr(400, 250))
    expect(dispatch).not.toHaveBeenCalled()
  })

  it('the resize corner still resizes and the colour and delete buttons still act', async () => {
    const { dispatch, note } = setup(true)
    const grip = note.querySelector<HTMLElement>('.postit-resize')!
    fireEvent.pointerDown(grip, ptr(0, 0))
    fireEvent.pointerUp(grip, ptr(100, 50))
    expect(updates(dispatch)[0]).toMatchObject({ patch: { w: 0.3, h: 0.3 } })
    await userEvent.click(screen.getByRole('button', { name: 'Color musgo' }))
    expect(updates(dispatch)[1]).toMatchObject({ patch: { color: 'moss' } })
    await userEvent.click(screen.getByRole('button', { name: 'Borrar post-it' }))
    expect(dispatch).toHaveBeenLastCalledWith({ type: 'removePostIt', id: 'p1' })
  })
})

describe('click away from a post-it text', () => {
  const outside = () => {
    const el = document.createElement('div')
    document.body.append(el)
    return el
  }

  it('consumes the first press outside, commits the text and blurs; the next press goes through', () => {
    vi.useFakeTimers()
    const { dispatch, area } = setup(true, { text: '' })
    area.focus()
    fireEvent.change(area, { target: { value: 'nota' } })
    const el = outside()
    const seen: string[] = []
    const record = (e: Event) => seen.push(e.type)
    document.addEventListener('pointerdown', record)
    expect(fireEvent.pointerDown(el, ptr(5, 5))).toBe(false)
    expect(updates(dispatch)).toEqual([{ type: 'updatePostIt', id: 'p1', patch: { text: 'nota' } }])
    expect(area).not.toHaveFocus()
    expect(seen).toEqual([])
    expect(fireEvent.pointerDown(el, ptr(5, 5))).toBe(true)
    document.removeEventListener('pointerdown', record)
    vi.advanceTimersByTime(TEXT_IDLE_MS * 2)
    vi.useRealTimers()
    el.remove()
  })

  it('with the frame focused (not the text) the press outside is not consumed', () => {
    const { note } = setup(true)
    note.focus()
    const el = outside()
    expect(fireEvent.pointerDown(el, ptr(5, 5))).toBe(true)
    el.remove()
  })

  it('a press on the top bar or the brush toolbar commits the text and goes through', () => {
    const { dispatch, area } = setup(true, { text: '' })
    const bar = document.createElement('header')
    bar.className = 'topbar'
    const button = document.createElement('button')
    bar.append(button)
    document.body.append(bar)
    area.focus()
    fireEvent.change(area, { target: { value: 'antes' } })
    expect(fireEvent.pointerDown(button, ptr(5, 5))).toBe(true)
    expect(updates(dispatch)).toHaveLength(1)
    bar.remove()
  })

  it('does not guard anything while the post-it is read-only', () => {
    const { area, setEditable } = setup(true)
    area.focus()
    setEditable(false)
    const el = outside()
    expect(fireEvent.pointerDown(el, ptr(5, 5))).toBe(true)
    el.remove()
  })
})

describe('movable outside annotate mode', () => {
  it('a press and a 5 px move dispatches updatePostIt once with the new position', () => {
    const { dispatch, note } = setup(false, {}, true)
    fireEvent.pointerDown(note, ptr(300, 200))
    fireEvent.pointerMove(note, ptr(305, 200))
    fireEvent.pointerUp(note, ptr(305, 200, { buttons: 0 }))
    expect(updates(dispatch)).toEqual([{ type: 'updatePostIt', id: 'p1', patch: { x: 0.205, y: 0.3, w: 0.2, h: 0.2 } }])
  })

  it('a drag that starts on the read-only text moves it and never focuses the text', () => {
    const { dispatch, area } = setup(false, {}, true)
    fireEvent.pointerDown(area, ptr(300, 200))
    fireEvent.pointerMove(area, ptr(400, 250))
    fireEvent.pointerUp(area, ptr(400, 250, { buttons: 0 }))
    expect(updates(dispatch)).toHaveLength(1)
    expect(area).not.toHaveFocus()
  })

  it('a press under 4 px dispatches nothing, focuses nothing and the native press is held back', () => {
    const { dispatch, note, area } = setup(false, {}, true)
    expect(fireEvent.pointerDown(area, ptr(300, 200))).toBe(false)
    fireEvent.pointerMove(area, ptr(303, 200))
    fireEvent.pointerUp(area, ptr(303, 200, { buttons: 0 }))
    expect(dispatch).not.toHaveBeenCalled()
    expect(area).not.toHaveFocus()
    expect(note).toHaveStyle({ left: '20%' })
    expect(fireEvent.mouseDown(note)).toBe(false)
  })

  it('still renders no handle, corner, controls or Tab stop, and the keys do nothing', () => {
    const { dispatch, note, area } = setup(false, {}, true)
    expect(note.querySelector('.postit-handle, .postit-resize, .postit-controls')).toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
    expect(note).not.toHaveAttribute('tabindex')
    expect(area).toHaveAttribute('readonly')
    for (const key of ['ArrowRight', 'ArrowDown', '[', ']', 'Delete']) fireEvent.keyDown(note, { key, altKey: true })
    expect(dispatch).not.toHaveBeenCalled()
  })

  it('a drag from the bottom-right area only moves (never resizes)', () => {
    const { dispatch, note } = setup(false, {}, true)
    fireEvent.pointerDown(note, ptr(0, 0))
    fireEvent.pointerUp(note, ptr(100, 50, { buttons: 0 }))
    expect(updates(dispatch)[0]).toMatchObject({ patch: { x: 0.3, y: 0.4, w: 0.2, h: 0.2 } })
  })

  it('carries the movable marker (grab cursor rule) only when movable', () => {
    expect(setup(false, {}, true).note).toHaveClass('is-movable')
  })
})

describe('not movable and not editable', () => {
  it('has no is-movable marker', () => {
    expect(setup(false).note).not.toHaveClass('is-movable')
  })
})
