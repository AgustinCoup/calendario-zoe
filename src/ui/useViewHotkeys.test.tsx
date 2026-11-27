import { fireEvent, render, screen } from '@testing-library/react'
import { useViewHotkeys } from './useViewHotkeys'

function Probe({ onSelect, isEnabled = true }: { onSelect: (v: string) => void; isEnabled?: boolean }) {
  useViewHotkeys(onSelect as never, isEnabled)
  return (
    <div>
      <input aria-label="campo" />
      <button type="button">boton</button>
    </div>
  )
}

describe('useViewHotkeys', () => {
  it.each([
    ['1', 'month'],
    ['2', 'weeks1'],
    ['3', 'weeks2'],
    ['4', 'weeks3'],
  ])('%s selects %s', (key, view) => {
    const onSelect = vi.fn()
    render(<Probe onSelect={onSelect} />)
    fireEvent.keyDown(screen.getByRole('button'), { key })
    expect(onSelect).toHaveBeenCalledWith(view)
  })

  it('ignores a number typed in a text field', () => {
    const onSelect = vi.fn()
    render(<Probe onSelect={onSelect} />)
    fireEvent.keyDown(screen.getByLabelText('campo'), { key: '2' })
    expect(onSelect).not.toHaveBeenCalled()
  })

  it('ignores other keys, modifiers, repeats and the disabled state', () => {
    const onSelect = vi.fn()
    const { rerender } = render(<Probe onSelect={onSelect} />)
    const button = screen.getByRole('button')
    fireEvent.keyDown(button, { key: '5' })
    fireEvent.keyDown(button, { key: '2', ctrlKey: true })
    fireEvent.keyDown(button, { key: '2', altKey: true })
    fireEvent.keyDown(button, { key: '2', repeat: true })
    rerender(<Probe onSelect={onSelect} isEnabled={false} />)
    fireEvent.keyDown(button, { key: '2' })
    expect(onSelect).not.toHaveBeenCalled()
  })
})
