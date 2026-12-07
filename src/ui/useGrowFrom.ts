import { useLayoutEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import { animate } from 'motion/mini' // the WAAPI-only build: this hook needs nothing else
import { prefersReducedMotion } from '../prefs/motion'
import { growFromRect } from './growFromRect'
import { EXIT_MS } from './viewMotion'

const GROW_SECONDS = 0.32
const FADE_SECONDS = 0.18
const CONTENT_DELAY = GROW_SECONDS * 0.4
const EASE = [0.2, 0.8, 0.3, 1] as const
const EXIT_SECONDS = EXIT_MS / 1000
const EXIT_EASE = [0.5, 0, 0.8, 0.4] as const

/**
 * Reveals `panel` from the origin rect outwards with a clip-path (no scaling, so text never distorts)
 * while `content` fades in near the end; under prefers-reduced-motion it only fades. Returns the mode.
 * When `isClosing` turns true the reverse plays (the panel shrinks back to the origin and fades out, or only fades),
 * lasting EXIT_MS: the caller unmounts the panel then (usePresence).
 */
export function useGrowFrom(
  panel: RefObject<HTMLElement | null>,
  content: RefObject<HTMLElement | null>,
  origin: DOMRect,
  isClosing = false,
): 'grow' | 'fade' {
  const running = useRef<{ stop: () => void }[]>([])
  const [mode] = useState<'grow' | 'fade'>(() => (prefersReducedMotion() ? 'fade' : 'grow'))

  useLayoutEffect(() => {
    const el = panel.current
    const inner = content.current
    if (!el) return
    const target = el.getBoundingClientRect()
    const canGrow = mode === 'grow' && inner && target.width > 0 && target.height > 0 && origin.width > 0
    if (!canGrow) {
      const fade = animate(el, { opacity: [0, 1] }, { duration: FADE_SECONDS })
      running.current = [fade]
      return () => fade.stop()
    }
    const { from, to } = growFromRect(origin, target)
    // Motion commits the final keyframe as an inline style a frame after the finish, so the clip is
    // cleared on the frame after that, not in `then` (which ran too early and left `inset(0px)` behind).
    const clearClip = () => requestAnimationFrame(() => (el.style.clipPath = ''))
    const reveal = animate(el, { clipPath: [from, to] }, { duration: GROW_SECONDS, ease: EASE })
    reveal.then(clearClip)
    const fadeIn = animate(inner, { opacity: [0, 1] }, { duration: GROW_SECONDS - CONTENT_DELAY, delay: CONTENT_DELAY })
    running.current = [reveal, fadeIn]
    // A clip-path left behind would cut the panel's shadow.
    return () => {
      reveal.stop()
      fadeIn.stop()
      el.style.clipPath = ''
    }
  }, [panel, content, origin, mode])

  useLayoutEffect(() => {
    const el = panel.current
    if (!isClosing || !el) return
    running.current.forEach((a) => a.stop()) // an opening still in flight gives way
    const inner = content.current
    const target = el.getBoundingClientRect()
    const canShrink = mode === 'grow' && inner && target.width > 0 && target.height > 0 && origin.width > 0
    if (!canShrink) {
      const fade = animate(el, { opacity: [1, 0] }, { duration: EXIT_SECONDS })
      return () => {
        fade.stop()
        el.style.opacity = ''
      }
    }
    const { from, to } = growFromRect(origin, target)
    const shrink = animate(el, { clipPath: [to, from] }, { duration: EXIT_SECONDS, ease: EXIT_EASE })
    const fadeOut = animate(inner, { opacity: [1, 0] }, { duration: EXIT_SECONDS })
    return () => {
      shrink.stop()
      fadeOut.stop()
      el.style.clipPath = ''
      inner.style.opacity = ''
    }
  }, [panel, content, origin, mode, isClosing])

  return mode
}
