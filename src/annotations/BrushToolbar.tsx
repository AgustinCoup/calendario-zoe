import { COLOR_LABELS, COLOR_VARS, WIDTH_LABELS, type Tool } from './brush'
import { BRUSH_COLORS, BRUSH_WIDTHS } from './types'

interface Props {
  tool: Tool
  onChange: (tool: Tool) => void
  canUndo: boolean
  canRedo: boolean
  onUndo: () => void
  onRedo: () => void
  onExit: () => void
}

const WIDTH_BAR_PX = { thin: 1, medium: 2, thick: 4 } as const

/** Discrete strip that takes the free area of the top bar while annotate mode is on. */
export function BrushToolbar({ tool, onChange, canUndo, canRedo, onUndo, onRedo, onExit }: Props) {
  const isBrush = tool.kind === 'brush'
  return (
    <div className="brush-toolbar" role="toolbar" aria-label="Herramientas de anotación">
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
      <button type="button" aria-label="Deshacer" disabled={!canUndo} onClick={onUndo}>↶</button>
      <button type="button" aria-label="Rehacer" disabled={!canRedo} onClick={onRedo}>↷</button>
      <button type="button" className="brush-exit" onClick={onExit}>Salir</button>
    </div>
  )
}
