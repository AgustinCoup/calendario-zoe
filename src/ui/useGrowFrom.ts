import { useLayoutEffect, useState } from 'react'
import type { RefObject } from 'react'
import { animate } from 'motion'

const GROW_SECONDS = 0.32
const FADE_SECONDS = 0.18
const EASE = [0.2, 0.8, 0.3, 1] as const

export const prefersReducedMotion = () =>
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Animates `ref` from the origin rect to its natural (centred) place, or only fades it in
 * under prefers-reduced-motion. Returns which mode was chosen.
 */
export function useGrowFrom(ref: RefObject<HTMLElement | null>, origin: DOMRect): 'grow' | 'fade' {
  const [mode] = useState<'grow' | 'fade'>(() => (prefersReducedMotion() ? 'fade' : 'grow'))

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const target = el.getBoundingClientRect()
    const canGrow = mode === 'grow' && target.width > 0 && target.height > 0 && origin.width > 0
    const controls = canGrow
      ? animate(
          el,
          {
            x: [origin.left + origin.width / 2 - (target.left + target.width / 2), 0],
            y: [origin.top + origin.height / 2 - (target.top + target.height / 2), 0],
            scaleX: [origin.width / target.width, 1],
            scaleY: [origin.height / target.height, 1],
            opacity: [0.4, 1],
          },
          { duration: GROW_SECONDS, ease: EASE },
        )
      : animate(el, { opacity: [0, 1] }, { duration: FADE_SECONDS })
    return () => controls.stop()
  }, [ref, origin, mode])

  return mode
}
