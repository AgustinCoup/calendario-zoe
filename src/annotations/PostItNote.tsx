import { useEffect, useRef } from 'react'
import { fallbackFocusTarget } from '../ui/focusFallback'
import { PostItColors } from './PostItColors'
import { clampPostIt } from './postItGeometry'
import type { Size } from './strokePath'
import type { AnnotationAction, PostIt } from './types'
import { usePostItGesture } from './usePostItGesture'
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
}

const pct = (v: number) => `${v * 100}%`
const ADD_BUTTON = '[data-add-postit]:not(:disabled)'

/** After a delete, focus must not fall to the page: the add button when it exists, else the grid. */
function focusAfterDelete() {
  const target = document.querySelector<HTMLElement>(ADD_BUTTON) ?? fallbackFocusTarget()
  target?.focus()
}

export function PostItNote({ postit, selected, dispatch, bounds, onSelect, autoFocus, onFocused, flushKey }: Props) {
  const area = useRef<HTMLTextAreaElement>(null)
  const { shown, isGesturing, move, resize } = usePostItGesture({
    postit,
    size: bounds,
    onCommit: (geometry) => dispatch({ type: 'updatePostIt', id: postit.id, patch: geometry }),
  })
  const { text, change, flush } = usePostItText({ postit, dispatch, flushKey })
  const geometry = clampPostIt(shown)

  useEffect(() => {
    if (!autoFocus) return
    area.current?.focus()
    onFocused?.()
  }, [autoFocus, onFocused])

  const remove = () => {
    dispatch({ type: 'removePostIt', id: postit.id })
    focusAfterDelete()
  }

  return (
    <div
      className={`postit${selected ? ' is-selected' : ''}${isGesturing ? ' is-gesturing' : ''}`}
      data-testid="postit"
      data-postit-id={postit.id}
      data-color={postit.color}
      style={{ left: pct(geometry.x), top: pct(geometry.y), width: pct(geometry.w), height: pct(geometry.h) }}
      onPointerDownCapture={() => onSelect?.(postit.id)}
      onFocusCapture={() => onSelect?.(postit.id)}
    >
      <div className="postit-handle" title="Arrastrar post-it" aria-hidden="true" {...move} />
      <textarea
        ref={area}
        className="postit-text"
        aria-label="Texto del post-it"
        value={text}
        onChange={(e) => change(e.target.value)}
        onBlur={flush}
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
