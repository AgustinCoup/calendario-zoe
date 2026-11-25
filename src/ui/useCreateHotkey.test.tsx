import { fireEvent, render, screen } from '@testing-library/react'
import { useCreateHotkey } from './useCreateHotkey'

function Probe({ onPress, isEnabled = true }: { onPress: () => void; isEnabled?: boolean }) {
  useCreateHotkey(onPress, isEnabled)
  return (
    <div>
      <input aria-label="campo" />
      <div aria-label="editable" contentEditable suppressContentEditableWarning />
      <button type="button">boton</button>
    </div>
  )
}

describe('useCreateHotkey', () => {
  it('fires on a bare n from a non-text target', () => {
    const onPress = vi.fn()
    render(<Probe onPress={onPress} />)
    fireEvent.keyDown(screen.getByRole('button'), { key: 'n' })
    expect(onPress).toHaveBeenCalledTimes(1)
  })

  it('ignores n typed in an input', () => {
    const onPress = vi.fn()
    render(<Probe onPress={onPress} />)
    fireEvent.keyDown(screen.getByLabelText('campo'), { key: 'n' })
    expect(onPress).not.toHaveBeenCalled()
  })

  it('ignores n typed in a contenteditable element', () => {
    const onPress = vi.fn()
    render(<Probe onPress={onPress} />)
    const editable = screen.getByLabelText('editable')
    // jsdom does not implement isContentEditable; the attribute check covers it.
    fireEvent.keyDown(editable, { key: 'n' })
    expect(onPress).not.toHaveBeenCalled()
  })

  it('ignores the key events an IME owns (keyCode 229, isComposing false as Safari reports them)', () => {
    const onPress = vi.fn()
    render(<Probe onPress={onPress} />)
    fireEvent.keyDown(screen.getByRole('button'), { key: 'n', keyCode: 229 })
    expect(onPress).not.toHaveBeenCalled()
  })

  it('ignores IME composition and modifier keys', () => {
    const onPress = vi.fn()
    render(<Probe onPress={onPress} />)
    const button = screen.getByRole('button')
    fireEvent.keyDown(button, { key: 'n', isComposing: true })
    fireEvent.keyDown(button, { key: 'n', metaKey: true })
    fireEvent.keyDown(button, { key: 'n', altKey: true })
    expect(onPress).not.toHaveBeenCalled()
  })

  it('does nothing while disabled', () => {
    const onPress = vi.fn()
    render(<Probe onPress={onPress} isEnabled={false} />)
    fireEvent.keyDown(screen.getByRole('button'), { key: 'n' })
    expect(onPress).not.toHaveBeenCalled()
  })
})
