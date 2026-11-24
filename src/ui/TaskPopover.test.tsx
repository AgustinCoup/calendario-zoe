import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import type { Item } from '../domain/types'
import { contrastRatio } from './heatColors'
import { PRIORITY_TAG, popoverPosition, TaskPopover } from './TaskPopover'
import { burstEmbers } from './embers'

vi.mock('./embers', () => ({ burstEmbers: vi.fn() }))

const item: Item = {
  id: 'a',
  title: 'Pintar el cartel',
  note: 'Comprar pintura roja y dos pinceles finos',
  date: '2026-11-24',
  time: '09:30',
  priority: 'high',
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

test('shows title, time, priority and the full note', () => {
  setup()
  const dialog = screen.getByRole('dialog')
  expect(dialog).toHaveTextContent('Pintar el cartel')
  expect(dialog).toHaveTextContent('09:30')
  expect(dialog).toHaveTextContent('Alta')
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

test('every priority tag reaches AA contrast', () => {
  for (const { background, color } of Object.values(PRIORITY_TAG)) {
    expect(contrastRatio(color, background)).toBeGreaterThanOrEqual(4.5)
  }
})

describe('popoverPosition', () => {
  const popover = { w: 300, h: 200 }
  const viewport = { w: 1000, h: 800 }
  const rect = (left: number, top: number, w = 100, h = 30) =>
    ({ left, top, right: left + w, bottom: top + h, width: w, height: h }) as DOMRect

  test('goes below the anchor when it fits', () => {
    const pos = popoverPosition(rect(100, 100), popover, viewport)
    expect(pos.top).toBeGreaterThan(130)
    expect(pos.left).toBe(100)
  })

  test('flips above when there is no room below', () => {
    const pos = popoverPosition(rect(100, 700), popover, viewport)
    expect(pos.top + popover.h).toBeLessThanOrEqual(700)
  })

  test('clamps horizontally inside the viewport', () => {
    expect(popoverPosition(rect(950, 100), popover, viewport).left + popover.w).toBeLessThanOrEqual(1000)
    expect(popoverPosition(rect(-40, 100), popover, viewport).left).toBeGreaterThanOrEqual(0)
  })
})
