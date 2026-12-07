import { useEffect, useLayoutEffect, useRef } from 'react'
import type { RefObject } from 'react'
import { dropOriginOf } from './dropOrigin'
import { FLIP_EASE, FLIP_MS } from './layoutMotion'
import { canAnimate } from './StepTrack'

/** Smaller shifts are rounding: no slide. */
const MIN_SHIFT_PX = 0.5
const KEY_ATTRIBUTE = 'data-item-id'

type Rects = Map<string, DOMRect>

/** Where each task in `root` is drawn now (a slide still running included). A task drawn twice is left out. */
function measure(root: HTMLElement, selector: string): Rects {
  const rects: Rects = new Map()
  const twice = new Set<string>()
  for (const el of root.querySelectorAll(selector)) {
    const key = el.getAttribute(KEY_ATTRIBUTE)
    if (!key) continue
    if (rects.has(key)) twice.add(key)
    rects.set(key, el.getBoundingClientRect())
  }
  twice.forEach((key) => rects.delete(key))
  return rects
}

const sameDeps = (a: readonly unknown[], b: readonly unknown[]) => a.length === b.length && a.every((value, i) => Object.is(value, b[i]))

/**
 * Spec tanda 3 §9.3 (FLIP): when `deps` change, every task in `container` that moved slides from where it was drawn
 * to its new place, and a task just dropped slides from the drop point (`dropOrigin`), even when it is new here.
 * "First" is measured while rendering the change (the old DOM is still there), "last" right after the commit, and
 * the inverse shift is played back to zero (Web Animations, FLIP_MS). A task whose `top` transitions in CSS has
 * not moved yet at that point: it gets no shift of its own, the transition carries it. Nothing with animations off
 * (switch or system); running slides are cancelled on unmount. A new task without a drop simply appears.
 */
export function useFlip(container: RefObject<HTMLElement | null>, deps: readonly unknown[], selector = `[${KEY_ATTRIBUTE}]`): void {
  const committed = useRef<readonly unknown[] | null>(null)
  const first = useRef<Rects | null>(null)
  const running = useRef(new Map<Element, Animation>())

  // Read during render, before the commit moves anything.
  if (committed.current !== null && !sameDeps(committed.current, deps) && container.current && canAnimate()) {
    first.current = measure(container.current, selector)
  }

  useLayoutEffect(() => {
    const before = first.current
    first.current = null
    committed.current = deps
    const root = container.current
    if (!root || !canAnimate()) return
    for (const el of root.querySelectorAll<HTMLElement>(selector)) {
      const key = el.getAttribute(KEY_ATTRIBUTE)
      const from = key ? (dropOriginOf(key) ?? before?.get(key)) : undefined
      if (!from) continue
      running.current.get(el)?.cancel()
      const to = el.getBoundingClientRect()
      const [dx, dy] = [from.left - to.left, from.top - to.top]
      if (Math.abs(dx) < MIN_SHIFT_PX && Math.abs(dy) < MIN_SHIFT_PX) continue
      const slide = el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: FLIP_MS, easing: FLIP_EASE })
      running.current.set(el, slide)
      const forget = () => {
        if (running.current.get(el) === slide) running.current.delete(el)
      }
      slide.onfinish = forget
      slide.oncancel = forget
    }
    // The caller's dependencies decide when tasks may have moved.
  }, deps)

  useEffect(() => {
    const slides = running.current
    return () => {
      slides.forEach((slide) => slide.cancel())
      slides.clear()
    }
  }, [])
}
