import { fireEvent, render, screen } from '@testing-library/react'
import { readStyle } from '../test-utils/cssSource'
import { ThemeContext } from '../theme/ThemeContext'
import { THEMES } from '../theme/themes'
import { AnnotationLayer } from './AnnotationLayer'
import { eraserCursor } from './eraserCursor'
import { DEFAULT_TOOL, type Tool } from './brush'
import { makeStroke } from './fixtures'
import type { AnnotationAction, MonthAnnotations, Stroke } from './types'
import { MAX_POINTS_PER_STROKE } from './validation'

const RECT = { left: 0, top: 0, width: 1000, height: 500, right: 1000, bottom: 500, x: 0, y: 0 }
const EMPTY: MonthAnnotations = { strokes: [], postits: [] }

beforeEach(() => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ ...RECT, toJSON: () => ({}) })
})
afterEach(() => vi.restoreAllMocks())

function setup(options: { annotations?: MonthAnnotations; mode?: boolean; tool?: Tool; monthKey?: string } = {}) {
  const dispatch = vi.fn<(action: AnnotationAction) => void>()
  const view = render(
    <AnnotationLayer
      monthKey={options.monthKey}
      annotations={options.annotations ?? EMPTY}
      mode={options.mode ?? true}
      tool={options.tool ?? DEFAULT_TOOL}
      dispatch={dispatch}
    />,
  )
  const layer = screen.getByTestId('annotation-layer')
  const at = (x: number, y: number) => ({
    clientX: x, clientY: y, pointerId: 1, button: 0, buttons: 1, pointerType: 'mouse', isPrimary: true,
  })
  return { dispatch, layer, view, at }
}

const added = (dispatch: ReturnType<typeof setup>['dispatch']): Stroke[] =>
  dispatch.mock.calls.flatMap(([a]) => (a.type === 'addStroke' ? [a.stroke] : []))

