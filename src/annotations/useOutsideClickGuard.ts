import { useEffect, useRef } from 'react'
import type { RefObject } from 'react'

interface Options {
  /** True while the guarded element is being edited. */
  active: boolean
  /** The press is "inside" when its target is within this element. */
  root: RefObject<HTMLElement | null>
  /** Controls that act on the first click even when they are outside (the text is committed before they do). */
  allowSelector: string
  /** Commits and leaves the editing (e.g. blurs the text). */
  onDismiss: () => void
}

const stop = (e: Event) => {
  e.preventDefault()
  e.stopPropagation()
}

/**
 * While `active`, the first `pointerdown` outside `root` only dismisses the editing: it is consumed in the capture
 * phase (nothing below draws, erases, opens or drags) and so is the `click` that follows. Targets matching
 * `allowSelector` are not consumed: they act at once, after the dismissal. The swallowing of the click lives
 * outside the effect (the dismissal deactivates the guard) and ends with that click, the next press or unmount.
 */
export function useOutsideClickGuard({ active, root, allowSelector, onDismiss }: Options) {
  const latest = useRef({ root, allowSelector, onDismiss })
  latest.current = { root, allowSelector, onDismiss }
  const release = useRef<(() => void) | null>(null)

  useEffect(() => {
    if (!active) return
    const onPointerDown = (e: PointerEvent) => {
      const { root: inside, allowSelector: allowed, onDismiss: dismiss } = latest.current
      const target = e.target instanceof Element ? e.target : null
      if (!target || inside.current?.contains(target)) return
      if (target.closest(allowed)) {
        dismiss()
        return
      }
      stop(e)
      dismiss()
      swallowNextClick()
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    return () => document.removeEventListener('pointerdown', onPointerDown, true)
  }, [active])

  function swallowNextClick() {
    release.current?.()
    const end = () => {
      document.removeEventListener('click', onClick, true)
      document.removeEventListener('pointerdown', end, true)
      release.current = null
    }
    const onClick = (e: Event) => {
      stop(e)
      end()
    }
    document.addEventListener('click', onClick, true)
    document.addEventListener('pointerdown', end, true)
    release.current = end
  }

  useEffect(() => () => release.current?.(), [])
}
