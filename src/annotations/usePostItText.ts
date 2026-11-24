import { useCallback, useEffect, useRef, useState } from 'react'
import type { AnnotationAction, PostIt } from './types'
import { MAX_POSTIT_TEXT, trimText } from './validation'

/** Typing is committed (one history entry) this long after the last keystroke, and on blur. */
export const TEXT_IDLE_MS = 600

interface Options {
  postit: PostIt
  dispatch: (action: AnnotationAction) => void
  /** Pending text is committed whenever this changes (e.g. annotate mode on/off). */
  flushKey?: unknown
}

/**
 * Local draft of the post-it text: keystrokes never reach the history; `flush` commits the draft with one
 * `updatePostIt` (trimmed to the limit). It runs on blur, after the idle delay, on `flushKey` change and on unmount.
 */
export function usePostItText({ postit, dispatch, flushKey }: Options) {
  const [draft, setDraft] = useState<string | null>(null)
  const pending = useRef<string | null>(null)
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
    const trimmed = trimText(text, MAX_POSTIT_TEXT)
    if (trimmed !== current.text) send({ type: 'updatePostIt', id: current.id, patch: { text: trimmed } })
  }, [])

  const change = useCallback((text: string) => {
    pending.current = text
    setDraft(text)
    clearTimeout(timer.current)
    timer.current = setTimeout(flush, TEXT_IDLE_MS)
  }, [flush])

  useEffect(() => flush, [flush]) // unmount
  const isFirst = useRef(true)
  useEffect(() => {
    if (isFirst.current) isFirst.current = false
    else flush()
  }, [flushKey, flush])

  return { text: draft ?? postit.text, change, flush }
}