describe('drawing', () => {
  it('adds one stroke with the chosen colour and width, normalised to the grid', () => {
    const { dispatch, layer, at } = setup({ tool: { kind: 'brush', color: 'red', width: 'thick' } })
    fireEvent.pointerDown(layer, at(100, 100))
    fireEvent.pointerMove(layer, at(500, 250))
    expect(dispatch).not.toHaveBeenCalled() // nothing is dispatched while moving
    fireEvent.pointerMove(layer, at(900, 400))
    fireEvent.pointerUp(layer, at(900, 400))
    expect(dispatch).toHaveBeenCalledTimes(1)
    const [stroke] = added(dispatch)
    expect(stroke).toMatchObject({ color: 'red', width: 'thick' })
    expect(stroke.id).toEqual(expect.any(String))
    expect(stroke.points[0]).toEqual({ x: 0.1, y: 0.2 })
    expect(stroke.points.at(-1)).toEqual({ x: 0.9, y: 0.8 })
  })

  it('shows the stroke being drawn without dispatching', () => {
    const { layer, at } = setup()
    fireEvent.pointerDown(layer, at(100, 100))
    fireEvent.pointerMove(layer, at(300, 300))
    expect(layer.querySelectorAll('path')).toHaveLength(1)
  })

  it('turns a click into a one-point dot', () => {
    const { dispatch, layer, at } = setup()
    fireEvent.pointerDown(layer, at(500, 250))
    fireEvent.pointerUp(layer, at(500, 250))
    expect(added(dispatch)[0].points).toEqual([{ x: 0.5, y: 0.5 }])
  })

  it('discards the stroke on pointercancel', () => {
    const { dispatch, layer, at } = setup()
    fireEvent.pointerDown(layer, at(100, 100))
    fireEvent.pointerMove(layer, at(300, 300))
    fireEvent.pointerCancel(layer, at(300, 300))
    fireEvent.pointerUp(layer, at(300, 300))
    expect(dispatch).not.toHaveBeenCalled()
    expect(layer.querySelectorAll('path')).toHaveLength(0)
  })

  it('clamps points that leave the grid into [0, 1]', () => {
    const { dispatch, layer, at } = setup()
    fireEvent.pointerDown(layer, at(500, 250))
    fireEvent.pointerMove(layer, at(5000, -300))
    fireEvent.pointerUp(layer, at(5000, -300))
    expect(added(dispatch)[0].points.at(-1)).toEqual({ x: 1, y: 0 })
  })

  it('skips points closer than the minimum distance', () => {
    const { dispatch, layer, at } = setup()
    fireEvent.pointerDown(layer, at(100, 100))
    fireEvent.pointerMove(layer, at(100.2, 100.2))
    fireEvent.pointerMove(layer, at(100.4, 100))
    fireEvent.pointerUp(layer, at(100.4, 100))
    expect(added(dispatch)[0].points).toHaveLength(1)
  })

  it('stops collecting at the point cap and dispatches a 5 000-point stroke without throwing', () => {
    const { dispatch, layer, at } = setup()
    fireEvent.pointerDown(layer, at(0, 0))
    for (let i = 1; i < 6000; i++) fireEvent.pointerMove(layer, at((i * 7) % 1000, i % 2 === 0 ? 0 : 400))
    expect(() => fireEvent.pointerUp(layer, at(10, 10))).not.toThrow()
    expect(added(dispatch)[0].points).toHaveLength(MAX_POINTS_PER_STROKE)
  })

  it('ignores a second pointer while one is drawing', () => {
    const { dispatch, layer, at } = setup()
    fireEvent.pointerDown(layer, at(100, 100))
    fireEvent.pointerDown(layer, { ...at(800, 400), pointerId: 2 })
    fireEvent.pointerUp(layer, { ...at(800, 400), pointerId: 2 })
    expect(dispatch).not.toHaveBeenCalled()
    fireEvent.pointerUp(layer, at(100, 100))
    expect(dispatch).toHaveBeenCalledTimes(1)
  })

  it('ignores non-primary mouse buttons', () => {
    const { dispatch, layer, at } = setup()
    fireEvent.pointerDown(layer, { ...at(100, 100), button: 2 })
    fireEvent.pointerUp(layer, at(100, 100))
    expect(dispatch).not.toHaveBeenCalled()
  })

  it('does nothing when annotate mode is off', () => {
    const { dispatch, layer, at } = setup({ mode: false })
    fireEvent.pointerDown(layer, at(100, 100))
    fireEvent.pointerUp(layer, at(100, 100))
    expect(dispatch).not.toHaveBeenCalled()
  })
})

