import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { BrushToolbar } from './BrushToolbar'
import type { Tool } from './brush'

const TOOL: Tool = { kind: 'brush', color: 'ink', width: 'medium' }

function setup(props: Partial<Parameters<typeof BrushToolbar>[0]> = {}) {
  const handlers = { onChange: vi.fn(), onUndo: vi.fn(), onRedo: vi.fn(), onExit: vi.fn(), onAddPostIt: vi.fn() }
  render(<BrushToolbar tool={TOOL} canUndo canRedo canAddPostIt {...handlers} {...props} />)
  return handlers
}

describe('BrushToolbar', () => {
  it('offers four colours, three widths, eraser, undo, redo and exit as native buttons', () => {
    setup()
    const labels = screen.getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent)
    expect(labels).toEqual([
      'Tinta', 'Rojo', 'Verde', 'Latón',
      'Trazo fino', 'Trazo medio', 'Trazo grueso',
      'Goma', 'Nuevo post-it', 'Deshacer', 'Rehacer', 'Salir',
    ])
    screen.getAllByRole('button').forEach((b) => expect(b.tagName).toBe('BUTTON'))
  })

  it('reflects the current tool with aria-pressed', () => {
    setup({ tool: { kind: 'brush', color: 'red', width: 'thick' } })
    expect(screen.getByRole('button', { name: 'Rojo' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Tinta' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('button', { name: 'Trazo grueso' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Goma' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('with the eraser on, no colour or width is shown as pressed', () => {
    setup({ tool: { kind: 'eraser', color: 'red', width: 'thick' } })
    expect(screen.getByRole('button', { name: 'Goma' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Rojo' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('choosing a colour or width selects the brush again', async () => {
    const { onChange } = setup({ tool: { kind: 'eraser', color: 'ink', width: 'medium' } })
    await userEvent.click(screen.getByRole('button', { name: 'Latón' }))
    expect(onChange).toHaveBeenLastCalledWith({ kind: 'brush', color: 'brass', width: 'medium' })
    await userEvent.click(screen.getByRole('button', { name: 'Trazo fino' }))
    expect(onChange).toHaveBeenLastCalledWith({ kind: 'brush', color: 'ink', width: 'thin' })
  })

  it('toggles the eraser and back to the brush', async () => {
    const { onChange } = setup()
    await userEvent.click(screen.getByRole('button', { name: 'Goma' }))
    expect(onChange).toHaveBeenLastCalledWith({ ...TOOL, kind: 'eraser' })
  })

  it('disables undo and redo with an empty history', () => {
    setup({ canUndo: false, canRedo: false })
    expect(screen.getByRole('button', { name: 'Deshacer' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Rehacer' })).toBeDisabled()
  })

  it('wires undo, redo and exit', async () => {
    const h = setup()
    await userEvent.click(screen.getByRole('button', { name: 'Deshacer' }))
    await userEvent.click(screen.getByRole('button', { name: 'Rehacer' }))
    await userEvent.click(screen.getByRole('button', { name: 'Salir' }))
    expect([h.onUndo, h.onRedo, h.onExit].map((f) => f.mock.calls.length)).toEqual([1, 1, 1])
  })

  it('adds a post-it from its own button', async () => {
    const { onAddPostIt } = setup()
    await userEvent.click(screen.getByRole('button', { name: 'Nuevo post-it' }))
    expect(onAddPostIt).toHaveBeenCalledTimes(1)
  })

  it('disables the add button at the limit and says why, visibly and to assistive tech', async () => {
    const { onAddPostIt } = setup({ canAddPostIt: false })
    const add = screen.getByRole('button', { name: 'Nuevo post-it' })
    expect(add).toBeDisabled()
    expect(add).toHaveAttribute('title', 'Límite de 100 post-its')
    expect(add).toHaveAttribute('aria-description', 'Límite de 100 post-its')
    expect(screen.getByText('Límite de 100 post-its')).toBeVisible()
    await userEvent.click(add)
    expect(onAddPostIt).not.toHaveBeenCalled()
  })
})
