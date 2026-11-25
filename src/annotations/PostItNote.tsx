import { useEffect, useMemo, useRef } from 'react'
import { fallbackFocusTarget } from '../ui/focusFallback'
import { PostItColors } from './PostItColors'
import { clampPostIt, floorFraction, postItFloorPx, type Geometry } from './postItGeometry'
import type { Size } from './strokePath'
import type { AnnotationAction, PostIt } from './types'
import { usePostItGesture } from './usePostItGesture'
import { usePostItKeys } from './usePostItKeys'
import { usePostItText } from './usePostItText'
import { MAX_POSTIT_TEXT } from './validation'

interface Props {
  postit: PostIt
  selected: boolean
  dispatch: (action: AnnotationAction) => void
  /** Pixel size of the layer the post-it is normalised against. */
  bounds: Size
  onSelect?: (id: string) => void
  /** True once, right after the post-it was created: its textarea takes the focus. */
  autoFocus?: boolean
  onFocused?: () => void
  /** Pending text is committed when this changes (annotate mode on/off). */
  flushKey?: unknown
  /** Accessible name of the text area; several notes need distinct ones. */
  label?: string
  /** Place among the notes of the month, for the frame's name ("Post-it 2 de 5"). */
  position?: { index: number; total: number }
}

/** The frame's keyboard help, read after its name (`aria-describedby`); rendered once by the layer. */
export const POSTIT_HINT_ID = 'postit-keys-hint'
export const POSTIT_HINT =
  'Flechas para mover, Mayús+flechas para mover más, Alt+flechas o corchetes para redimensionar, Mayús para redimensionar más, Supr para borrar'

const pct = (v: number) => `${v * 100}%`
const ADD_BUTTON = '[data-add-postit]:not(:disabled)'

const usable = (el: HTMLElement | null): el is HTMLElement =>
  el !== null && el.isConnected && el.closest('[inert]') === null && !(el as HTMLButtonElement).disabled

/**
 * After a delete focus must not fall to the page. It moves once the deletion is rendered (at the limit the add
 * button only becomes enabled then) to: the add button, a neighbouring post-it (its frame), the toolbar, the grid.
 */
function focusAfterDelete(neighbour: HTMLElement | null) {
  queueMicrotask(() => {
    const candidates = [
      document.querySelector<HTMLElement>(ADD_BUTTON),
      neighbour,
      document.querySelector<HTMLElement>('.brush-toolbar'),
      fallbackFocusTarget(),
    ]
    candidates.find(usable)?.focus()
  })
}

export function PostItNote({ postit, selected, dispatch, bounds, onSelect, autoFocus, onFocused, flushKey, label = 'Texto del post-it', position }: Props) {
  const root = useRef<HTMLDivElement>(null)
  const area = useRef<HTMLTextAreaElement>(null)
  const commitGeometry = (geometry: Geometry) => dispatch({ type: 'updatePostIt', id: postit.id, patch: geometry })
  const keysRef = useRef<{ current: () => PostIt | null; flush: () => void } | null>(null)
  const { shown, isGesturing, move, resize } = usePostItGesture({
    postit,
    size: bounds,
    onCommit: commitGeometry,
    // A pending arrow-key move is committed on pointer-down; the drag then continues from it.
    getOrigin: () => keysRef.current?.current() ?? null,
  })
  const { text, change, blur, compositionStart, compositionEnd } = usePostItText({ postit, dispatch, flushKey, areaRef: area })
  const keys = usePostItKeys({
    postit,
    size: bounds,
    onCommit: commitGeometry,
    onRemove: () => remove(),
  })
  keysRef.current = keys
  // A note rendered at its pixel floor needs more room than its fractions say: the position leaves it.
  const floor = useMemo(() => floorFraction(bounds, postItFloorPx()), [bounds])
  const geometry = clampPostIt(isGesturing ? shown : (keys.pending ?? shown), floor)

  useEffect(() => {
    if (!autoFocus) return
    area.current?.focus()
    onFocused?.()
  }, [autoFocus, onFocused])

  const remove = () => {
    // The neighbour's FRAME, not its text: a key still held down must not go on editing someone else's text.
    // Only a real post-it frame counts: the layer also holds the hint span, which cannot take the focus.
    const sibling = root.current?.nextElementSibling ?? root.current?.previousElementSibling ?? null
    const neighbour = sibling?.matches('.postit') ? (sibling as HTMLElement) : null
    dispatch({ type: 'removePostIt', id: postit.id })
    focusAfterDelete(neighbour)
  }

  return (
    <div
      ref={root}
      className={`postit${selected ? ' is-selected' : ''}${isGesturing ? ' is-gesturing' : ''}`}
      data-testid="postit"
      data-postit-id={postit.id}
      data-color={postit.color}
      role="group"
      tabIndex={0}
      aria-label={position ? `Post-it ${position.index} de ${position.total}` : 'Post-it'}
      aria-describedby={POSTIT_HINT_ID}
      onKeyDown={keys.onKeyDown}
      onBlur={keys.onBlur}
      style={{ left: pct(geometry.x), top: pct(geometry.y), width: pct(geometry.w), height: pct(geometry.h) }}
      onPointerDownCapture={() => {
        keys.flush()
        onSelect?.(postit.id)
      }}
      onFocusCapture={() => onSelect?.(postit.id)}
    >
      <div className="postit-handle" title="Arrastrar post-it" aria-hidden="true" {...move} />
      <textarea
        ref={area}
        className="postit-text"
        aria-label={label}
        value={text}
        onChange={(e) => change(e.target.value, e.target.selectionStart)}
        onCompositionStart={compositionStart}
        onCompositionEnd={compositionEnd}
        onBlur={blur}
      />
      {text.length >= MAX_POSTIT_TEXT && (
        <span className="postit-limit" role="status">⚠ {MAX_POSTIT_TEXT} máx.</span>
      )}
      <div className="postit-controls">
        <PostItColors value={postit.color} onChange={(color) => dispatch({ type: 'updatePostIt', id: postit.id, patch: { color } })} />
        <button type="button" className="postit-delete" aria-label="Borrar post-it" title="Borrar post-it" onClick={remove}>✕</button>
      </div>
      <div className="postit-resize" title="Redimensionar" aria-hidden="true" {...resize} />
    </div>
  )
}