describe('eraser', () => {
  const horizontal = (id: string, y: number) =>
    makeStroke(id, 0, { points: [{ x: 0.1, y }, { x: 0.9, y }] })
  const eraser: Tool = { kind: 'eraser', color: 'ink', width: 'medium' }

  it('hides the hit strokes at once but dispatches ONE removeStrokes on release', () => {
    const annotations = { strokes: [horizontal('a', 0.5), horizontal('b', 0.9)], postits: [] }
    const { dispatch, layer, at } = setup({ annotations, tool: eraser })
    fireEvent.pointerDown(layer, at(300, 250))
    fireEvent.pointerMove(layer, at(310, 250))
    expect(layer.querySelectorAll('path')).toHaveLength(1) // 'a' is hidden, 'b' stays
    expect(dispatch).not.toHaveBeenCalled()
    fireEvent.pointerMove(layer, at(320, 450))
    fireEvent.pointerUp(layer, at(320, 450))
    expect(dispatch.mock.calls.map(([a]) => a)).toEqual([{ type: 'removeStrokes', ids: ['a', 'b'] }])
  })

  it('catches a stroke between two far-apart samples (fast swipe)', () => {
    const annotations = { strokes: [horizontal('a', 0.5)], postits: [] }
    const { dispatch, layer, at } = setup({ annotations, tool: eraser })
    fireEvent.pointerDown(layer, at(500, 20))
    fireEvent.pointerMove(layer, at(500, 480)) // one jump of 460 px across the stroke at y = 250
    fireEvent.pointerUp(layer, at(500, 480))
    expect(dispatch).toHaveBeenCalledWith({ type: 'removeStrokes', ids: ['a'] })
  })

  it('does not erase a stroke the swipe passes beside', () => {
    const annotations = { strokes: [horizontal('a', 0.5)], postits: [] }
    const { dispatch, layer, at } = setup({ annotations, tool: eraser })
    fireEvent.pointerDown(layer, at(50, 20))
    fireEvent.pointerMove(layer, at(50, 480)) // x = 50 is left of the stroke, which starts at x = 100
    fireEvent.pointerUp(layer, at(50, 480))
    expect(dispatch).not.toHaveBeenCalled()
  })

  it('pointercancel brings the hidden strokes back without dispatching', () => {
    const annotations = { strokes: [horizontal('a', 0.5)], postits: [] }
    const { dispatch, layer, at } = setup({ annotations, tool: eraser })
    fireEvent.pointerDown(layer, at(300, 250))
    expect(layer.querySelectorAll('path')).toHaveLength(0)
    fireEvent.pointerCancel(layer, at(300, 250))
    expect(layer.querySelectorAll('path')).toHaveLength(1)
    fireEvent.pointerUp(layer, at(300, 250))
    expect(dispatch).not.toHaveBeenCalled()
  })

  it('losing the pointer capture finishes the erase', () => {
    const annotations = { strokes: [horizontal('a', 0.5)], postits: [] }
    const { dispatch, layer, at } = setup({ annotations, tool: eraser })
    fireEvent.pointerDown(layer, at(300, 250))
    fireEvent.lostPointerCapture(layer, at(300, 250))
    expect(dispatch).toHaveBeenCalledWith({ type: 'removeStrokes', ids: ['a'] })
  })

  it('does not erase a stroke the pointer never touched', () => {
    const annotations = { strokes: [horizontal('b', 0.9)], postits: [] }
    const { dispatch, layer, at } = setup({ annotations, tool: eraser })
    fireEvent.pointerDown(layer, at(300, 100))
    fireEvent.pointerUp(layer, at(300, 100))
    expect(dispatch).not.toHaveBeenCalled()
  })

  it('draws the eraser cursor in the colours of the active theme', () => {
    const view = render(
      <ThemeContext.Provider value={THEMES.dark}>
        <AnnotationLayer annotations={EMPTY} mode tool={eraser} dispatch={vi.fn()} />
      </ThemeContext.Provider>,
    )
    const layer = view.getAllByTestId('annotation-layer')[0] as HTMLElement
    expect(layer.getAttribute('style')).toContain('%23efe4cb')
    expect(eraserCursor('dark')).toContain('%23efe4cb')
  })

  it('marks the layer with the eraser tool for its cursor', () => {
    expect(setup({ tool: eraser }).layer).toHaveAttribute('data-tool', 'eraser')
  })
})

describe('stuck gestures and month changes', () => {
  it('losing the pointer capture commits the brush stroke so far', () => {
    const { dispatch, layer, at } = setup()
    fireEvent.pointerDown(layer, at(100, 100))
    fireEvent.pointerMove(layer, at(300, 300))
    fireEvent.lostPointerCapture(layer, at(300, 300))
    expect(added(dispatch)).toHaveLength(1)
    fireEvent.pointerUp(layer, at(300, 300))
    expect(added(dispatch)).toHaveLength(1)
  })

  it('ignores mouse moves with no button pressed', () => {
    const { dispatch, layer, at } = setup()
    fireEvent.pointerDown(layer, at(100, 100))
    fireEvent.pointerMove(layer, { ...at(900, 400), buttons: 0 })
    fireEvent.pointerUp(layer, { ...at(100, 100), buttons: 0 })
    expect(added(dispatch)[0].points).toEqual([{ x: 0.1, y: 0.2 }])
  })

  it('ignores a non-primary pointer', () => {
    const { dispatch, layer, at } = setup()
    fireEvent.pointerDown(layer, { ...at(100, 100), isPrimary: false })
    fireEvent.pointerUp(layer, at(100, 100))
    expect(dispatch).not.toHaveBeenCalled()
  })

  it('drops a stroke in progress when the month changes', () => {
    const { dispatch, layer, at, view } = setup({ monthKey: '2026-11' })
    fireEvent.pointerDown(layer, at(100, 100))
    fireEvent.pointerMove(layer, at(300, 300))
    view.rerender(<AnnotationLayer annotations={EMPTY} mode tool={DEFAULT_TOOL} monthKey="2026-12" dispatch={dispatch} />)
    expect(layer.querySelectorAll('path')).toHaveLength(0)
    fireEvent.pointerUp(layer, at(300, 300))
    expect(dispatch).not.toHaveBeenCalled()
  })
})

