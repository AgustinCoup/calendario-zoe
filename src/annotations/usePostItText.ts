import { useCallback, useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import type { AnnotationAction, PostIt } from './types'
import { onPageLeave } from './pageLeave'
import { MAX_POSTIT_TEXT, trimText } from './validation'

/** Typing is committed (one history entry) this long after the last keystroke, and on blur. */
export const TEXT_IDLE_MS = 600

interface Options {
  postit: PostIt
  dispatch: (action: AnnotationAction) => void
  /** Pending text is committed whenever this changes (e.g. annotate mode on/off). */
  flushKey?: unknown
  /** The text area, to put the caret back where the paste ended when the limit trimmed the text. */
  areaRef?: RefObject<HTMLTextAreaElement | null>
}

/**
 * Local draft of the post-it text: keystrokes never reach the history; `flush` commits the draft with one
 * `updatePostIt`. It runs on blur, after the idle delay (never while an IME composition is open: it commits
 * once at `compositionend`), on `flushKey` change and on unmount. Text longer than the limit is trimmed at once
 * (surrogate-safe), so a paste shows its final 500 characters immediately.
 */
export function usePostItText({ postit, dispatch, flushKey, areaRef }: Options) {
  const [draft, setDraft] = useState<string | null>(null)
  const pending = useRef<string | null>(null)
  const isComposing = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const latest = useRef({ postit, dispatch })
  latest.current = { postit, dispatch }

  const flush = useCallback(() => {
    clearTimeout(timer.current)
    const text = pending.current
    if (text === null) return
    pending.current = null
    setDraft(null)
    const { postit: current, dispatch: send } = latest.current
    if (text !== current.text) send({ type: 'updatePostIt', id: current.id, patch: { text } })
  }, [])

  const change = useCallback((value: string, caret: number | null = null) => {
    const text = trimText(value, MAX_POSTIT_TEXT)
    if (text !== value && caret !== null) {
      // React rewrites the trimmed value and the browser drops the caret at the end: once that is done, put it
      // back where the paste ended (clamped to the trimmed text) so typing goes on from there.
      const at = Math.min(caret, text.length)
      queueMicrotask(() => areaRef?.current?.setSelectionRange(at, at))
    }
    pending.current = text
    setDraft(text)
    clearTimeout(timer.current)
    // Mid-composition the text is provisional: wait for compositionend (or blur).
    if (!isComposing.current) timer.current = setTimeout(flush, TEXT_IDLE_MS)
  }, [flush, areaRef])

  const compositionStart = useCallback(() => {
    isComposing.current = true
    clearTimeout(timer.current)
  }, [])
  const compositionEnd = useCallback(() => {
    isComposing.current = false
    flush()
  }, [flush])
  const blur = useCallback(() => {
    isComposing.current = false
    flush()
  }, [flush])

  useEffect(() => onPageLeave(flush), [flush]) // closing the tab commits the draft too
  useEffect(() => flush, [flush]) // unmount
  const isFirst = useRef(true)
  useEffect(() => {
    if (isFirst.current) isFirst.current = false
    else flush()
  }, [flushKey, flush])

  return { text: draft ?? postit.text, change, blur, compositionStart, compositionEnd }
}
