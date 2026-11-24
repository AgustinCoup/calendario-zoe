import { useCallback, useEffect, useState } from 'react'
import { newStrokeId } from './brush'
import { POSTIT_DEFAULT_H, POSTIT_DEFAULT_W } from './postItGeometry'
import type { AnnotationAction, MonthAnnotations, PostIt } from './types'
import { MAX_POSTITS_PER_MONTH } from './validation'

export const POSTIT_LIMIT_REASON = `Límite de ${MAX_POSTITS_PER_MONTH} post-its`
export const POSTIT_LIMIT_NOTE_ID = 'postit-limit-note'

/** Selection (local UI state) and creation of post-its. */
export function usePostIts(annotations: MonthAnnotations, dispatch: (action: AnnotationAction) => void, monthKey: string) {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [focusId, setFocusId] = useState<string | null>(null)
  const canAdd = annotations.postits.length < MAX_POSTITS_PER_MONTH

  const add = useCallback(() => {
    if (!canAdd) return
    const postit: PostIt = {
      id: newStrokeId(),
      x: 0.5 - POSTIT_DEFAULT_W / 2,
      y: 0.5 - POSTIT_DEFAULT_H / 2,
      w: POSTIT_DEFAULT_W,
      h: POSTIT_DEFAULT_H,
      text: '',
      color: 'amber',
    }
    dispatch({ type: 'addPostIt', postit })
    setSelectedId(postit.id)
    setFocusId(postit.id)
  }, [canAdd, dispatch])

  const clearFocus = useCallback(() => setFocusId(null), [])
  const clearSelection = useCallback(() => {
    setSelectedId(null)
    setFocusId(null)
  }, [])

  // No dangling ids: a month change, a delete, an undo or a rejected add leave the id without a post-it.
  useEffect(() => {
    const exists = (id: string | null) => id !== null && annotations.postits.some((p) => p.id === id)
    if (selectedId !== null && !exists(selectedId)) setSelectedId(null)
    if (focusId !== null && !exists(focusId)) setFocusId(null)
  }, [annotations.postits, selectedId, focusId])
  useEffect(clearSelection, [monthKey, clearSelection])

  // A press anywhere outside a post-it clears the selection (controls hide, nothing stays raised).
  useEffect(() => {
    if (selectedId === null) return
    const onDown = (e: PointerEvent) => {
      if (!(e.target instanceof Element) || !e.target.closest('.postit, [data-add-postit]')) setSelectedId(null)
    }
    document.addEventListener('pointerdown', onDown, true)
    return () => document.removeEventListener('pointerdown', onDown, true)
  }, [selectedId])

  return { selectedId, select: setSelectedId, clearSelection, focusId, clearFocus, add, canAdd }
}
