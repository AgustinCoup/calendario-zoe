const SCROLLERS = '.week-scroll, .allday-strip'
const REST_PX = 1

/**
 * True when the wheel is over a day cell's own scroller (timeline or all-day strip) that can still move in the
 * wheel's direction: the cell scrolls then, and the weeks wait for a gesture that starts at its end.
 */
export function isScrollingInside(e: WheelEvent, boundary: HTMLElement): boolean {
  let node: Element | null = e.target instanceof Element ? e.target : null
  while (node && node !== boundary) {
    if (node instanceof HTMLElement && node.matches(SCROLLERS) && node.scrollHeight > node.clientHeight) {
      const canGoDown = node.scrollTop + node.clientHeight < node.scrollHeight - REST_PX
      const canGoUp = node.scrollTop > 0
      if (e.deltaY > 0 ? canGoDown : canGoUp) return true
    }
    node = node.parentElement
  }
  return false
}
