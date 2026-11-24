import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Item } from '../domain/types'
import type { Action } from '../state/itemsReducer'
import { DayCell } from '../ui/DayCell'
import { DayExpanded } from '../ui/DayExpanded'
import { TaskBlock } from '../ui/TaskBlock'
import { Tray } from '../ui/Tray'
import { DndShell, handleDragEnd } from './DndShell'
import { scopeToOpenPanel } from './dropScope'

const makeItem = (over: Partial<Item> = {}): Item => ({
  id: 'a',
  title: 'Tarea <b>hostil</b>',
  date: '2026-11-24',
  priority: 'medium',
  done: false,
  createdAt: 1,
  ...over,
})

const dragEvent = (itemId: string | null, overId: string | null) =>
  ({
    active: { id: `grid-drag:${itemId}`, data: { current: itemId ? { itemId, title: 't' } : undefined } },
    over: overId ? { id: overId } : null,
  }) as unknown as Parameters<typeof handleDragEnd>[0]

describe('handleDragEnd', () => {
  const items = [makeItem()]

  test.each([
    ['a day', 'day:2026-11-26', { type: 'moveTo', id: 'a', date: '2026-11-26' }],
    ['the tray', 'tray', { type: 'moveTo', id: 'a', date: null }],
    ['a priority group', 'priority:high', { type: 'setPriority', id: 'a', priority: 'high' }],
  ])('dropping on %s dispatches the resolved action', (_name, overId, expected) => {
    const dispatch = vi.fn()
    expect(handleDragEnd(dragEvent('a', overId), items, dispatch)).toEqual(expected)
    expect(dispatch).toHaveBeenCalledExactlyOnceWith(expected)
  })

  test.each([
    ['nothing (or a cancelled drag)', 'a', null],
    ['the same day', 'a', 'day:2026-11-24'],
    ['an unknown item', 'zzz', 'tray'],
    ['a draggable without data', null, 'tray'],
  ])('dropping on %s dispatches nothing', (_name, itemId, overId) => {
    const dispatch = vi.fn()
    expect(handleDragEnd(dragEvent(itemId, overId), items, dispatch)).toBeNull()
    expect(dispatch).not.toHaveBeenCalled()
  })
})

describe('scopeToOpenPanel', () => {
  const ids = (list: { id: string }[]) => list.map((c) => c.id)

  test('keeps only the panel groups while the panel is open', () => {
    const all = [{ id: 'day:2026-11-24' }, { id: 'tray' }, { id: 'priority:high' }, { id: 'priority:low' }]
    expect(ids(scopeToOpenPanel(all))).toEqual(['priority:high', 'priority:low'])
  })

  test('keeps everything when no panel is open', () => {
    const all = [{ id: 'day:2026-11-24' }, { id: 'tray' }]
    expect(ids(scopeToOpenPanel(all))).toEqual(['day:2026-11-24', 'tray'])
  })
})

const cell = (over: Partial<Parameters<typeof DayCell>[0]> = {}) => (
  <DayCell
    dateKey="2026-11-26"
    inMonth
    isToday={false}
    items={[]}
    spanCols={1}
    hidden={false}
    heat={0}
    fitCount={0}
    onOpenDay={vi.fn()}
    onOpenTask={vi.fn()}
    {...over}
  />
)

describe('drop targets', () => {
  const shell = (children: React.ReactNode, dispatch: (a: Action) => void = vi.fn()) =>
    render(
      <DndShell items={[makeItem()]} dispatch={dispatch}>
        {children}
      </DndShell>,
    )
  const dropIds = () => Array.from(document.querySelectorAll('[data-drop-id]')).map((el) => el.getAttribute('data-drop-id'))

  test('a visible cell is a target under its own day', () => {
    shell(cell())
    expect(dropIds()).toEqual(['day:2026-11-26'])
  })

  test('a cell hidden by a spanning cell is not a target, the spanning one is', () => {
    shell(
      <>
        {cell({ dateKey: '2026-11-25', spanCols: 2 })}
        {cell({ dateKey: '2026-11-26', hidden: true })}
      </>,
    )
    expect(dropIds()).toEqual(['day:2026-11-25'])
  })

  test('the tray is a target (also when empty)', () => {
    shell(<Tray items={[]} onOpenTask={vi.fn()} onCreate={vi.fn()} />)
    expect(dropIds()).toEqual(['tray'])
  })

  test('each priority group of the day panel is a target', () => {
    shell(
      <DayExpanded
        dateKey="2026-11-24"
        items={[makeItem()]}
        originRect={new DOMRect(0, 0, 100, 100)}
        onClose={vi.fn()}
        onOpenTask={vi.fn()}
        onCreate={vi.fn()}
      />,
    )
    expect(dropIds()).toEqual(['priority:high', 'priority:medium', 'priority:low'])
  })
})

describe('click versus drag', () => {
  test('a plain click on a task still opens it', async () => {
    const onOpen = vi.fn()
    render(
      <DndShell items={[makeItem()]} dispatch={vi.fn()}>
        <TaskBlock item={makeItem()} onOpen={onOpen} />
      </DndShell>,
    )
    await userEvent.click(screen.getByTestId('task-block'))
    expect(onOpen).toHaveBeenCalledTimes(1)
  })

  test('a plain click on a tray chip still opens it', async () => {
    const onOpenTask = vi.fn()
    const pending = makeItem({ date: null })
    render(
      <DndShell items={[pending]} dispatch={vi.fn()}>
        <Tray items={[pending]} onOpenTask={onOpenTask} onCreate={vi.fn()} />
      </DndShell>,
    )
    await userEvent.click(screen.getByTestId('tray-chip'))
    expect(onOpenTask).toHaveBeenCalledTimes(1)
  })

  test('Enter on a focused task opens it instead of lifting it', async () => {
    const onOpen = vi.fn()
    render(
      <DndShell items={[makeItem()]} dispatch={vi.fn()}>
        <TaskBlock item={makeItem()} onOpen={onOpen} />
      </DndShell>,
    )
    screen.getByTestId('task-block').focus()
    await userEvent.keyboard('{Enter}')
    expect(onOpen).toHaveBeenCalledTimes(1)
  })
})

describe('keyboard lift', () => {
  test('M lifts the task, announces it in Spanish, and Escape cancels without dispatching', async () => {
    const dispatch = vi.fn()
    render(
      <DndShell items={[makeItem()]} dispatch={dispatch}>
        <TaskBlock item={makeItem()} onOpen={vi.fn()} />
      </DndShell>,
    )
    screen.getByTestId('task-block').focus()
    await userEvent.keyboard('m')
    expect(await screen.findByText(/recogida/)).toBeInTheDocument()
    expect(screen.getByTestId('drag-preview')).toHaveTextContent('Tarea <b>hostil</b>')
    await userEvent.keyboard('{Escape}')
    expect(await screen.findByText(/cancelado/i)).toBeInTheDocument()
    expect(dispatch).not.toHaveBeenCalled()
  })
})
