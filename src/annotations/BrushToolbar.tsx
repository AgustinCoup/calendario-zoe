import { useEffect, useRef } from 'react'
import { COLOR_LABELS, COLOR_VARS, WIDTH_LABELS, type Tool } from './brush'
import type { FocusEvent, RefObject } from 'react'
import { POSTIT_LIMIT_NOTE_ID, POSTIT_LIMIT_REASON } from './usePostIts'
import { BRUSH_COLORS, BRUSH_WIDTHS } from './types'

interface Props {
  tool: Tool
  onChange: (tool: Tool) => void
  canUndo: boolean
  canRedo: boolean
  onUndo: () => void
  onRedo: () => void
  onExit: () => void
  onAddPostIt: () => void
  /** False at the per-month limit: the add button is disabled and says why. */
  canAddPostIt: boolean
}

/** When the focused control becomes disabled (undo/redo emptied), focus goes to the next enabled one. */
function useKeepFocusInside(toolbar: RefObject<HTMLDivElement | null>, deps: readonly boolean[]) {
  const lastFocused = useRef<HTMLButtonElement | null>(null)
  useEffect(() => {
    const root = toolbar.current
    const last = lastFocused.current
    if (!root || !last || !last.disabled) return
    if (document.activeElement !== document.body && document.activeElement !== last) return
    const buttons = [...root.querySelectorAll<HTMLButtonElement>('button')]
    const at = buttons.indexOf(last)
    const next = [...buttons.slice(at + 1), ...buttons.slice(0, at).reverse()].find((b) => !b.disabled)
    if (next) next.focus()
    else root.focus()
  }, deps) // eslint-disable-line react-hooks/exhaustive-deps
  return (e: FocusEvent<HTMLDivElement>) => {
    if (e.target instanceof HTMLButtonElement) lastFocused.current = e.target
  }
}

const WIDTH_BAR_PX = { thin: 1, medium: 2, thick: 4 } as const

/** Discrete strip that takes the free area of the top bar while annotate mode is on. */
export function BrushToolbar({ tool, onChange, canUndo, canRedo, onUndo, onRedo, onExit, onAddPostIt, canAddPostIt }: Props) {
  const isBrush = tool.kind === 'brush'
  const root = useRef<HTMLDivElement>(null)
  const onFocusCapture = useKeepFocusInside(root, [canUndo, canRedo])
  return (
    <div ref={root} tabIndex={-1} onFocusCapture={onFocusCapture} className="brush-toolbar" role="toolbar" aria-label="Herramientas de anotación">
      {BRUSH_COLORS.map((color) => (
        <button
          key={color}
          type="button"
          aria-label={COLOR_LABELS[color]}
          aria-pressed={isBrush && tool.color === color}
          onClick={() => onChange({ ...tool, kind: 'brush', color })}
        >
          <span className="swatch" style={{ background: COLOR_VARS[color] }} />
        </button>
      ))}
      <span className="brush-sep" aria-hidden="true" />
      {BRUSH_WIDTHS.map((width) => (
        <button
          key={width}
          type="button"
          aria-label={WIDTH_LABELS[width]}
          aria-pressed={isBrush && tool.width === width}
          onClick={() => onChange({ ...tool, kind: 'brush', width })}
        >
          <span className="width-bar" style={{ height: WIDTH_BAR_PX[width] }} />
        </button>
      ))}
      <span className="brush-sep" aria-hidden="true" />
      <button
        type="button"
        aria-label="Goma"
        title="Goma: borra el trazo completo"
        aria-pressed={!isBrush}
        onClick={() => onChange({ ...tool, kind: isBrush ? 'eraser' : 'brush' })}
      >
        ⌫
      </button>
      <button
        type="button"
        data-add-postit
        aria-label="Nuevo post-it"
        title={canAddPostIt ? 'Nuevo post-it' : POSTIT_LIMIT_REASON}
        aria-describedby={canAddPostIt ? undefined : POSTIT_LIMIT_NOTE_ID}
        disabled={!canAddPostIt}
        onClick={onAddPostIt}
      >
        ▤
      </button>
      {!canAddPostIt && <span id={POSTIT_LIMIT_NOTE_ID} className="postit-limit-note">{POSTIT_LIMIT_REASON}</span>}
      <span className="brush-sep" aria-hidden="true" />
      <button type="button" aria-label="Deshacer" disabled={!canUndo} onClick={onUndo}>↶</button>
      <button type="button" aria-label="Rehacer" disabled={!canRedo} onClick={onRedo}>↷</button>
      <button type="button" className="brush-exit" onClick={onExit}>Salir</button>
    </div>
  )
}
