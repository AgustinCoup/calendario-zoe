import { fireEvent, render, screen } from '@testing-library/react'
import { makePostIt } from './fixtures'
import { POSTIT_DRAG_THRESHOLD_PX, usePostItGesture } from './usePostItGesture'

const SIZE = { w: 1000, h: 500 }
const POSTIT = makePostIt('p1', { x: 0.2, y: 0.3, w: 0.2, h: 0.2 })
const ptr = (x: number, y: number, extra: object = {}) => ({
  clientX: x, clientY: y, pointerId: 1, button: 0, buttons: 1, pointerType: 'mouse', isPrimary: true, ...extra,
})

function Harness({ onCommit, onPress, moveOnly }: { onCommit: (g: unknown) => void; onPress: (t: Element) => void; moveOnly?: boolean }) {
  const { handlers, shown } = usePostItGesture({ postit: POSTIT, size: SIZE, onCommit, onPress, moveOnly })
  return (
    <div data-testid="frame" data-x={shown.x} {...handlers}>
      <p data-testid="padding">relleno</p>
      <textarea data-testid="text" aria-label="t" />
      <button>b</button>
      <i className="postit-resize" data-testid="grip" />
    </div>
  )
}

function setup(moveOnly?: boolean) {
  const onCommit = vi.fn()
  const onPress = vi.fn()
  render(<Harness onCommit={onCommit} onPress={onPress} moveOnly={moveOnly} />)
  return { onCommit, onPress, frame: screen.getByTestId('frame') }
}

describe('drag threshold', () => {
  it('is 4 px', () => expect(POSTIT_DRAG_THRESHOLD_PX).toBe(4))

  it('a release below the threshold is a click: nothing committed, onPress with the target', () => {
    const { onCommit, onPress } = setup()
    const text = screen.getByTestId('text')
    fireEvent.pointerDown(text, ptr(100, 100))
    fireEvent.pointerMove(text, ptr(102, 102))
    fireEvent.pointerUp(text, ptr(102, 102))
    expect(onCommit).not.toHaveBeenCalled()
    expect(onPress).toHaveBeenCalledWith(text)
  })

  it('from the threshold on it moves by the whole pointer delta, with one commit', () => {
    const { onCommit, onPress, frame } = setup()
    const pad = screen.getByTestId('padding')
    fireEvent.pointerDown(pad, ptr(100, 100))
    fireEvent.pointerMove(pad, ptr(102, 100))
    expect(frame).toHaveAttribute('data-x', '0.2')
    fireEvent.pointerMove(pad, ptr(200, 100))
    expect(Number(frame.getAttribute('data-x'))).toBeCloseTo(0.3, 5)
    fireEvent.pointerUp(pad, ptr(200, 100))
    expect(onCommit).toHaveBeenCalledTimes(1)
    expect(onCommit).toHaveBeenCalledWith(expect.objectContaining({ x: 0.3, y: 0.3 }))
    expect(onPress).not.toHaveBeenCalled()
  })

  it('a pointerup far away with no move event in between still counts as a move', () => {
    const { onCommit } = setup()
    fireEvent.pointerDown(screen.getByTestId('padding'), ptr(0, 0))
    fireEvent.pointerUp(screen.getByTestId('padding'), ptr(100, 0))
    expect(onCommit).toHaveBeenCalledTimes(1)
  })

  it('a cancel below the threshold presses nothing', () => {
    const { onCommit, onPress } = setup()
    fireEvent.pointerDown(screen.getByTestId('padding'), ptr(0, 0))
    fireEvent.pointerCancel(screen.getByTestId('padding'), ptr(0, 0))
    expect(onCommit).not.toHaveBeenCalled()
    expect(onPress).not.toHaveBeenCalled()
  })
})

describe('what starts a gesture', () => {
  it('starts nothing on a button', () => {
    const { onCommit } = setup()
    const button = screen.getByRole('button')
    expect(fireEvent.pointerDown(button, ptr(0, 0))).toBe(true) // not prevented: native behaviour stays
    fireEvent.pointerUp(button, ptr(300, 0))
    expect(onCommit).not.toHaveBeenCalled()
  })

  it('starts nothing on the text that already has the focus (native selection)', () => {
    const { onCommit } = setup()
    const text = screen.getByTestId('text')
    text.focus()
    expect(fireEvent.pointerDown(text, ptr(0, 0))).toBe(true)
    fireEvent.pointerMove(text, ptr(300, 0))
    fireEvent.pointerUp(text, ptr(300, 0))
    expect(onCommit).not.toHaveBeenCalled()
  })

  it('holds back the native press on the unfocused text (no focus, no selection)', () => {
    setup()
    expect(fireEvent.pointerDown(screen.getByTestId('text'), ptr(0, 0))).toBe(false)
  })

  it('resizes from the corner at once, with no threshold', () => {
    const { onCommit } = setup()
    const grip = screen.getByTestId('grip')
    fireEvent.pointerDown(grip, ptr(0, 0))
    fireEvent.pointerUp(grip, ptr(2, 0))
    expect(onCommit).toHaveBeenCalledWith(expect.objectContaining({ w: 0.202 }))
  })
})

describe('moveOnly', () => {
  it('the resize corner is a move candidate: no commit below the threshold, a move above it', () => {
    const { onCommit } = setup(true)
    const grip = screen.getByTestId('grip')
    fireEvent.pointerDown(grip, ptr(0, 0))
    fireEvent.pointerUp(grip, ptr(2, 0))
    expect(onCommit).not.toHaveBeenCalled()
    fireEvent.pointerDown(grip, ptr(0, 0))
    fireEvent.pointerUp(grip, ptr(100, 0))
    expect(onCommit).toHaveBeenCalledWith(expect.objectContaining({ x: 0.3, w: 0.2 }))
  })

  it('a text press moves even when the text has the focus, and never calls onPress', () => {
    const { onCommit, onPress } = setup(true)
    const text = screen.getByTestId('text')
    text.focus()
    expect(fireEvent.pointerDown(text, ptr(0, 0))).toBe(false)
    fireEvent.pointerUp(text, ptr(100, 0))
    expect(onCommit).toHaveBeenCalledTimes(1)
    fireEvent.pointerDown(text, ptr(0, 0))
    fireEvent.pointerUp(text, ptr(1, 0))
    expect(onPress).not.toHaveBeenCalled()
  })
})
