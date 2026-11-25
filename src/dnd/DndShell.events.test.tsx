import { act, render } from '@testing-library/react'
import type { DndContextProps } from '@dnd-kit/core'
import type { Item } from '../domain/types'
import { DndShell } from './DndShell'

// DndContext is replaced by a probe that keeps its props, so the shell's own handlers can be called
// directly (jsdom has no layout for a real drag to hit a target).
let captured: DndContextProps
vi.mock('@dnd-kit/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@dnd-kit/core')>()),
  DndContext: (props: DndContextProps) => {
    captured = props
    return <>{props.children}</>
  },
}))

const item: Item = { id: 'a', title: 'Tarea', date: '2026-11-24', folderId: 'general', done: false, createdAt: 1 }
const startEvent = (id: string) => ({ active: { id: `grid-drag:${id}`, data: { current: { itemId: id, title: 't' } } } }) as never
const endEvent = (id: string, over: string | null) =>
  ({ ...(startEvent(id) as object), over: over ? { id: over } : null }) as never

const frames: FrameRequestCallback[] = []

beforeEach(() => {
  frames.length = 0
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb))
})
afterEach(() => vi.unstubAllGlobals())

const setup = () => {
  const dispatch = vi.fn()
  const onDragActiveChange = vi.fn()
  render(
    <DndShell items={[item]} dispatch={dispatch} onDragActiveChange={onDragActiveChange}>
      <button data-item-id="a">moved</button>
    </DndShell>,
  )
  return { dispatch, onDragActiveChange }
}

describe('DndShell drag lifecycle', () => {
  test('start reports the drag as active', () => {
    const { onDragActiveChange } = setup()
    act(() => captured.onDragStart?.(startEvent('a')))
    expect(onDragActiveChange).toHaveBeenLastCalledWith(true)
  })

  test('a drop that changes something dispatches it and focuses the moved item on the next frame', () => {
    const { dispatch, onDragActiveChange } = setup()
    act(() => captured.onDragStart?.(startEvent('a')))
    act(() => captured.onDragEnd?.(endEvent('a', 'day:2026-11-26')))
    expect(dispatch).toHaveBeenCalledExactlyOnceWith({ type: 'moveTo', id: 'a', date: '2026-11-26' })
    expect(onDragActiveChange).toHaveBeenLastCalledWith(false)
    expect(document.activeElement).not.toBe(document.querySelector('[data-item-id="a"]'))
    frames.forEach((run) => run(0))
    expect(document.activeElement).toBe(document.querySelector('[data-item-id="a"]'))
  })

  test('a drop that changes nothing dispatches nothing and does not move focus', () => {
    const { dispatch, onDragActiveChange } = setup()
    act(() => captured.onDragEnd?.(endEvent('a', 'day:2026-11-24')))
    expect(dispatch).not.toHaveBeenCalled()
    expect(onDragActiveChange).toHaveBeenLastCalledWith(false)
    expect(frames).toHaveLength(0)
  })

  test('a cancelled drag reports it inactive and dispatches nothing', () => {
    const { dispatch, onDragActiveChange } = setup()
    act(() => captured.onDragStart?.(startEvent('a')))
    act(() => captured.onDragCancel?.({} as never))
    expect(onDragActiveChange).toHaveBeenLastCalledWith(false)
    expect(dispatch).not.toHaveBeenCalled()
  })

  test('works without an onDragActiveChange listener', () => {
    const dispatch = vi.fn()
    render(<DndShell items={[item]} dispatch={dispatch}><span /></DndShell>)
    act(() => {
      captured.onDragStart?.(startEvent('a'))
      captured.onDragCancel?.({} as never)
    })
    expect(dispatch).not.toHaveBeenCalled()
  })

  test('no sensors are given while annotating', () => {
    render(<DndShell items={[item]} dispatch={vi.fn()} isDisabled><span /></DndShell>)
    expect(captured.sensors).toEqual([])
  })
})
