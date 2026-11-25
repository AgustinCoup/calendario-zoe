import { act, fireEvent, render, screen } from '@testing-library/react'
import { AnnotationLayer } from './AnnotationLayer'
import { DEFAULT_TOOL, type Tool } from './brush'
import { makePostIt, makeStroke } from './fixtures'
import type { AnnotationAction, MonthAnnotations } from './types'

const RECT = { left: 0, top: 0, width: 1000, height: 500, right: 1000, bottom: 500, x: 0, y: 0 }
const ptr = (x: number, y: number) => ({
  clientX: x, clientY: y, pointerId: 1, button: 0, buttons: 1, pointerType: 'mouse', isPrimary: true,
})

beforeEach(() => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ ...RECT, toJSON: () => ({}) })
})
afterEach(() => vi.restoreAllMocks())

function setup(annotations: MonthAnnotations, props: { mode?: boolean; tool?: Tool; monthKey?: string } = {}) {
  const dispatch = vi.fn<(action: AnnotationAction) => void>()
  const jsx = (a: MonthAnnotations, monthKey = props.monthKey) => (
    <AnnotationLayer annotations={a} mode={props.mode ?? true} tool={props.tool ?? DEFAULT_TOOL} monthKey={monthKey} dispatch={dispatch} />
  )
  const view = render(jsx(annotations))
  return { dispatch, view, again: (a: MonthAnnotations, monthKey: string) => view.rerender(jsx(a, monthKey)) }
}
const types = (d: ReturnType<typeof setup>['dispatch']) => d.mock.calls.map(([a]) => a.type)
const handleOf = (note: HTMLElement) => note.querySelector<HTMLElement>('.postit-handle')!

describe('post-its in the layer', () => {
  it('renders one note per post-it, outside the drawing surface', () => {
    setup({ strokes: [], postits: [makePostIt('a'), makePostIt('b', { text: 'otro' })] })
    expect(screen.getAllByTestId('postit')).toHaveLength(2)
    expect(screen.getByTestId('annotation-layer').querySelector('.postit')).toBeNull()
  })

  // "A press on a post-it does not draw" cannot be shown here: jsdom has no hit testing, and the notes are
  // siblings of the SVG, never its descendants (asserted above), so no event on them reaches its handlers.
  // It is covered in a real browser by e2e/annotate-postit.spec.ts ("drawing works around the post-it").

  it('labels each text area with its place among the notes of the month', () => {
    setup({ strokes: [], postits: [makePostIt('a'), makePostIt('b'), makePostIt('c')] })
    const names = screen.getAllByRole('textbox').map((t) => t.getAttribute('aria-label'))
    expect(names).toEqual(['Texto del post-it 1 de 3', 'Texto del post-it 2 de 3', 'Texto del post-it 3 de 3'])
  })

  it('drags with the layer size as the normalisation rect', () => {
    const { dispatch } = setup({ strokes: [], postits: [makePostIt('a', { x: 0.2, y: 0.3, w: 0.2, h: 0.2 })] })
    const handle = handleOf(screen.getByTestId('postit'))
    fireEvent.pointerDown(handle, ptr(0, 0))
    fireEvent.pointerUp(handle, ptr(100, 100))
    expect(dispatch).toHaveBeenCalledTimes(1)
    expect(dispatch.mock.calls[0][0]).toMatchObject({ type: 'updatePostIt', id: 'a', patch: { x: 0.3, y: 0.5 } })
  })

  it('the eraser removes strokes only, never post-its', () => {
    const stroke = makeStroke('s1', 2, { points: [{ x: 0.2, y: 0.4 }, { x: 0.3, y: 0.4 }] })
    const { dispatch } = setup(
      { strokes: [stroke], postits: [makePostIt('a', { x: 0.2, y: 0.3, w: 0.2, h: 0.2 })] },
      { tool: { kind: 'eraser', color: 'ink', width: 'medium' } },
    )
    const svg = screen.getByTestId('annotation-layer')
    fireEvent.pointerDown(svg, ptr(150, 200))
    fireEvent.pointerMove(svg, ptr(350, 200))
    fireEvent.pointerUp(svg, ptr(350, 200))
    expect(types(dispatch)).toEqual(['removeStrokes'])
    expect(screen.getAllByTestId('postit')).toHaveLength(1)
  })

  it('shows each month its own post-its, never the previous month one', () => {
    const { again } = setup({ strokes: [], postits: [makePostIt('a', { text: 'noviembre' })] }, { monthKey: '2026-11' })
    expect(screen.getByRole('textbox')).toHaveValue('noviembre')
    again({ strokes: [], postits: [makePostIt('a', { text: 'diciembre' }), makePostIt('b')] }, '2026-12')
    expect(screen.getAllByRole('textbox').map((t) => (t as HTMLTextAreaElement).value)).toEqual(['diciembre', 'hola'])
    again({ strokes: [], postits: [] }, '2027-01')
    expect(screen.queryByTestId('postit')).toBeNull()
  })

  it('drops a drag in progress when the month changes', () => {
    const { dispatch, again } = setup({ strokes: [], postits: [makePostIt('a')] }, { monthKey: '2026-11' })
    const handle = handleOf(screen.getByTestId('postit'))
    fireEvent.pointerDown(handle, ptr(0, 0))
    fireEvent.pointerMove(handle, ptr(100, 100))
    again({ strokes: [], postits: [makePostIt('a')] }, '2026-12')
    expect(dispatch).not.toHaveBeenCalled()
  })

  it('flushes pending text into the month it was typed in, and only there', () => {
    const november = vi.fn<(action: AnnotationAction) => void>()
    const december = vi.fn<(action: AnnotationAction) => void>()
    const layer = (monthKey: string, postits: MonthAnnotations['postits'], dispatch: typeof november) => (
      <AnnotationLayer annotations={{ strokes: [], postits }} mode tool={DEFAULT_TOOL} monthKey={monthKey} dispatch={dispatch} />
    )
    const { rerender } = render(layer('2026-11', [makePostIt('a', { text: '' })], november))
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'nota' } })
    rerender(layer('2026-12', [], december))
    expect(november).toHaveBeenCalledWith({ type: 'updatePostIt', id: 'a', patch: { text: 'nota' } })
    expect(december).not.toHaveBeenCalled()
  })
})

