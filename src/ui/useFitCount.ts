import { useEffect, useLayoutEffect, useState, type RefObject } from 'react'

const LIST_SELECTOR = '[data-fit-list]'
const MORE_SELECTOR = '[data-fit-more]'
const TOLERANCE_PX = 0.5

/** Number of leading blocks whose bottom edge lies within `available` px. */
export function countFitting(bottoms: number[], available: number): number {
  let fitting = 0
  while (fitting < bottoms.length && bottoms[fitting] <= available + TOLERANCE_PX) fitting++
  return fitting
}

/**
 * How many blocks to show. When all of them fit once the "+N más" row is no longer needed
 * (`available + moreSpace`), show all; otherwise only those that fit above the reserved row.
 */
export function fitFromBottoms(bottoms: number[], available: number, moreSpace: number): number {
  if (bottoms.length === 0) return 0
  if (bottoms[bottoms.length - 1] <= available + moreSpace + TOLERANCE_PX) return bottoms.length
  return countFitting(bottoms, available)
}

interface Measure {
  hasLayout: boolean
  bottoms: number[]
  available: number
  moreSpace: number
}

function measure(body: HTMLElement): Measure {
  const list = body.querySelector<HTMLElement>(LIST_SELECTOR)
  const more = body.querySelector<HTMLElement>(MORE_SELECTOR)
  // No client rects = not rendered (display:none, detached, jsdom): nothing to measure. A rendered
  // container that is merely 0px tall is measured: it fits no blocks and leaves the "+N más" row.
  if (!list || body.getClientRects().length === 0) return { hasLayout: false, bottoms: [], available: 0, moreSpace: 0 }
  const top = list.getBoundingClientRect().top
  const bottoms = Array.from(list.children, (c) => c.getBoundingClientRect().bottom - top)
  const gap = parseFloat(getComputedStyle(body).rowGap) || 0
  return {
    hasLayout: true,
    bottoms,
    available: list.clientHeight,
    moreSpace: more ? more.getBoundingClientRect().height + gap : 0,
  }
}

type Phase = 'full' | 'clamped' | 'done'
interface State {
  phase: Phase
  fit: number
  fullNotes: boolean
}

export interface FitResult {
  fit: number
  /** True when every note fits in full (spare height); React applies the class. */
  fullNotes: boolean
  /** True while measuring: the caller renders every item plus a hidden "+N más" row. */
  measuring: boolean
}

/**
 * Measures the real height of the rendered items. Expects `ref` on a flex column that holds
 * a `[data-fit-list]` element (the items) and, while measuring or overflowing, a
 * `[data-fit-more]` row outside the list so it can never be clipped. Measuring runs
 * synchronously before paint in two passes: all notes in full, then notes clamped.
 * Re-measures when the body resizes or `signature` (the content) changes.
 */
export function useFitCount(
  ref: RefObject<HTMLElement | null>,
  itemCount: number,
  signature = '',
): FitResult {
  const [state, setState] = useState<State>({ phase: 'full', fit: itemCount, fullNotes: false })

  const restart = () => setState((s) => (s.phase === 'full' ? s : { ...s, phase: 'full' }))

  useLayoutEffect(restart, [itemCount, signature])

  useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(restart)
    observer.observe(el)
    return () => observer.disconnect()
  }, [ref])

  useLayoutEffect(() => {
    const el = ref.current
    if (!el || state.phase === 'done') return
    const m = measure(el)
    if (!m.hasLayout) {
      setState({ phase: 'done', fit: itemCount, fullNotes: false }) // not rendered: show everything; a ResizeObserver remeasures once it is
      return
    }
    const fit = fitFromBottoms(m.bottoms, m.available, m.moreSpace)
    if (state.phase === 'full') {
      setState(
        fit === m.bottoms.length
          ? { phase: 'done', fit, fullNotes: true }
          : { phase: 'clamped', fit, fullNotes: false },
      )
    } else {
      setState({ phase: 'done', fit, fullNotes: false })
    }
  }, [ref, state.phase, itemCount])

  return {
    fit: Math.min(state.fit, itemCount),
    fullNotes: state.phase === 'full' || state.fullNotes,
    measuring: state.phase !== 'done',
  }
}
