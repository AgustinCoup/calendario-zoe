import { useEffect, useRef } from 'react'
import { isTextTarget } from '../ui/useCreateHotkey'

interface Options {
  isAnnotating: boolean
  /** A may switch the mode on only when nothing modal is open and no drag is live. */
  canEnter: boolean
  /** A form is open: Esc then belongs to the form and never leaves annotate mode. */
  isFormOpen: boolean
  /** Live answers (not render snapshots): a burst committed by this very key press has not rendered yet. */
  canUndo: () => boolean
  canRedo: () => boolean
  onToggle: () => void
  onExit: () => void
  onUndo: () => void
  onRedo: () => void
}

/** keyCode of a key event owned by an IME; Safari reports isComposing=false on the Esc that cancels one. */
const IME_KEY_CODE = 229
/** An Esc this close after `compositionend` still belongs to the composition (Safari orders them that way). */
export const COMPOSITION_GRACE_MS = 100

const isPlain = (e: KeyboardEvent) => !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey

/**
 * Annotate-mode keys: A toggles, Esc leaves, Ctrl+Z undoes, Ctrl+Shift+Z / Ctrl+Y redo (Cmd on macOS).
 * Nothing fires while typing in a field. The browser default is prevented only when the key was handled.
 */
export function useAnnotateHotkeys(options: Options) {
  const latest = useRef(options)
  latest.current = options
  const compositionEndedAt = useRef(Number.NEGATIVE_INFINITY)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const o = latest.current
      if (e.defaultPrevented || e.isComposing || e.keyCode === IME_KEY_CODE) return
      const key = e.key.toLowerCase()
      if (key === 'escape' && Date.now() - compositionEndedAt.current < COMPOSITION_GRACE_MS) return
      // Esc always leaves the mode, also from a post-it text area (the form is the only exception).
      const isPostItText = e.target instanceof Element && e.target.closest('.postit-text') !== null
      if (isTextTarget(e.target) && !(key === 'escape' && isPostItText)) return
      if (key === 'a' && isPlain(e) && !e.repeat) {
        if (!o.isAnnotating && !o.canEnter) return
        e.preventDefault()
        o.onToggle()
      } else if (key === 'escape' && o.isAnnotating && !o.isFormOpen) {
        e.preventDefault()
        o.onExit()
      } else if (o.isAnnotating && (e.ctrlKey || e.metaKey) && !e.altKey) {
        const wantsRedo = (key === 'z' && e.shiftKey) || (key === 'y' && !e.shiftKey)
        const wantsUndo = key === 'z' && !e.shiftKey
        if (wantsUndo && o.canUndo()) {
          e.preventDefault()
          o.onUndo()
        } else if (wantsRedo && o.canRedo()) {
          e.preventDefault()
          o.onRedo()
        }
      }
    }
    const onCompositionEnd = () => (compositionEndedAt.current = Date.now())
    document.addEventListener('keydown', onKey)
    document.addEventListener('compositionend', onCompositionEnd, true)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('compositionend', onCompositionEnd, true)
    }
  }, [])
}
