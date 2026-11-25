import { render, screen } from '@testing-library/react'
import { DndShell } from '../dnd/DndShell'
import type { Item } from '../domain/types'
import { DONE_STRIPE_EDGE } from './priorityPalette'
import { readStyle } from '../test-utils/cssSource'
import { TASK_COLORS } from './priorityPalette'
import { TaskBlock } from './TaskBlock'

const makeItem = (over: Partial<Item> = {}): Item => ({
  id: 'a',
  title: 'Tarea',
  date: '2026-11-24',
  folderId: 'general',
  done: false,
  createdAt: 1,
  ...over,
})

const renderBlock = (item: Item) =>
  render(
    <DndShell items={[item]} dispatch={vi.fn()}>
      <TaskBlock item={item} onOpen={vi.fn()} />
    </DndShell>,
  )

describe('finished task stripe', () => {
  it('applies the ink edge through --done-edge, and only to finished tasks', () => {
    const { unmount } = renderBlock(makeItem({ done: true }))
    expect(screen.getByTestId('task-block').style.getPropertyValue('--done-edge')).toBe(DONE_STRIPE_EDGE)
    unmount()
    renderBlock(makeItem())
    expect(screen.getByTestId('task-block').style.getPropertyValue('--done-edge')).toBe('')
  })

  it('does not set an inline box-shadow, so the focus band can win', () => {
    renderBlock(makeItem({ done: true }))
    expect(screen.getByTestId('task-block').style.boxShadow).toBe('')
  })

  it('draws the edge in base.css and composes it with the brass focus band in focus.css', () => {
    expect(readStyle('base.css')).toMatch(/\.task\.done\s*\{\s*box-shadow:\s*var\(--done-edge\)/)
    expect(readStyle('focus.css')).toMatch(
      /\.task\.done:focus-visible\s*\{[^}]*box-shadow:\s*var\(--done-edge\),\s*inset 0 0 0 4px var\(--brass2\)/,
    )
  })
})

describe('tab stops', () => {
  it('is focusable by script and click but not a tab stop unless its cell is the grid stop', () => {
    renderBlock(makeItem())
    const block = screen.getByTestId('task-block')
    expect(block).toHaveAttribute('tabindex', '-1')
    block.focus()
    expect(block).toHaveFocus()
  })

  it('is a tab stop in the tab-stop cell', () => {
    const item = makeItem()
    render(<DndShell items={[item]} dispatch={vi.fn()}><TaskBlock item={item} onOpen={vi.fn()} isTabStop /></DndShell>)
    expect(screen.getByTestId('task-block')).toHaveAttribute('tabindex', '0')
  })

  it('carries only background and color inline (no stray label)', () => {
    renderBlock(makeItem())
    expect(screen.getByTestId('task-block').getAttribute('style')).not.toMatch(/label/i)
    expect(Object.keys(TASK_COLORS).sort()).toEqual(['background', 'color'])
  })
})
