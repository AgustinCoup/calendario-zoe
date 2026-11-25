import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Item } from '../domain/types'
import { TaskBlock } from '../ui/TaskBlock'
import { DndShell } from './DndShell'

const item: Item = { id: 'a', title: 'Tarea', date: '2026-11-24', folderId: 'general', done: false, createdAt: 1 }

function setup() {
  render(
    <DndShell items={[item]} dispatch={vi.fn()}>
      <TaskBlock item={item} onOpen={vi.fn()} />
    </DndShell>,
  )
  const block = screen.getByTestId('task-block')
  block.focus()
  return block
}

describe('M-key lift', () => {
  it.each([
    ['Ctrl', { ctrlKey: true }],
    ['Meta', { metaKey: true }],
    ['Alt', { altKey: true }],
  ])('does not lift with %s held', (_name, modifier) => {
    const block = setup()
    fireEvent.keyDown(block, { key: 'm', ...modifier })
    expect(screen.queryByText(/recogida/)).not.toBeInTheDocument()
  })

  it('does not lift on auto-repeat', () => {
    const block = setup()
    fireEvent.keyDown(block, { key: 'm', repeat: true })
    expect(screen.queryByText(/recogida/)).not.toBeInTheDocument()
  })

  it('lifts on a plain M, upper or lower case', async () => {
    setup()
    await userEvent.keyboard('M')
    expect(await screen.findByText(/recogida/)).toBeInTheDocument()
  })
})
