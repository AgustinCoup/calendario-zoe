import { fireEvent, render, screen } from '@testing-library/react'
import type { Item } from '../domain/types'
import { linearScale } from '../ui/weeks/elasticScale'
import type { ElasticScale } from '../ui/weeks/elasticScale'
import { TIMELINE_RANGES } from '../ui/weeks/timelineLayout'
import { useResizeBlock } from '../ui/weeks/useResizeBlock'

/** A harness for useResizeBlock: a block (shows the live duration or "idle"), its handle and the status line. */
const DAY = TIMELINE_RANGES.day
export const mk = (o: Partial<Item> = {}): Item => ({
  id: 'a', title: 'A', date: '2026-11-24', folderId: 'general', done: false, createdAt: 1, start: '10:00', durationMin: 60, ...o,
})

export interface ProbeProps {
  item: Item
  onResize: (id: string, d: number) => void
  onParentDown?: () => void
  onParentClick?: () => void
  isDragging?: boolean
  /** The view's drag step: 5 (one week), 15 (two weeks) or 60 (three weeks). */
  stepMin?: number
  onActiveChange?: (isActive: boolean) => void
  /** The row's scale (linear 06-24 by default). */
  scale?: ElasticScale
}

const LINEAR_DAY = linearScale(DAY)

export function Probe({ item, onResize, onParentDown, onParentClick, isDragging = false, stepMin = 15, onActiveChange, scale = LINEAR_DAY }: ProbeProps) {
  const resize = useResizeBlock(item, scale, { onResize, stepMin, onActiveChange })
  return (
    <div className="day-timeline" data-testid="timeline">
      <button data-testid="block" onKeyDown={(e) => resize.handleKey(e, isDragging)} onBlur={resize.cancel} onPointerDown={onParentDown} onClick={onParentClick}>
        {resize.durationMin ?? 'idle'}
        <span data-testid="handle" {...resize.handle} />
      </button>
      <p data-testid="status">{resize.status}</p>
    </div>
  )
}

/** 1080 px for 18 h: one pixel per minute, top at 100. */
export const mockTimeline = () =>
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const isTimeline = this.classList.contains('day-timeline')
    return { top: isTimeline ? 100 : 0, height: isTimeline ? 1080 : 0, left: 0, right: 0, bottom: 0, width: 0, x: 0, y: 0, toJSON: () => ({}) }
  })

export const setupResize = (item = mk(), extra: Partial<ProbeProps> = {}) => {
  const onResize = vi.fn()
  const view = render(<Probe item={item} onResize={onResize} {...extra} />)
  return { onResize, block: screen.getByTestId('block'), rerender: view.rerender }
}
export const pressKey = (el: HTMLElement, key: string) => fireEvent.keyDown(el, { key })
