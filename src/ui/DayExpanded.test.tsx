import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import type { Item } from '../domain/types'
import { DayExpanded } from './DayExpanded'

const KEY = '2026-11-24'
const mk = (over: Partial<Item> & { id: string }): Item => ({
  title: over.id,
  date: KEY,
  priority: 'medium',
  done: false,
  createdAt: 1,
  ...over,
})

const ITEMS: Item[] = [
  mk({ id: 'b1', title: 'Baja uno', priority: 'low' }),
  mk({ id: 'a-done', title: 'Alta hecha', priority: 'high', done: true }),
  mk({ id: 'a1', title: 'Alta uno', priority: 'high', time: '09:30', note: 'Nota completa de la tarea' }),
  mk({ id: 'm1', title: 'Media uno' }),
]

const rect = new DOMRect(10, 10, 100, 80)

function setup(over: { items?: Item[]; isTopLayer?: boolean } = {}) {
  const opener = document.createElement('div')
  opener.tabIndex = -1
  opener.dataset.testExtra = ''
  document.body.appendChild(opener)
  opener.focus()
  const props = { dispatch: vi.fn(), onClose: vi.fn(), onOpenTask: vi.fn(), onCreate: vi.fn() }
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

const section = (p: string) => document.querySelector<HTMLElement>(`[data-priority="${p}"]`)!
const rows = (p: string) => within(section(p)).queryAllByTestId('day-item')

test('is a dialog named with the Spanish local date', () => {
  setup()
  const dialog = screen.getByRole('dialog')
  expect(dialog).toHaveAccessibleName('martes 24 de noviembre')
  expect(within(dialog).getByRole('heading', { name: 'martes 24 de noviembre' })).toBeInTheDocument()
})

test('groups items by priority with finished ones last and muted', () => {
  setup()
  expect(rows('high').map((el) => el.textContent)).toEqual([
    expect.stringContaining('Alta uno'),
    expect.stringContaining('Alta hecha'),
  ])
  expect(rows('medium')).toHaveLength(1)
  expect(rows('low')).toHaveLength(1)
  expect(rows('high')[1]).toHaveClass('done')
  expect(rows('high')[0]).not.toHaveClass('done')
})

test('rows show time, title and the full note', () => {
  setup()
  const row = rows('high')[0]
  expect(row).toHaveTextContent('09:30')
  expect(row).toHaveTextContent('Alta uno')
  expect(row).toHaveTextContent('Nota completa de la tarea')
})

test('an empty group shows a muted empty state', () => {
  setup({ items: [mk({ id: 'x', priority: 'high' })] })
  expect(rows('low')).toHaveLength(0)
  expect(section('low')).toHaveTextContent('Nada por aquí')
})

test('clicking a row asks to open its popover anchored to the row', async () => {
  const { onOpenTask } = setup()
  await userEvent.click(rows('medium')[0])
  expect(onOpenTask).toHaveBeenCalledWith('m1', rows('medium')[0])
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
