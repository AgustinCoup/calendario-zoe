import { useLayoutEffect, useRef } from 'react'
import { canAnimate } from './StepTrack'
import { VIEW_SWITCH_EASE, VIEW_SWITCH_MS } from './viewMotion'

// Opacity only: a scale would move every cell's box while it plays (measured by tests and by assistive layout reads).
const FROM = { opacity: 0.6 }
const TO = { opacity: 1 }

/**
 * When `view` changes, the new calendar area (the month pager or the week carousel's viewport) fades in. The change itself is applied at once and nothing covers the page, so no input is ever lost. Cancelled by the
 * next switch and on unmount; with animations off, or while a carousel step slides, nothing plays.
 */
export function useViewSwitchMotion(view: string) {
  const previous = useRef(view)
  useLayoutEffect(() => {
    if (previous.current === view) return
    previous.current = view
    if (!canAnimate() || document.querySelector('.pager-track[data-stepping="true"]')) return
    const area = document.querySelector<HTMLElement>('.month-pager, .weeks-wrap')
    if (!area) return
    const animation = area.animate([FROM, TO], { duration: VIEW_SWITCH_MS, easing: VIEW_SWITCH_EASE })
    return () => animation.cancel()
  }, [view])
}
