import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import type { Item } from '../domain/types'
import { contrastRatio } from './heatColors'
import { GENERAL_FOLDER } from '../domain/folders'
import { textColorOn } from './folderColors'
import { FoldersContext } from './FoldersContext'
import { resolveColor, tokens } from '../test-utils/tokens'
import { popoverPosition, TaskPopover } from './TaskPopover'
import { burstEmbers } from './embers'

vi.mock('./embers', () => ({ burstEmbers: vi.fn() }))

const item: Item = {
  id: 'a',
  title: 'Pintar el cartel',
  note: 'Comprar pintura roja y dos pinceles finos',
  date: '2026-11-24',
  start: '09:30',
  folderId: 'general',
  done: false,
  createdAt: 1,
}

function setup(over: Partial<Item> = {}) {
  const anchor = document.createElement('button')
  document.body.appendChild(anchor)
  anchor.focus()
  const props = { dispatch: vi.fn(), onClose: vi.fn(), onEdit: vi.fn() }
  const utils = render(<TaskPopover item={{ ...item, ...over }} anchor={anchor} {...props} />)
  return { anchor, ...props, ...utils }
}

afterEach(() => {
  vi.clearAllMocks()
  document.body.innerHTML = ''
})

test('shows title, start, folder and the full note', () => {
  setup()
  const dialog = screen.getByRole('dialog')
  expect(dialog).toHaveTextContent('Pintar el cartel')
  expect(dialog).toHaveTextContent('09:30')
  expect(dialog).toHaveTextContent('General')
  expect(dialog).toHaveTextContent('Comprar pintura roja y dos pinceles finos')
})

test('"Dar por cumplida" dispatches toggleDone and bursts embers', async () => {
  const burst = vi.mocked(burstEmbers)
  const { dispatch } = setup()
  await userEvent.click(screen.getByRole('button', { name: 'Dar por cumplida' }))
  expect(dispatch).toHaveBeenCalledWith({ type: 'toggleDone', id: 'a' })
  expect(burst).toHaveBeenCalledTimes(1)
})

test('a finished task shows "Deshacer" and does not burst embers', async () => {
  const burst = vi.mocked(burstEmbers)
  const { dispatch } = setup({ done: true })
  expect(screen.queryByRole('button', { name: 'Dar por cumplida' })).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Deshacer' }))
  expect(dispatch).toHaveBeenCalledWith({ type: 'toggleDone', id: 'a' })
  expect(burst).not.toHaveBeenCalled()
})

test('Esc and an outside click close; a click inside does not', async () => {
  const { onClose } = setup()
  await userEvent.click(screen.getByRole('dialog'))
  expect(onClose).not.toHaveBeenCalled()
  await userEvent.click(document.body)
  expect(onClose).toHaveBeenCalledTimes(1)
  await userEvent.keyboard('{Escape}')
  expect(onClose).toHaveBeenCalledTimes(2)
})

test('"Borrar" asks for confirmation before dispatching remove', async () => {
  const { dispatch } = setup()
  await userEvent.click(screen.getByRole('button', { name: 'Borrar' }))
  expect(dispatch).not.toHaveBeenCalled()
  await userEvent.click(screen.getByRole('button', { name: 'Sí, borrar' }))
  expect(dispatch).toHaveBeenCalledWith({ type: 'remove', id: 'a' })
})

test('"Editar" calls onEdit with the item', async () => {
  const { onEdit } = setup()
  await userEvent.click(screen.getByRole('button', { name: 'Editar' }))
  expect(onEdit).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' }))
})

test('moves focus into the popover and back to the anchor on unmount', () => {
  const { anchor, unmount } = setup()
  expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true)
  unmount()
  expect(document.activeElement).toBe(anchor)
})

test('the folder tag shows the folder name in its colour with AA text', () => {
  const work = { id: 'work', name: 'Trabajo', color: '#35629a', createdAt: 2 }
  const anchor = document.createElement('button')
  document.body.appendChild(anchor)
  render(
    <FoldersContext.Provider value={[GENERAL_FOLDER, work]}>
      <TaskPopover item={{ ...item, folderId: 'work' }} anchor={anchor} dispatch={vi.fn()} onClose={vi.fn()} onEdit={vi.fn()} />
    </FoldersContext.Provider>,
  )
  const tag = screen.getByText('Trabajo')
  expect(tag).toHaveStyle({ background: work.color, color: textColorOn(work.color) })
  expect(contrastRatio(resolveColor(textColorOn(work.color)), work.color)).toBeGreaterThanOrEqual(4.5)
})

test('shows the start with its duration, and just the start when there is none', () => {
  setup({ durationMin: 90 })
  expect(screen.getByTestId('pop-time')).toHaveTextContent('09:30 – 11:00 (1 h 30 min)')
})

test('a start without duration shows only the start', () => {
  setup()
  expect(screen.getByTestId('pop-time')).toHaveTextContent(/^09:30$/)
})

test('an untimed task shows no time line', () => {
  setup({ start: undefined })
  expect(screen.queryByTestId('pop-time')).toBeNull()
})

