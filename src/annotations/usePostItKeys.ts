import { useCallback, useEffect, useRef, useState } from 'react'
import type { FocusEvent, KeyboardEvent } from 'react'
import { clampPostIt, floorFraction, geometryOf, growPostIt, nudgePostIt, roundGeometry, sameGeometry, type Geometry } from './postItGeometry'
import type { Size } from './strokePath'
import { onPageLeave } from './pageLeave'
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
const DELETE_KEYS = new Set(['Delete', 'Backspace'])
/** `[` and `]` shrink and grow: an alternative to Alt+arrows (Alt+Left/Right is browser back, Alt+Shift switches layout). */
const BRACKETS: Readonly<Record<string, number>> = { '[': -1, '{': -1, BracketLeft: -1, ']': 1, '}': 1, BracketRight: 1 }
const hasModifier = (e: KeyboardEvent<HTMLElement>) => e.ctrlKey || e.metaKey || e.altKey || e.shiftKey
/** AltGr reports Ctrl+Alt: on many layouts the brackets need it. */
const isAltGr = (e: KeyboardEvent<HTMLElement>) => e.ctrlKey && e.altKey && !e.metaKey

interface Options {
  postit: PostIt
  /** Pixel size of the layer the post-it is normalised against. */
  size: Size
  /** Called ONCE per burst of key presses with the final geometry. */
  onCommit: (geometry: Geometry) => void
  onRemove: () => void
}

/**
 * Keyboard control of the post-it frame: arrows move by 1 % of the layer (Shift 5 %), Alt+arrows or `[` / `]`
 * resize by the same steps, a plain single Delete or Backspace removes it. Only keys pressed on the frame itself count: inside the text area (or on a button)
 * they keep their own meaning. Each press shows at once (`pending`); the burst is committed as ONE update.
 */
export function usePostItKeys({ postit, size, onCommit, onRemove }: Options) {
  const [pending, setPending] = useState<PostIt | null>(null)
  const pendingRef = useRef<PostIt | null>(null)
  /** The move just committed, until the post-it prop reflects it (a pointer gesture in the same event needs it). */
  const flushed = useRef<PostIt | null>(null)
  useEffect(() => {
    flushed.current = null
  }, [postit])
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
    if (sameGeometry(final, origin)) return
    flushed.current = next
    commit(final)
  }, [drop])

  useEffect(() => flush, [flush]) // unmount: nothing typed is lost
  // Closing the tab: the burst is committed before the page goes away.
  useEffect(() => onPageLeave(flush), [flush])

  /** Shows `moved` at once and commits it (with whatever follows in the burst) after the idle delay. */
  const schedule = (moved: PostIt) => {
    const next: PostIt = { ...moved, ...roundGeometry(geometryOf(moved)) }
    pendingRef.current = next
    setPending(next)
    clearTimeout(timer.current)
    timer.current = setTimeout(flush, KEY_COMMIT_MS)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.target !== e.currentTarget) return
    if (DELETE_KEYS.has(e.key)) {
      e.preventDefault()
      // Only a plain, single press: a held key (auto-repeat) would go on to erase the text of the note that gets
      // the focus after this one is gone, and a modified Delete/Backspace is some other shortcut.
      if (e.repeat || hasModifier(e)) return
      drop()
      latest.current.onRemove()
      return
    }
    const bracket = BRACKETS[e.key] ?? BRACKETS[e.code]
    if (bracket !== undefined && !e.metaKey && (!e.ctrlKey || isAltGr(e))) {
      e.preventDefault()
      const grow = bracket * (e.shiftKey ? KEY_BIG_STEP : KEY_STEP)
      schedule(growPostIt(pendingRef.current ?? latest.current.postit, grow, grow, size))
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
    schedule(e.altKey ? growPostIt(base, dir.x * step, dir.y * step, size) : nudgePostIt(base, dir.x * step, dir.y * step, size))
  }

  const onBlur = (e: FocusEvent<HTMLElement>) => {
    if (e.target === e.currentTarget) flush()
  }

  /** The geometry a pointer gesture must start from: the pending keyboard move, if any. */
  const current = () => pendingRef.current ?? flushed.current

  return { pending, onKeyDown, onBlur, flush, current }
}
