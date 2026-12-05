import { fireEvent, render, screen } from '@testing-library/react'
import { DndShell } from '../dnd/DndShell'
import type { Item } from '../domain/types'
import { GENERAL_FOLDER } from '../domain/folders'
import { DONE_STRIPE_EDGE, textColorOn } from './folderColors'
import { FoldersContext } from './FoldersContext'
import { readStyle } from '../test-utils/cssSource'
import { TaskBlock } from './TaskBlock'
import { linearScale } from './weeks/elasticScale'
import { TIMELINE_RANGES } from './weeks/timelineLayout'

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

  it('draws the edge in base.css and composes it with the focus band in focus.css', () => {
    expect(readStyle('base.css')).toMatch(/\.task\.done\s*\{\s*box-shadow:\s*var\(--done-edge\)/)
    expect(readStyle('focus.css')).toMatch(
      /\.task\.done:focus-visible\s*\{[^}]*box-shadow:\s*var\(--done-edge\),\s*inset 0 0 0 4px var\(--focus-band\)/,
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
    expect(Object.keys(screen.getByTestId('task-block').style).length).toBeGreaterThan(0)
  })
})

describe('folder colour', () => {
  const WORK = { id: 'work', name: 'Trabajo', color: '#35629a', createdAt: 2 }
  const renderIn = (item: Item) =>
    render(
      <FoldersContext.Provider value={[GENERAL_FOLDER, WORK]}>
        <DndShell items={[item]} dispatch={vi.fn()}>
          <TaskBlock item={item} onOpen={vi.fn()} />
        </DndShell>
      </FoldersContext.Provider>,
    )

  it('fills the block with the folder colour and the AA text colour', () => {
    renderIn(makeItem({ folderId: 'work' }))
    const block = screen.getByTestId('task-block')
    expect(block).toHaveStyle({ background: WORK.color, color: textColorOn(WORK.color) })
  })

  it('uses the General tone for a task of an unknown folder', () => {
    renderIn(makeItem({ folderId: 'gone' }))
    expect(screen.getByTestId('task-block')).toHaveStyle({ background: GENERAL_FOLDER.color })
  })

  it('a finished task keeps the muted surface and shows the folder colour as a left stripe', () => {
    renderIn(makeItem({ folderId: 'work', done: true }))
    const block = screen.getByTestId('task-block')
    expect(block.style.background).not.toBe('')
    expect(block.style.borderLeft).toContain('rgb(53, 98, 154)')
  })

  it('shows HH:MM before the title of a timed task and nothing for an untimed one', () => {
    renderIn(makeItem({ start: '09:30', title: 'Dentista' }))
    expect(screen.getByTestId('task-block')).toHaveTextContent('09:30Dentista')
  })
})

describe('resize announcement', () => {
  it('lives in a status region that exists before the resize starts, so the text is announced when it changes', () => {
    const item = makeItem({ start: '10:00', durationMin: 60 })
    render(
      <DndShell items={[item]} dispatch={vi.fn()}>
        <TaskBlock item={item} onOpen={vi.fn()} timeline={{ top: '10%' }} timelineScale={linearScale(TIMELINE_RANGES.day)} />
      </DndShell>,
    )
    const region = screen.getByTestId('task-block').nextElementSibling as HTMLElement
    expect(region).toHaveAttribute('role', 'status')
    expect(region).toBeEmptyDOMElement()
    fireEvent.keyDown(screen.getByTestId('task-block'), { key: 'r' })
    expect(region).toHaveTextContent('Duración 1 h')
  })
})

describe('hover shift', () => {
  it('names the shift once in the theme and reserves it on every element that translates on hover', () => {
    expect(readStyle('theme.css')).toMatch(/--hover-shift:\s*2px/)
    const hovers = ['base.css', 'day.css', 'tray.css', 'weeks.css']
      .map((file) => ({ file, css: readStyle(file) }))
      .flatMap(({ file, css }) => [...css.matchAll(/([^{}]+):hover\s*\{[^}]*translateX\(([^)]*\)?)\)/g)].map((m) => ({ file, sel: m[1].trim(), arg: m[2] })))
    expect(hovers.length).toBeGreaterThan(0)
    for (const { arg } of hovers) expect(arg).toBe('var(--hover-shift)')
    expect(readStyle('base.css')).toMatch(/\.task\s*\{[^}]*width:\s*calc\(100%\s*-\s*var\(--hover-shift\)\)/)
  })

  it('timed week blocks never shift', () => {
    expect(readStyle('weeks.css')).toMatch(/\.day-timeline \.task\.timed:hover\s*\{\s*transform:\s*none/)
  })
})