describe('popoverPosition', () => {
  const popover = { w: 300, h: 200 }
  const viewport = { w: 1000, h: 800 }
  const rect = (left: number, top: number, w = 100, h = 30) =>
    ({ left, top, right: left + w, bottom: top + h, width: w, height: h }) as DOMRect

  test('goes 8 px below the anchor when it fits', () => {
    expect(popoverPosition(rect(100, 100), popover, viewport)).toEqual({ left: 100, top: 138 })
  })

  test('flips above (8 px gap) when there is no room below', () => {
    expect(popoverPosition(rect(100, 700), popover, viewport)).toEqual({ left: 100, top: 492 })
  })

  test('clamps horizontally inside the viewport with an 8 px margin', () => {
    expect(popoverPosition(rect(950, 100), popover, viewport).left).toBe(692)
    expect(popoverPosition(rect(-40, 100), popover, viewport).left).toBe(8)
  })

  test('when it fits neither above nor below, stays below and clamps to the bottom margin', () => {
    const small = { w: 1000, h: 300 }
    expect(popoverPosition(rect(100, 100), popover, small).top).toBe(92)
  })
})

describe('closing behavior', () => {
  test('a click on the anchor does not close', async () => {
    const { anchor, onClose } = setup()
    await userEvent.click(anchor)
    expect(onClose).not.toHaveBeenCalled()
  })

  test('listeners are removed after unmount', async () => {
    const { onClose, unmount } = setup()
    unmount()
    await userEvent.click(document.body)
    await userEvent.keyboard('{Escape}')
    expect(onClose).not.toHaveBeenCalled()
  })

  test('onClose is called after finish, undo and delete', async () => {
    const a = setup()
    await userEvent.click(screen.getByRole('button', { name: 'Dar por cumplida' }))
    expect(a.onClose).toHaveBeenCalledTimes(1)
    a.unmount()
    const b = setup({ done: true })
    await userEvent.click(screen.getByRole('button', { name: 'Deshacer' }))
    expect(b.onClose).toHaveBeenCalledTimes(1)
    b.unmount()
    const c = setup()
    await userEvent.click(screen.getByRole('button', { name: 'Borrar' }))
    await userEvent.click(screen.getByRole('button', { name: 'Sí, borrar' }))
    expect(c.onClose).toHaveBeenCalledTimes(1)
  })

  test('repositions on window resize', () => {
    const { anchor } = setup()
    const dialog = screen.getByRole('dialog')
    const before = dialog.style.left
    vi.spyOn(anchor, 'getBoundingClientRect').mockReturnValue({
      left: 300, top: 50, right: 400, bottom: 80, width: 100, height: 30,
    } as DOMRect)
    fireEvent(window, new Event('resize'))
    expect(dialog.style.left).toBe('300px')
    expect(dialog.style.left).not.toBe(before)
  })

  test('closes itself when its anchor is removed from the document', () => {
    const { anchor, onClose, rerender } = setup()
    anchor.remove()
    rerender(<TaskPopover item={{ ...item }} anchor={anchor} dispatch={vi.fn()} onClose={onClose} onEdit={vi.fn()} />)
    expect(onClose).toHaveBeenCalled()
  })
})

test('action button colors reach AA contrast', () => {
  // The label colors (--on-ok, --on-hi) over their fills (--ok, --hi), all theme.css tokens used by base.css.
  expect(contrastRatio(tokens['on-ok'], tokens.ok)).toBeGreaterThanOrEqual(4.5)
  expect(contrastRatio(tokens['on-hi'], tokens.hi)).toBeGreaterThanOrEqual(4.5)
})

test('closing by pressing outside never steals focus from another focused control', () => {
  const other = document.createElement('button')
  document.body.appendChild(other)
  const { anchor, unmount } = setup()
  other.focus() // focus moved out of the popover before the press lands
  fireEvent.mouseDown(other)
  unmount()
  expect(other).toHaveFocus()
  expect(anchor).not.toHaveFocus()
})

test('unmounting with focus still inside the popover returns it to the anchor', () => {
  const { anchor, unmount } = setup()
  expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true)
  unmount()
  expect(anchor).toHaveFocus()
})

describe('the task date under the title', () => {
  test('names the date in Spanish', () => {
    setup()
    expect(screen.getByTestId('pop-date')).toHaveTextContent('martes 24 de noviembre de 2026')
  })

  test('says "Sin fecha" for a task in the tray', () => {
    setup({ date: null })
    expect(screen.getByTestId('pop-date')).toHaveTextContent('Sin fecha')
  })

  test('sits between the title and the meta line', () => {
    setup()
    const order = Array.from(screen.getByRole('dialog').children).map((el) => el.className)
    expect(order.indexOf('pop-title')).toBeLessThan(order.indexOf('pop-date'))
    expect(order.indexOf('pop-date')).toBeLessThan(order.indexOf('pop-meta'))
  })
})

describe('the delete confirmation', () => {
  test('shows a visible Cancelar next to "Sí, borrar", and Cancelar goes back without deleting', async () => {
    const { dispatch, onClose } = setup()
    expect(screen.queryByRole('button', { name: 'Cancelar' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Borrar' }))
    expect(screen.getByRole('button', { name: 'Sí, borrar' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('button', { name: 'Cancelar' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Borrar' })).toHaveFocus()
    expect(dispatch).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
  })

  test('Esc still closes the balloon', async () => {
    const { onClose } = setup()
    await userEvent.click(screen.getByRole('button', { name: 'Borrar' }))
    await userEvent.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalled()
  })
})
