import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { MouseEvent, SyntheticEvent } from 'react'
import { fallbackFocusTarget } from '../ui/focusFallback'
import { PostItColors } from './PostItColors'
import { clampPostIt, floorFraction, postItFloorPx, type Geometry } from './postItGeometry'
import type { Size } from './strokePath'
import type { AnnotationAction, PostIt } from './types'
import { usePostItGesture } from './usePostItGesture'
import { usePostItKeys } from './usePostItKeys'
import { useOutsideClickGuard } from './useOutsideClickGuard'
import { usePostItText } from './usePostItText'
import { MAX_POSTIT_TEXT } from './validation'

interface Props {
  postit: PostIt
  /** Annotate mode: the note can be edited, moved, resized, recoloured and deleted. Otherwise it is read-only. */
  editable: boolean
  /** Month view outside annotate mode: the note can only be moved (a press that does not travel does nothing). */
  movable?: boolean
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

/** Controls that act on their first click even while a post-it text is being edited: the top bar and the brush toolbar. */
const CLICK_AWAY_ALLOWED = 'header.topbar, .brush-toolbar'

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

export function PostItNote({ postit, editable, movable = false, selected, dispatch, bounds, onSelect, autoFocus, onFocused, flushKey, label = 'Texto del post-it', position }: Props) {
  const root = useRef<HTMLDivElement>(null)
  const area = useRef<HTMLTextAreaElement>(null)
  const commitGeometry = (geometry: Geometry) => dispatch({ type: 'updatePostIt', id: postit.id, patch: geometry })
  const keysRef = useRef<{ current: () => PostIt | null; flush: () => void } | null>(null)
  const { shown, isGesturing, handlers: gesture } = usePostItGesture({
    postit,
    size: bounds,
    onCommit: commitGeometry,
    moveOnly: !editable && movable,
    // A pending arrow-key move is committed on pointer-down; the drag then continues from it.
    getOrigin: () => keysRef.current?.current() ?? null,
    // A press on the unfocused text that never became a move starts the editing, caret at the end.
    onPress: (target) => {
      if (!target.closest('textarea')) return
      const el = area.current
      el?.focus()
      el?.setSelectionRange(el.value.length, el.value.length)
    },
  })
  const [isEditing, setEditing] = useState(false)
  const [isClipped, setClipped] = useState(false)
  const { text, change, blur, compositionStart, compositionEnd } = usePostItText({ postit, dispatch, flushKey, areaRef: area })
  const keys = usePostItKeys({
    postit,
    size: bounds,
    onCommit: commitGeometry,
    onRemove: () => remove(),
  })
  keysRef.current = keys
  useOutsideClickGuard({
    active: editable && isEditing,
    root,
    allowSelector: CLICK_AWAY_ALLOWED,
    onDismiss: () => area.current?.blur(), // the blur commits the text
  })
  // A note rendered at its pixel floor needs more room than its fractions say: the position leaves it.
  const floor = useMemo(() => floorFraction(bounds, postItFloorPx()), [bounds])
  const geometry = clampPostIt(isGesturing ? shown : (keys.pending ?? shown), floor)

  const { flush: flushKeys } = keys
  useEffect(() => {
    if (editable) return
    // Leaving annotate mode: a pending keyboard move is committed and the text stops being edited.
    flushKeys()
    area.current?.blur()
  }, [editable, flushKeys])

  // Read-only text that does not fit is cut with a fade at the bottom.
  useLayoutEffect(() => {
    const el = area.current
    setClipped(!editable && el !== null && el.scrollHeight > el.clientHeight + 1)
  }, [editable, text, geometry.w, geometry.h, bounds])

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

  const cancelPress = (e: SyntheticEvent) => e.preventDefault()
  // Editable: the gesture handlers cover the whole frame. Read-only: a press does nothing (and does not select),
  // unless the note is movable: then only a press that travels past the threshold moves it.
  const isMovable = !editable && movable
  const frameHandlers = editable
    ? {
        ...gesture,
        onKeyDown: keys.onKeyDown,
        onBlur: keys.onBlur,
        onPointerDownCapture: () => {
          keys.flush()
          onSelect?.(postit.id)
        },
        onFocusCapture: () => onSelect?.(postit.id),
        // The press on an unfocused text is decided by the gesture: no native focus or selection.
        onMouseDown: (e: MouseEvent) => {
          if (e.target instanceof Element && e.target.closest('textarea') !== document.activeElement) cancelPress(e)
        },
      }
    : isMovable
      ? { ...gesture, onMouseDown: cancelPress }
      : { onPointerDown: cancelPress, onMouseDown: cancelPress }

  return (
    <div
      ref={root}
      className={`postit${editable ? ' is-editable' : ''}${isMovable ? ' is-movable' : ''}${selected ? ' is-selected' : ''}${isGesturing ? ' is-gesturing' : ''}`}
      data-testid="postit"
      data-postit-id={postit.id}
      data-color={postit.color}
      role="group"
      tabIndex={editable ? 0 : undefined}
      aria-label={position ? `Post-it ${position.index} de ${position.total}` : 'Post-it'}
      aria-describedby={editable ? POSTIT_HINT_ID : undefined}
      style={{ left: pct(geometry.x), top: pct(geometry.y), width: pct(geometry.w), height: pct(geometry.h) }}
      {...frameHandlers}
    >
      {editable && <div className="postit-handle" title="Arrastrar post-it" aria-hidden="true" />}
      <textarea
        ref={area}
        className="postit-text"
        aria-label={label}
        value={text}
        readOnly={!editable}
        tabIndex={editable ? undefined : -1}
        data-clipped={isClipped}
        onChange={(e) => change(e.target.value, e.target.selectionStart)}
        onCompositionStart={compositionStart}
        onCompositionEnd={compositionEnd}
        onFocus={() => setEditing(true)}
        onBlur={() => {
          setEditing(false)
          blur()
        }}
      />
      {editable && text.length >= MAX_POSTIT_TEXT && (
        <span className="postit-limit" role="status">⚠ {MAX_POSTIT_TEXT} máx.</span>
      )}
      {editable && (
        <div className="postit-controls">
          <PostItColors value={postit.color} onChange={(color) => dispatch({ type: 'updatePostIt', id: postit.id, patch: { color } })} />
          <button type="button" className="postit-delete" aria-label="Borrar post-it" title="Borrar post-it" onClick={remove}>✕</button>
        </div>
      )}
      {editable && <div className="postit-resize" title="Redimensionar" aria-hidden="true" />}
    </div>
  )
}
