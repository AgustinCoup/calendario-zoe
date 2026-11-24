import { useCallback, useEffect, useRef, useState } from 'react'
import type { FocusEvent, KeyboardEvent } from 'react'
import { clampPostIt, floorFraction, geometryOf, growPostIt, nudgePostIt, roundGeometry, sameGeometry, type Geometry } from './postItGeometry'
import type { Size } from './strokePath'
import type { PostIt } from './types'

/** A burst of arrow presses is committed (one history entry) this long after the last one, and on blur. */
export const KEY_COMMIT_MS = 300
export const KEY_STEP = 0.01
export const KEY_BIG_STEP = 0.05

const ARROWS: Readonly<Record<string, { x: number; y: number }>> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
}
const MODIFIER_KEYS = new Set(['Shift', 'Alt', 'Control', 'Meta'])

interface Options {
  postit: PostIt
  /** Pixel size of the layer the post-it is normalised against. */
  size: Size
  /** Called ONCE per burst of key presses with the final geometry. */
  onCommit: (geometry: Geometry) => void
  onRemove: () => void
}

/**
 * Keyboard control of the post-it frame: arrows move by 1 % of the layer (Shift 5 %), Alt+arrows resize by the
 * same steps, Delete removes it. Only keys pressed on the frame itself count: inside the text area (or on a button)
 * they keep their own meaning. Each press shows at once (`pending`); the burst is committed as ONE update.
 */
export function usePostItKeys({ postit, size, onCommit, onRemove }: Options) {
  const [pending, setPending] = useState<PostIt | null>(null)
  const pendingRef = useRef<PostIt | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const latest = useRef({ postit, size, onCommit, onRemove })
  latest.current = { postit, size, onCommit, onRemove }

  const drop = useCallback(() => {
    clearTimeout(timer.current)
    pendingRef.current = null
    setPending(null)
  }, [])

  const flush = useCallback(() => {
    const next = pendingRef.current
    if (next === null) return
    drop()
    const { postit: current, size: layer, onCommit: commit } = latest.current
    const origin = roundGeometry(geometryOf(clampPostIt(current, floorFraction(layer))))
    const final = roundGeometry(geometryOf(next))
    if (!sameGeometry(final, origin)) commit(final)
  }, [drop])

  useEffect(() => flush, [flush]) // unmount: nothing typed is lost

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.target !== e.currentTarget) return
    if (e.key === 'Delete') {
      e.preventDefault()
      drop()
      latest.current.onRemove()
      return
    }
    const dir = ARROWS[e.key]
    if (!dir || e.ctrlKey || e.metaKey) {
      // A shortcut like Ctrl+Z must see the burst already committed; a bare modifier press is part of the burst.
      if (!MODIFIER_KEYS.has(e.key)) flush()
      return
    }
    e.preventDefault()
    const step = (e.shiftKey ? KEY_BIG_STEP : KEY_STEP)
    const base = pendingRef.current ?? latest.current.postit
    const moved = e.altKey ? growPostIt(base, dir.x * step, dir.y * step, size) : nudgePostIt(base, dir.x * step, dir.y * step, size)
    const next: PostIt = { ...moved, ...roundGeometry(geometryOf(moved)) }
    pendingRef.current = next
    setPending(next)
    clearTimeout(timer.current)
    timer.current = setTimeout(flush, KEY_COMMIT_MS)
  }

  const onBlur = (e: FocusEvent<HTMLElement>) => {
    if (e.target === e.currentTarget) flush()
  }

  return { pending, onKeyDown, onBlur }
}
