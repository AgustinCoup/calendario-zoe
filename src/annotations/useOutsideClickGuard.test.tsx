import { fireEvent, render, screen } from '@testing-library/react'
import { useRef } from 'react'
import { useOutsideClickGuard } from './useOutsideClickGuard'

const ALLOW = '.allowed'

function Harness({ active, onDismiss }: { active: boolean; onDismiss: () => void }) {
  const root = useRef<HTMLDivElement>(null)
  useOutsideClickGuard({ active, root, allowSelector: ALLOW, onDismiss })
  return (
    <>
      <div ref={root} data-testid="inside"><button>dentro</button></div>
      <div data-testid="outside" />
      <button className="allowed">permitido</button>
    </>
  )
}

/** Records what reaches the bubbling phase of the document, i.e. what the guard let through. */
function spy() {
  const seen: string[] = []
  const on = (e: Event) => seen.push(e.type)
  document.addEventListener('pointerdown', on)
  document.addEventListener('click', on)
  return {
    seen,
    stop: () => {
      document.removeEventListener('pointerdown', on)
      document.removeEventListener('click', on)
    },
  }
}

const press = (el: Element) => {
  fireEvent.pointerDown(el)
  fireEvent.pointerUp(el)
  fireEvent.click(el)
}

describe('useOutsideClickGuard', () => {
  it('consumes the first press outside, dismisses once and swallows its click', () => {
    const onDismiss = vi.fn()
    render(<Harness active onDismiss={onDismiss} />)
    const s = spy()
    press(screen.getByTestId('outside'))
    expect(onDismiss).toHaveBeenCalledTimes(1)
    expect(s.seen).toEqual([])
    s.stop()
  })

  it('swallows the click only once: the next press and click go through', () => {
    const onDismiss = vi.fn()
    const { rerender } = render(<Harness active onDismiss={onDismiss} />)
    press(screen.getByTestId('outside'))
    rerender(<Harness active={false} onDismiss={onDismiss} />) // the dismissal blurred the text
    const s = spy()
    press(screen.getByTestId('outside'))
    expect(s.seen).toEqual(['pointerdown', 'click'])
    expect(onDismiss).toHaveBeenCalledTimes(1)
    s.stop()
  })

  it('a press that never produces a click does not swallow a later one', () => {
    const { rerender } = render(<Harness active onDismiss={vi.fn()} />)
    fireEvent.pointerDown(screen.getByTestId('outside')) // released elsewhere: no click
    rerender(<Harness active={false} onDismiss={vi.fn()} />) // the dismissal blurred the text
    const s = spy()
    fireEvent.pointerDown(screen.getByTestId('outside'))
    fireEvent.click(screen.getByTestId('outside'))
    expect(s.seen).toEqual(['pointerdown', 'click'])
    s.stop()
  })

  it('lets a press inside through untouched', () => {
    const onDismiss = vi.fn()
    render(<Harness active onDismiss={onDismiss} />)
    const s = spy()
    press(screen.getByRole('button', { name: 'dentro' }))
    expect(onDismiss).not.toHaveBeenCalled()
    expect(s.seen).toEqual(['pointerdown', 'click'])
    s.stop()
  })

  it('lets an allowed control act at once, after the dismissal', () => {
    const order: string[] = []
    render(<Harness active onDismiss={() => order.push('dismiss')} />)
    const button = screen.getByRole('button', { name: 'permitido' })
    button.addEventListener('click', () => order.push('click'))
    press(button)
    expect(order).toEqual(['dismiss', 'click'])
  })

  it('does nothing while inactive', () => {
    const onDismiss = vi.fn()
    render(<Harness active={false} onDismiss={onDismiss} />)
    const s = spy()
    press(screen.getByTestId('outside'))
    expect(onDismiss).not.toHaveBeenCalled()
    expect(s.seen).toEqual(['pointerdown', 'click'])
    s.stop()
  })

  it('leaves no listener behind after unmount, not even the click swallower', () => {
    const add = vi.spyOn(document, 'addEventListener')
    const remove = vi.spyOn(document, 'removeEventListener')
    const { unmount } = render(<Harness active onDismiss={vi.fn()} />)
    fireEvent.pointerDown(screen.getByTestId('outside')) // arms the click swallower
    unmount()
    const ours = (type: unknown) => type === 'pointerdown' || type === 'click'
    expect(remove.mock.calls.filter(([type]) => ours(type))).toHaveLength(add.mock.calls.filter(([type]) => ours(type)).length)
    add.mockRestore()
    remove.mockRestore()
  })
})
