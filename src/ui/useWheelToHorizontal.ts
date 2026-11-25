import { useEffect } from 'react'

const PAGE_MODE = 2
/** Fractional scroll positions can stop up to a pixel short of the true end. */
const END_TOLERANCE_PX = 1
const LINE_HEIGHT_PX = 16
/** Pixels per delta unit by WheelEvent.deltaMode (pages are scaled by the strip width). */
const WHEEL_UNIT: Record<number, number> = { 0: 1, 1: LINE_HEIGHT_PX, [PAGE_MODE]: 1 }

/** Turns a vertical wheel into horizontal scrolling, only while the strip overflows. */
export function useWheelToHorizontal(ref: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      const max = el.scrollWidth - el.clientWidth
      if (max <= 0 || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return
      const delta = e.deltaY * (WHEEL_UNIT[e.deltaMode] ?? 1) * (e.deltaMode === PAGE_MODE ? el.clientWidth : 1)
      // At either end the default goes through, so the page can still scroll.
      const atStart = el.scrollLeft <= 0
      const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - END_TOLERANCE_PX
      if ((delta < 0 && atStart) || (delta > 0 && atEnd)) return
      e.preventDefault()
      el.scrollLeft += delta
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [ref])
}
