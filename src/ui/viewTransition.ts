import { flushSync } from 'react-dom'
import { canAnimate } from './StepTrack'

export type TransitionKind = 'view' | 'theme'

interface Running {
  transition: ViewTransition
  /** Runs the update now if the browser has not called it yet (idempotent). */
  run: () => void
}

let running: Running | null = null

const root = () => document.documentElement
const isStepping = () => document.querySelector('.pager-track[data-stepping="true"]') !== null
const hasApi = () => typeof document.startViewTransition === 'function'

/**
 * Ends the transition in flight: its update has been applied exactly once (state is current when this returns) and
 * the snapshots are dropped. Call it before reading state a pending switch would change, and on unmount.
 */
export function endViewTransition() {
  const current = running
  if (!current) return
  running = null
  delete root().dataset.vt
  current.run()
  current.transition.skipTransition()
}

/**
 * Applies `update` (state changes) with a browser View Transition when there is one and animations are on;
 * otherwise, and while a carousel step slides, just calls it: always exactly once. `<html data-vt>` names the kind
 * so the stylesheet picks the animation. A second switch while one runs ends the first (its update is not lost).
 */
export function withViewTransition(update: () => void, kind: TransitionKind = 'view'): void {
  endViewTransition()
  if (!hasApi() || !canAnimate() || (kind === 'view' && isStepping())) return update()
  let isDone = false
  const run = () => {
    if (isDone) return
    isDone = true
    flushSync(update)
  }
  root().dataset.vt = kind
  const transition = document.startViewTransition(run)
  const entry: Running = { transition, run }
  running = entry
  const clear = () => {
    if (running !== entry) return
    running = null
    delete root().dataset.vt
  }
  // A skipped transition rejects `ready`; nothing waits for it.
  transition.ready.catch(() => undefined)
  transition.finished.then(clear, clear)
}
