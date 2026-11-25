import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import type { Item } from '../domain/types'
import { GENERAL_FOLDER } from '../domain/folders'
import { textColorOn } from './folderColors'
import { DayExpanded } from './DayExpanded'
import { FoldersContext } from './FoldersContext'

const KEY = '2026-11-24'
const mk = (over: Partial<Item> & { id: string }): Item => ({
  title: over.id,
  date: KEY,
  folderId: 'general',
  done: false,
  createdAt: 1,
  ...over,
})

const ITEMS: Item[] = [
  mk({ id: 'b1', title: 'Segunda', order: 1 }),
  mk({ id: 'a-done', title: 'Hecha', done: true, order: 0 }),
  mk({ id: 'a1', title: 'Con hora', start: '09:30', note: 'Nota completa de la tarea' }),
  mk({ id: 'm1', title: 'Primera', order: 0 }),
]

const rect = new DOMRect(10, 10, 100, 80)

function setup(over: { items?: Item[]; isTopLayer?: boolean } = {}) {
  const opener = document.createElement('div')
  opener.tabIndex = -1
  opener.dataset.testExtra = ''
  document.body.appendChild(opener)
  opener.focus()
  const props = { onClose: vi.fn(), onOpenTask: vi.fn(), onCreate: vi.fn() }
  const utils = render(
    <DayExpanded
      dateKey={KEY}
      items={over.items ?? ITEMS}
      originRect={rect}
      opener={opener}
      isTopLayer={over.isTopLayer ?? true}
      {...props}
    />,
  )
  return { opener, ...props, ...utils }
}

afterEach(() => {
  vi.unstubAllGlobals()
  // Testing Library unmounts the portal itself; only remove what the tests added by hand.
  document.querySelectorAll('body > [data-test-extra]').forEach((el) => el.remove())
})

const rows = () => screen.queryAllByTestId('day-item')

test('is a dialog named with the Spanish local date', () => {
  setup()
  const dialog = screen.getByRole('dialog')
  expect(dialog).toHaveAccessibleName('martes 24 de noviembre')
  expect(within(dialog).getByRole('heading', { name: 'martes 24 de noviembre' })).toBeInTheDocument()
})

test('lists timed tasks first, then the manual order, with finished ones last and muted', () => {
  setup()
  expect(rows().map((el) => el.textContent)).toEqual([
    expect.stringContaining('Con hora'),
    expect.stringContaining('Primera'),
    expect.stringContaining('Segunda'),
    expect.stringContaining('Hecha'),
  ])
  expect(rows()[3]).toHaveClass('done')
  expect(rows()[0]).not.toHaveClass('done')
})

test('rows show time, title and the full note', () => {
  setup()
  const row = rows()[0]
  expect(row).toHaveTextContent('09:30')
  expect(row).toHaveTextContent('Con hora')
  expect(row).toHaveTextContent('Nota completa de la tarea')
})

test('an empty day shows a muted empty state', () => {
  setup({ items: [] })
  expect(rows()).toHaveLength(0)
  expect(screen.getByRole('dialog')).toHaveTextContent('Nada por aquí')
})

test('clicking a row asks to open its popover anchored to the row', async () => {
  const { onOpenTask } = setup()
  await userEvent.click(rows()[1])
  expect(onOpenTask).toHaveBeenCalledWith('m1', rows()[1])
})

test('Esc and the close button call onClose', async () => {
  const { onClose } = setup()
  await userEvent.keyboard('{Escape}')
  expect(onClose).toHaveBeenCalledTimes(1)
  await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
  expect(onClose).toHaveBeenCalledTimes(2)
})

test('Esc does nothing while a layer above is open', async () => {
  const { onClose } = setup({ isTopLayer: false })
  await userEvent.keyboard('{Escape}')
  expect(onClose).not.toHaveBeenCalled()
})

test('a click on the backdrop closes; a click inside the panel does not', async () => {
  const { onClose } = setup()
  await userEvent.click(screen.getByRole('dialog'))
  expect(onClose).not.toHaveBeenCalled()
  await userEvent.click(document.querySelector('.day-backdrop')!)
  expect(onClose).toHaveBeenCalledTimes(1)
})

test('the + button asks to create a task for that day', async () => {
  const { onCreate } = setup()
  await userEvent.click(screen.getByRole('button', { name: 'Nueva tarea' }))
  expect(onCreate).toHaveBeenCalledWith(KEY)
})

test('focus moves into the panel and returns to the opener on unmount', () => {
  const { opener, unmount } = setup()
  expect(screen.getByRole('dialog')).toHaveFocus()
  unmount()
  expect(opener).toHaveFocus()
})

test('focus is not stolen from another control on unmount', () => {
  const { unmount } = setup()
  const other = document.createElement('button')
  other.dataset.testExtra = ''
  document.body.appendChild(other)
  other.focus()
  unmount()
  expect(other).toHaveFocus()
})

test('hostile titles render as text', () => {
  setup({ items: [mk({ id: 'h', title: '<img src=x onerror=alert(1)>', note: '<script>alert(1)</script>' })] })
  expect(document.querySelector('img')).toBeNull()
  expect(document.querySelector('script')).toBeNull()
  expect(screen.getByText('<img src=x onerror=alert(1)>')).toBeInTheDocument()
})

test('grows from the cell by default and only fades under prefers-reduced-motion', () => {
  const { unmount } = setup()
  expect(screen.getByRole('dialog')).toHaveAttribute('data-motion', 'grow')
  unmount()
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce'), media: q }))
  setup()
  expect(screen.getByRole('dialog')).toHaveAttribute('data-motion', 'fade')
})

describe('folder colours and drop targets', () => {
  const WORK = { id: 'work', name: 'Trabajo', color: '#35629a', createdAt: 2 }

  test('a pending row carries its folder colour with AA text; a finished row a stripe of it', () => {
    render(
      <FoldersContext.Provider value={[GENERAL_FOLDER, WORK]}>
        <DayExpanded
          dateKey={KEY}
          items={[mk({ id: 'p', folderId: 'work', order: 0 }), mk({ id: 'd', folderId: 'work', done: true, order: 1 })]}
          originRect={rect}
          onClose={vi.fn()}
          onOpenTask={vi.fn()}
          onCreate={vi.fn()}
        />
      </FoldersContext.Provider>,
    )
    expect(rows()[0]).toHaveStyle({ background: WORK.color, color: textColorOn(WORK.color) })
    expect(rows()[1].style.borderLeft).toContain('rgb(53, 98, 154)')
    expect(rows()[1]).toHaveClass('done')
  })

  test('only pending untimed rows are drop targets (timed and finished ones are not reorderable)', () => {
    setup()
    const ids = rows().map((r) => r.getAttribute('data-drop-id'))
    expect(ids).toEqual([null, 'dayitem:m1', 'dayitem:b1', null])
  })

  test('the list itself is the target for the end of the day', () => {
    setup()
    expect(document.querySelector('.day-list')).toHaveAttribute('data-drop-id', 'panel:day')
  })

  test('the panel is one list: no priority headings', () => {
    setup()
    expect(screen.queryAllByRole('heading', { level: 3 })).toHaveLength(0)
  })
})
