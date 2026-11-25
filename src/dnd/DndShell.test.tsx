import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Item } from '../domain/types'
import type { Action } from '../state/itemsReducer'
import { DayCell } from '../ui/DayCell'
import { DayExpanded } from '../ui/DayExpanded'
import { TaskBlock } from '../ui/TaskBlock'
import { FolderStrip } from '../ui/FolderStrip'
import { GENERAL_FOLDER } from '../domain/folders'
import { textColorOn } from '../ui/folderColors'
import { FoldersContext } from '../ui/FoldersContext'
import { collisionDetection, DndShell, handleDragEnd } from './DndShell'
import { DragPreview } from './DragPreview'
import { scopeToOpenPanel } from './dropScope'

const Strip = ({ items, onOpenTask = vi.fn() }: { items: Item[]; onOpenTask?: () => void }) => (
  <FolderStrip
    items={items}
    activeFolderId={null}
    onFilterChange={vi.fn()}
    onOpenTask={onOpenTask}
    onCreate={vi.fn()}
    onAddFolder={vi.fn()}
    onUpdateFolder={vi.fn()}
    onDeleteFolder={vi.fn()}
  />
)

const makeItem = (over: Partial<Item> = {}): Item => ({
  id: 'a',
  title: 'Tarea <b>hostil</b>',
  date: '2026-11-24',
  folderId: 'general',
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
  ])('dropping on %s dispatches the resolved action', (_name, overId, expected) => {
    const dispatch = vi.fn()
    expect(handleDragEnd(dragEvent('a', overId), items, dispatch)).toEqual(expected)
    expect(dispatch).toHaveBeenCalledExactlyOnceWith(expected)
  })

  test('dropping on a folder tab changes the folder and keeps the date', () => {
    const dispatch = vi.fn()
    const expected = { type: 'update', id: 'a', patch: { folderId: 'work' } }
    expect(handleDragEnd(dragEvent('a', 'folder:work'), items, dispatch)).toEqual(expected)
    expect(dispatch).toHaveBeenCalledExactlyOnceWith(expected)
  })

  test('dropping on another row of the day panel reorders the day (it sees all the items)', () => {
    const dispatch = vi.fn()
    const day = [makeItem({ id: 'a', order: 0 }), makeItem({ id: 'b', order: 1 })]
    const expected = { type: 'reorder', ids: ['b', 'a'] }
    expect(handleDragEnd(dragEvent('a', 'dayitem:b'), day, dispatch)).toEqual(expected)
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

  test('keeps only the panel list while the panel is open', () => {
    const all = [{ id: 'day:2026-11-24' }, { id: 'tray' }, { id: 'panel:day' }]
    expect(ids(scopeToOpenPanel(all))).toEqual(['panel:day'])
  })

  test('the rows of the panel are part of the open panel', () => {
    const all = [{ id: 'day:2026-11-24' }, { id: 'dayitem:a' }, { id: 'panel:day' }]
    expect(ids(scopeToOpenPanel(all))).toEqual(['dayitem:a', 'panel:day'])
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

  test('the folder tabs and "Sin fecha" are targets (also when empty)', () => {
    shell(<Strip items={[]} />)
    expect(dropIds()).toEqual(['folder:general', 'tray'])
  })

  test('the day panel list and each pending untimed row are targets', () => {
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
    expect(dropIds()).toEqual(['panel:day', 'dayitem:a'])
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
        <Strip items={[pending]} onOpenTask={onOpenTask} />
      </DndShell>,
    )
    await userEvent.click(screen.getByRole('button', { name: /^Sin fecha/ }))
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

describe('lifting a panel chip', () => {
  test('arrows choose the drop target and do not move focus between chips; Escape cancels', async () => {
    const pending = [makeItem({ id: 'p1', date: null, title: 'Uno' }), makeItem({ id: 'p2', date: null, title: 'Dos' })]
    const dispatch = vi.fn()
    render(
      <DndShell items={pending} dispatch={dispatch}>
        <Strip items={pending} />
      </DndShell>,
    )
    await userEvent.click(screen.getByRole('button', { name: /^Sin fecha/ }))
    const [first] = screen.getAllByTestId('tray-chip')
    first.focus()
    await userEvent.keyboard('m')
    expect(await screen.findByText(/recogida/)).toBeInTheDocument()
    await userEvent.keyboard('{ArrowRight}')
    expect(first).toHaveFocus()
    await userEvent.keyboard('{Escape}')
    expect(await screen.findByText(/cancelado/i)).toBeInTheDocument()
    expect(dispatch).not.toHaveBeenCalled()
    await userEvent.keyboard('{ArrowRight}')
    expect(screen.getAllByTestId('tray-chip')[1]).toHaveFocus()
  })
})

describe('Esc inside the day panel', () => {
  const renderPanel = (onClose: () => void, dispatch: (a: Action) => void = vi.fn()) =>
    render(
      <DndShell items={[makeItem()]} dispatch={dispatch}>
        <DayExpanded
          dateKey="2026-11-24"
          items={[makeItem()]}
          originRect={new DOMRect(0, 0, 100, 100)}
          onClose={onClose}
          onOpenTask={vi.fn()}
          onCreate={vi.fn()}
        />
      </DndShell>,
    )

  test('cancels a keyboard drag without closing the panel; a later Esc closes it', async () => {
    const onClose = vi.fn()
    const dispatch = vi.fn()
    renderPanel(onClose, dispatch)
    screen.getByTestId('day-item').focus()
    await userEvent.keyboard('m')
    expect(await screen.findByText(/recogida/)).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(await screen.findByText(/cancelado/i)).toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()
    expect(dispatch).not.toHaveBeenCalled()
    await userEvent.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  test('cancels a pointer drag without closing the panel', async () => {
    const onClose = vi.fn()
    renderPanel(onClose)
    const row = screen.getByTestId('day-item')
    await userEvent.pointer([{ keys: '[MouseLeft>]', target: row, coords: { clientX: 5, clientY: 5 } }, { coords: { clientX: 40, clientY: 40 } }])
    expect(await screen.findByTestId('drag-preview')).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(onClose).not.toHaveBeenCalled()
  })
})

describe('lift key', () => {
  const lifted = async (keys: string) => {
    render(
      <DndShell items={[makeItem()]} dispatch={vi.fn()}>
        <TaskBlock item={makeItem()} onOpen={vi.fn()} />
      </DndShell>,
    )
    screen.getByTestId('task-block').focus()
    await userEvent.keyboard(keys)
    return screen.queryByTestId('drag-preview') !== null
  }

  test('an uppercase M lifts', async () => {
    expect(await lifted('{Shift>}M{/Shift}')).toBe(true)
  })

  test('Ctrl+M does not lift', async () => {
    expect(await lifted('{Control>}m{/Control}')).toBe(false)
  })
})

describe('pointer collisions', () => {
  const rect = (left: number) => ({ left, top: 0, right: left + 10, bottom: 10, width: 10, height: 10 })
  const args = (pointer: { x: number; y: number } | null) =>
    ({
      active: { id: 'x' },
      collisionRect: rect(0),
      droppableRects: new Map([['day:2026-11-25', rect(0)]]),
      droppableContainers: [{ id: 'day:2026-11-25', rect: { current: rect(0) }, disabled: false }],
      pointerCoordinates: pointer,
    }) as unknown as Parameters<typeof collisionDetection>[0]

  test('a pointer released over a gap hits nothing even when the overlay overlaps a target', () => {
    expect(collisionDetection(args({ x: 500, y: 500 }))).toEqual([])
  })

  test('a pointer inside a target hits it', () => {
    expect(collisionDetection(args({ x: 5, y: 5 })).map((c) => c.id)).toEqual(['day:2026-11-25'])
  })

  test('keyboard drags (no pointer) use the overlay rectangle', () => {
    expect(collisionDetection(args(null)).map((c) => c.id)).toEqual(['day:2026-11-25'])
  })

  describe('with the folder panel over a day cell', () => {
    const both = (pointer: { x: number; y: number } | null) => {
      const base = args(pointer) as unknown as Record<string, unknown>
      const containers = [
        { id: 'day:2026-11-25', rect: { current: rect(0) }, disabled: false },
        { id: 'strip:panel', rect: { current: rect(0) }, disabled: false },
      ]
      return { ...base, droppableRects: new Map(containers.map((c) => [c.id, rect(0)])), droppableContainers: containers } as unknown as Parameters<typeof collisionDetection>[0]
    }

    test('a pointer over both hits only the panel, which changes nothing', () => {
      expect(collisionDetection(both({ x: 5, y: 5 })).map((c) => c.id)).toEqual(['strip:panel'])
      const item = makeItem({ date: null })
      expect(handleDragEnd({ active: { data: { current: { itemId: item.id } } }, over: { id: 'strip:panel' } } as never, [item], vi.fn())).toBeNull()
    })

    test('keyboard drags never land on the panel', () => {
      expect(collisionDetection(both(null)).map((c) => c.id)).toEqual(['day:2026-11-25'])
    })
  })
})

describe('DragPreview', () => {
  test('takes the colour of the folder with AA text', () => {
    render(
      <FoldersContext.Provider value={[GENERAL_FOLDER, { id: 'work', name: 'Trabajo', color: '#35629a', createdAt: 2 }]}>
        <DragPreview item={makeItem({ folderId: 'work' })} />
      </FoldersContext.Provider>,
    )
    expect(screen.getByTestId('drag-preview')).toHaveStyle({ background: '#35629a', color: textColorOn('#35629a') })
  })

  test('shows the time before the title only when the item has one', () => {
    const { unmount } = render(<DragPreview item={makeItem({ start: '09:30' })} />)
    expect(screen.getByTestId('drag-preview').querySelector('em')).toHaveTextContent('09:30')
    unmount()
    render(<DragPreview item={makeItem()} />)
    expect(screen.getByTestId('drag-preview').querySelector('em')).toBeNull()
  })
})
