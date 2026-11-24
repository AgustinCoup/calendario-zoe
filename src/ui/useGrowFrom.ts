import { useLayoutEffect, useState } from 'react'
import type { RefObject } from 'react'
import { animate } from 'motion'
import { growFromRect } from './growFromRect'

const GROW_SECONDS = 0.32
const FADE_SECONDS = 0.18
const CONTENT_DELAY = GROW_SECONDS * 0.4
const EASE = [0.2, 0.8, 0.3, 1] as const

export const prefersReducedMotion = () =>
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Reveals `panel` from the origin rect outwards with a clip-path (no scaling, so text never distorts)
 * while `content` fades in near the end; under prefers-reduced-motion it only fades. Returns the mode.
 */
export function useGrowFrom(
  panel: RefObject<HTMLElement | null>,
  content: RefObject<HTMLElement | null>,
  origin: DOMRect,
): 'grow' | 'fade' {
  const [mode] = useState<'grow' | 'fade'>(() => (prefersReducedMotion() ? 'fade' : 'grow'))

  useLayoutEffect(() => {
    const el = panel.current
    const inner = content.current
    if (!el) return
    const target = el.getBoundingClientRect()
    const canGrow = mode === 'grow' && inner && target.width > 0 && target.height > 0 && origin.width > 0
    if (!canGrow) {
      const fade = animate(el, { opacity: [0, 1] }, { duration: FADE_SECONDS })
      return () => fade.stop()
    }
    const { from, to } = growFromRect(origin, target)
    // Motion commits the final keyframe as an inline style a frame after the finish, so the clip is
    // cleared on the frame after that, not in `then` (which ran too early and left `inset(0px)` behind).
    const clearClip = () => requestAnimationFrame(() => (el.style.clipPath = ''))
    const reveal = animate(el, { clipPath: [from, to] }, { duration: GROW_SECONDS, ease: EASE, onComplete: clearClip })
    const fadeIn = animate(inner, { opacity: [0, 1] }, { duration: GROW_SECONDS - CONTENT_DELAY, delay: CONTENT_DELAY })
    // A clip-path left behind would cut the panel's shadow.
    return () => {
      reveal.stop()
      fadeIn.stop()
      el.style.clipPath = ''
    }
  }, [panel, content, origin, mode])

  return mode
}