describe('rendering', () => {
  it('draws stored strokes as unfilled round paths in the palette colour', () => {
    const annotations = { strokes: [makeStroke('a', 5, { color: 'moss' })], postits: [] }
    const { layer } = setup({ annotations })
    const path = layer.querySelector('path')!
    expect(path.style.stroke).toBe('var(--lo)')
    expect(path.getAttribute('fill')).toBe('none')
    expect(path.getAttribute('stroke-linecap')).toBe('round')
    expect(path.getAttribute('stroke-linejoin')).toBe('round')
  })

  it('orders thin < medium < thick widths', () => {
    const widths = (['thin', 'medium', 'thick'] as const).map((width) => {
      const { layer, view } = setup({ annotations: { strokes: [makeStroke('a', 3, { width })], postits: [] } })
      const value = Number(layer.querySelector('path')!.getAttribute('stroke-width'))
      view.unmount()
      return value
    })
    expect(widths[0]).toBeGreaterThan(0)
    expect(widths[0]).toBeLessThan(widths[1])
    expect(widths[1]).toBeLessThan(widths[2])
  })

  it('uses the eraser cursor only with the eraser on', () => {
    const on = setup({ tool: { kind: 'eraser', color: 'ink', width: 'thin' } })
    expect(on.layer.style.cursor).toContain('data:image/svg+xml')
    on.view.unmount()
    expect(setup().layer.style.cursor).toBe('')
  })

  it('is flagged interactive only in annotate mode', () => {
    const on = setup({ mode: true })
    expect(on.layer).toHaveAttribute('data-active', 'true')
    on.view.unmount()
    expect(setup({ mode: false }).layer).toHaveAttribute('data-active', 'false')
  })
})

describe('stylesheet', () => {
  const css = readStyle('annotations.css')
  const rule = (selector: string, source = css) => {
    const escaped = selector.replace(/[[\]".]/g, '\\$&')
    return source.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`))?.[1] ?? ''
  }
  const zIndex = (text: string) => Number(text.match(/z-index:\s*(\d+)/)?.[1])

  it('has pointer-events none by default and auto + touch-action none only in annotate mode', () => {
    expect(rule('.annotation-layer')).toMatch(/pointer-events:\s*none/)
    expect(rule('.annotation-layer')).not.toMatch(/touch-action/)
    expect(rule('.annotation-layer[data-active="true"]')).toMatch(/pointer-events:\s*auto/)
    expect(rule('.annotation-layer[data-active="true"]')).toMatch(/touch-action:\s*none/)
  })

  it('sits below the day panel, popover and form', () => {
    const own = zIndex(rule('.annotation-layer'))
    expect(own).toBeGreaterThan(0)
    expect(own).toBeLessThan(zIndex(rule('.day-backdrop', readStyle('day.css'))))
    expect(own).toBeLessThan(zIndex(rule('.popover', readStyle('base.css'))))
    expect(own).toBeLessThan(zIndex(rule('.form-backdrop', readStyle('base.css'))))
  })
})
