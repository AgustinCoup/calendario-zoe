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
  /** Accessible name of the text area; several notes need distinct ones. */
  label?: string
}

const pct = (v: number) => `${v * 100}%`
const ADD_BUTTON = '[data-add-postit]:not(:disabled)'

const usable = (el: HTMLElement | null): el is HTMLElement =>
  el !== null && el.isConnected && el.closest('[inert]') === null && !(el as HTMLButtonElement).disabled

/**
 * After a delete focus must not fall to the page. It moves once the deletion is rendered (at the limit the add
 * button only becomes enabled then) to: the add button, a neighbouring post-it text, the toolbar, the grid.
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

export function PostItNote({ postit, selected, dispatch, bounds, onSelect, autoFocus, onFocused, flushKey, label = 'Texto del post-it' }: Props) {
  const root = useRef<HTMLDivElement>(null)
  const area = useRef<HTMLTextAreaElement>(null)
  const { shown, isGesturing, move, resize } = usePostItGesture({
    postit,
    size: bounds,
    onCommit: (geometry) => dispatch({ type: 'updatePostIt', id: postit.id, patch: geometry }),
  })
  const { text, change, blur, compositionStart, compositionEnd } = usePostItText({ postit, dispatch, flushKey })
  const geometry = clampPostIt(shown)

  useEffect(() => {
    if (!autoFocus) return
    area.current?.focus()
    onFocused?.()
  }, [autoFocus, onFocused])

  const remove = () => {
    const next = root.current?.nextElementSibling ?? root.current?.previousElementSibling
    const neighbour = next?.querySelector<HTMLElement>('.postit-text') ?? null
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
      style={{ left: pct(geometry.x), top: pct(geometry.y), width: pct(geometry.w), height: pct(geometry.h) }}
      onPointerDownCapture={() => onSelect?.(postit.id)}
      onFocusCapture={() => onSelect?.(postit.id)}
    >
      <div className="postit-handle" title="Arrastrar post-it" aria-hidden="true" {...move} />
      <textarea
        ref={area}
        className="postit-text"
        aria-label={label}
        value={text}
        onChange={(e) => change(e.target.value)}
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