describe('post-its by mode and click-away', () => {
  it('outside annotate mode the notes are read-only: no controls, no handle', () => {
    setup({ strokes: [], postits: [makePostIt('a')] }, { mode: false })
    expect(screen.getByRole('textbox')).toHaveAttribute('readonly')
    expect(screen.queryByRole('button')).toBeNull()
    expect(document.querySelector('.postit-handle')).toBeNull()
  })

  it('with the text focused the click on the canvas draws nothing and commits the text; the next one draws', () => {
    const { dispatch } = setup({ strokes: [], postits: [makePostIt('a', { text: '' })] })
    const text = screen.getByRole('textbox')
    act(() => text.focus())
    fireEvent.change(text, { target: { value: 'nota' } })
    const svg = screen.getByTestId('annotation-layer')
    fireEvent.pointerDown(svg, ptr(600, 100))
    fireEvent.pointerMove(svg, ptr(700, 150))
    fireEvent.pointerUp(svg, ptr(700, 150))
    expect(types(dispatch)).toEqual(['updatePostIt'])
    expect(text).not.toHaveFocus()
    fireEvent.pointerDown(svg, ptr(600, 100))
    fireEvent.pointerMove(svg, ptr(700, 150))
    fireEvent.pointerUp(svg, ptr(700, 150))
    expect(types(dispatch)).toEqual(['updatePostIt', 'addStroke'])
  })

  it('with the eraser the first click erases nothing either', () => {
    const stroke = makeStroke('s1', 2, { points: [{ x: 0.6, y: 0.2 }, { x: 0.7, y: 0.2 }] })
    const { dispatch } = setup(
      { strokes: [stroke], postits: [makePostIt('a')] },
      { tool: { kind: 'eraser', color: 'ink', width: 'medium' } },
    )
    act(() => screen.getByRole('textbox').focus())
    const svg = screen.getByTestId('annotation-layer')
    fireEvent.pointerDown(svg, ptr(600, 100))
    fireEvent.pointerMove(svg, ptr(700, 100))
    fireEvent.pointerUp(svg, ptr(700, 100))
    expect(types(dispatch)).toEqual([])
  })
})
