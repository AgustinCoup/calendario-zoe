import { useLayoutEffect, useState } from 'react'
import type { RefObject } from 'react'

/**
 * The rendered height (px) of the element in `ref`, kept current with a ResizeObserver. Read before the first paint
 * (a layout effect), so what depends on it does not jump once measured. 0 until measured, without layout (jsdom) or
 * without ResizeObserver. The element must live as long as the caller (it is read once, on mount).
 */
export function useElementHeight(ref: RefObject<HTMLElement | null>): number {
  const [height, setHeight] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const read = () => setHeight(el.getBoundingClientRect().height)
    read()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(read)
    observer.observe(el)
    return () => observer.disconnect()
  }, [ref])
  return height
}
