import { render } from '@testing-library/react'
import { useRef } from 'react'
import { applyMotionPref } from '../prefs/motion'
import { noteDropOrigin, notePreviewDrop } from './dropOrigin'
import { FLIP_EASE, FLIP_MS } from './layoutMotion'
import { useFlip } from './useFlip'

/** Each task is drawn one ROW_PX under the previous one: a reorder moves it, as a real list would. */
const ROW_PX = 20

interface FakeAnimation {
  el: HTMLElement
  keyframes: Keyframe[]
  options: KeyframeAnimationOptions
  cancel: ReturnType<typeof vi.fn>
  onfinish: (() => void) | null
  oncancel: (() => void) | null
}

let played: FakeAnimation[] = []

beforeEach(() => {
  played = []
  vi.spyOn(Element.prototype, 'animate').mockImplementation(function (this: Element, keyframes, options) {
    const animation: FakeAnimation = {
      el: this as HTMLElement,
      keyframes: keyframes as Keyframe[],
      options: options as KeyframeAnimationOptions,
      cancel: vi.fn(),
      onfinish: null,
      oncancel: null,
    }
    played.push(animation)
    return animation as unknown as Animation
  })
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const index = this.parentElement ? [...this.parentElement.children].indexOf(this) : 0
    const left = Number(this.dataset.left ?? 0)
    return { left, top: index * ROW_PX, width: 100, height: ROW_PX, right: left + 100, bottom: (index + 1) * ROW_PX } as DOMRect
  })
})

afterEach(async () => {
  vi.restoreAllMocks()
  delete document.documentElement.dataset.motion
  // A drop point lives until the next frame: let it go, so no test sees another's.
  await new Promise((done) => requestAnimationFrame(done))
})

function List({ order, lefts = {}, tick = 0 }: { order: string[]; lefts?: Record<string, number>; tick?: number }) {
  const ref = useRef<HTMLDivElement>(null)
  useFlip(ref, [order])
  return (
    <div ref={ref} data-tick={tick}>
      {order.map((id) => (
        <button key={id} type="button" data-item-id={id} data-left={lefts[id] ?? 0}>
          {id}
        </button>
      ))}
    </div>
  )
}

const movedIds = () => played.map((a) => a.el.dataset.itemId)
const shiftOf = (id: string) => played.find((a) => a.el.dataset.itemId === id)?.keyframes[0].transform

describe('useFlip', () => {
  it('plays one animation per moved task, from where it was drawn to where it is now, and none for the others', () => {
    const view = render(<List order={['a', 'b', 'c']} />)
    expect(played).toHaveLength(0) // nothing on mount
    view.rerender(<List order={['a', 'c', 'b']} />)
    expect(movedIds().sort()).toEqual(['b', 'c'])
    expect(shiftOf('c')).toBe(`translate(0px, ${ROW_PX}px)`) // was one row lower
    expect(shiftOf('b')).toBe(`translate(0px, ${-ROW_PX}px)`)
    expect(played[0].keyframes[1].transform).toBe('none')
    expect(played[0].options).toMatchObject({ duration: FLIP_MS, easing: FLIP_EASE })
  })

  it('does nothing on a render that does not change its dependencies', () => {
    const order = ['a', 'b']
    const view = render(<List order={order} />)
    view.rerender(<List order={order} tick={1} />)
    expect(played).toHaveLength(0)
  })

  it('lets a task that appears without a drop simply appear', () => {
    const view = render(<List order={['a']} />)
    view.rerender(<List order={['a', 'n']} />)
    expect(played).toHaveLength(0)
  })

  it.each([
    ['the in-app switch is off', () => applyMotionPref('off')],
    ['the system asks for less motion', () => vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce'), media: q }))],
  ])('plays nothing when %s: the change is instant', (_name, reduce) => {
    reduce()
    const view = render(<List order={['a', 'b']} />)
    view.rerender(<List order={['b', 'a']} />)
    expect(played).toHaveLength(0)
    vi.unstubAllGlobals()
  })

  it('cancels a running slide before starting the next one of the same task', () => {
    const view = render(<List order={['a', 'b']} />)
    view.rerender(<List order={['b', 'a']} />)
    const first = played.find((a) => a.el.dataset.itemId === 'a') as FakeAnimation
    view.rerender(<List order={['a', 'b']} />)
    expect(first.cancel).toHaveBeenCalled()
  })

  it('cancels every running slide on unmount', () => {
    const view = render(<List order={['a', 'b']} />)
    view.rerender(<List order={['b', 'a']} />)
    expect(played).toHaveLength(2)
    view.unmount()
    for (const animation of played) expect(animation.cancel).toHaveBeenCalled()
  })

  it('does not cancel a slide that already ended on unmount', () => {
    const view = render(<List order={['a', 'b']} />)
    view.rerender(<List order={['b', 'a']} />)
    played.forEach((a) => a.onfinish?.())
    view.unmount()
    for (const animation of played) expect(animation.cancel).not.toHaveBeenCalled()
  })

  describe('a dropped task', () => {
    it('slides from where it was dropped, even when it is new in this list (dropped from elsewhere)', () => {
      const view = render(<List order={['a']} />)
      noteDropOrigin('n', { left: 50, top: 300, width: 80, height: 18 } as DOMRect)
      view.rerender(<List order={['n', 'a']} />)
      expect(shiftOf('n')).toBe('translate(50px, 300px)')
      expect(shiftOf('a')).toBe(`translate(0px, ${-ROW_PX}px)`) // the neighbour it pushed down slides too
    })

    it('slides from the drop point rather than from its old place', () => {
      const view = render(<List order={['a', 'b']} />)
      noteDropOrigin('a', { left: 10, top: 100, width: 80, height: 18 } as DOMRect)
      view.rerender(<List order={['b', 'a']} />)
      expect(shiftOf('a')).toBe(`translate(10px, ${100 - ROW_PX}px)`)
    })

    it('forgets the drop point after the frame of the drop: a later change slides from the old place', async () => {
      const view = render(<List order={['a']} />)
      noteDropOrigin('n', { left: 50, top: 300, width: 80, height: 18 } as DOMRect)
      await new Promise((done) => requestAnimationFrame(() => done(null)))
      view.rerender(<List order={['a', 'n']} />)
      expect(played).toHaveLength(0)
    })

    it('takes the drop point from the drag preview on screen', () => {
      const preview = document.createElement('div')
      preview.dataset.testid = 'drag-preview'
      preview.dataset.left = '70'
      document.body.append(preview)
      const view = render(<List order={['a']} />)
      notePreviewDrop('n')
      view.rerender(<List order={['a', 'n']} />)
      expect(shiftOf('n')).toMatch(/^translate\(70px, /)
      preview.remove()
    })

    it('without a preview on screen (nothing dragged) notes nothing', () => {
      const view = render(<List order={['a']} />)
      notePreviewDrop('n')
      view.rerender(<List order={['a', 'n']} />)
      expect(played).toHaveLength(0)
    })
  })
})
