import { useLayoutEffect, useState, type RefObject } from 'react'

const ITEM_MIN_HEIGHT = 24
const MORE_BUTTON_HEIGHT = 16
const FULL_NOTES_CLASS = 'full-notes'

/** How many of `itemCount` items fit in `height` px, keeping room for the "+N más" button. */
export function countThatFit(height: number, itemCount: number): number {
  if (height <= 0) return itemCount // no layout (e.g. jsdom): show everything
  if (itemCount * ITEM_MIN_HEIGHT <= height) return itemCount
  return Math.max(1, Math.floor((height - MORE_BUTTON_HEIGHT) / ITEM_MIN_HEIGHT))
}

/**
 * Measures the element with a ResizeObserver. Also toggles the `full-notes` class on it
 * when every note can be shown in full without overflowing (spare vertical room).
 */
export function useFitCount(ref: RefObject<HTMLElement | null>, itemCount: number): number {
  const [fit, setFit] = useState(itemCount)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const measure = () => {
      el.classList.add(FULL_NOTES_CLASS)
      if (el.scrollHeight > el.clientHeight + 1) el.classList.remove(FULL_NOTES_CLASS)
      setFit(countThatFit(el.clientHeight, itemCount))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [ref, itemCount])

  return Math.min(fit, itemCount)
}
