import { memo, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { useThemeColors } from '../theme/ThemeContext'
import { COLOR_VARS, strokeWidthPx, type Tool } from './brush'
import { eraserCursor } from './eraserCursor'
import { strokeToPath, type Size } from './strokePath'
import type { AnnotationAction, BrushColor, BrushWidth, MonthAnnotations, Point, Stroke } from './types'
import { POSTIT_HINT, POSTIT_HINT_ID, PostItNote } from './PostItNote'
import { useDrawing } from './useDrawing'

interface Props {
  annotations: MonthAnnotations
  /** True while annotate mode is on: the layer then takes the pointer and everything below is inert. */
  mode: boolean
  /** Month view: outside annotate mode the post-its can still be moved (the week views' faint layer cannot). */
  movable?: boolean
  tool: Tool
  /** The displayed month: a gesture in progress is dropped when it changes. */
  monthKey?: string
  dispatch: (action: AnnotationAction) => void
  /** Post-it selection (local UI state, owned by the parent so the toolbar's add button can set it). */
  selectedPostIt?: string | null
  onSelectPostIt?: (id: string | null) => void
  /** The post-it whose textarea must take the focus (just created). */
  focusPostIt?: string | null
  onPostItFocused?: () => void
}

const NO_SIZE: Size = { w: 0, h: 0 }

/** The layer fills its positioned parent (the grid area), so its own rect is the normalisation rect. */
function useLayerSize(ref: RefObject<SVGSVGElement | null>): Size {
  const [size, setSize] = useState(NO_SIZE)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => {
      const { width, height } = el.getBoundingClientRect()
      setSize((s) => (s.w === width && s.h === height ? s : { w: width, h: height }))
    }
    measure()
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure)
      return () => window.removeEventListener('resize', measure)
    }
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [ref])
  return size
}

interface InkProps { d: string; color: BrushColor; width: BrushWidth; gridWidth: number }

function Ink({ d, color, width, gridWidth }: InkProps) {
  return (
    <path
      d={d}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={strokeWidthPx(width, gridWidth)}
      style={{ stroke: COLOR_VARS[color] }}
    />
  )
}

const StoredStrokes = memo(function StoredStrokes({ strokes, size }: { strokes: readonly Stroke[]; size: Size }) {
  const paths = useMemo(
    () => strokes.map((s) => ({ id: s.id, d: strokeToPath(s.points, size), color: s.color, width: s.width })),
    [strokes, size],
  )
  return paths.map((p) => <Ink key={p.id} d={p.d} color={p.color} width={p.width} gridWidth={size.w} />)
})

export function AnnotationLayer({
  annotations, mode, movable = false, tool, monthKey, dispatch, selectedPostIt = null, onSelectPostIt, focusPostIt = null, onPostItFocused,
}: Props) {
  const ref = useRef<SVGSVGElement>(null)
  const theme = useThemeColors()
  const size = useLayerSize(ref)
  const { draft, hidden, handlers } = useDrawing({
    mode, tool, strokes: annotations.strokes, size, dispatch, resetKey: monthKey,
  })
  // Strokes the eraser has already touched vanish at once; the dispatch comes on release.
  const visible = useMemo(
    () => (hidden.size === 0 ? annotations.strokes : annotations.strokes.filter((s) => !hidden.has(s.id))),
    [annotations.strokes, hidden],
  )
  const draftPoints: readonly Point[] = draft?.points ?? []

  return (
    <>
    <svg
      ref={ref}
      className="annotation-layer"
      data-testid="annotation-layer"
      data-active={mode}
      data-tool={tool.kind}
      style={mode && tool.kind === 'eraser' ? { cursor: eraserCursor(theme.name) } : undefined}
      viewBox={`0 0 ${size.w} ${size.h}`}
      aria-hidden="true"
      {...handlers}
    >
      <StoredStrokes strokes={visible} size={size} />
      {draft && (
        <Ink d={strokeToPath(draftPoints, size)} color={draft.tool.color} width={draft.tool.width} gridWidth={size.w} />
      )}
    </svg>
    <div className="postit-layer" data-testid="postit-layer">
      <span id={POSTIT_HINT_ID} className="postit-hint">{POSTIT_HINT}</span>
      {annotations.postits.map((p, i) => (
        <PostItNote
          // Keyed by month too: a post-it never survives a month change (its drag is dropped, its text flushed).
          key={`${monthKey ?? ''}|${p.id}`}
          postit={p}
          selected={selectedPostIt === p.id}
          dispatch={dispatch}
          bounds={size}
          onSelect={onSelectPostIt}
          autoFocus={focusPostIt === p.id}
          onFocused={onPostItFocused}
          editable={mode}
          movable={movable}
          flushKey={mode}
          label={`Texto del post-it ${i + 1} de ${annotations.postits.length}`}
          position={{ index: i + 1, total: annotations.postits.length }}
        />
      ))}
    </div>
    </>
  )
}
