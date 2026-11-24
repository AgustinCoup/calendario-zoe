import type { AnnotationAction, MonthAnnotations, PostIt } from './types'
import {
  MAX_POSTITS_PER_MONTH, MAX_STROKES_PER_MONTH,
  clampPostItPatch, validatePostIt, validateStroke,
} from './validation'

/*
 * Usage contracts for the UI tasks:
 *  - Task 14 (brush) must clamp pointer coordinates to 0-1 itself: a stroke with an
 *    out-of-range point is rejected as a whole by design.
 *  - `removeStrokes` removes every listed id that exists in ONE state change (one history entry);
 *    unknown and repeated ids are ignored and, when none exists, the SAME state is returned.
 *    The eraser dispatches it once per gesture.
 *  - Task 15 (post-its) must dispatch `updatePostIt` once on pointer-up, not on every
 *    pointer move, so one drag/resize is one undo step.
 */
export function createEmptyAnnotations(): MonthAnnotations {
  return { strokes: [], postits: [] }
}

/** Drops `id` and undefined values so a patch can only change the editable fields. */
function sanitizePatch(patch: object): Partial<PostIt> {
  const entries = Object.entries(patch).filter(([key, value]) => key !== 'id' && value !== undefined)
  return Object.fromEntries(entries) as Partial<PostIt>
}

function updatePostIt(state: MonthAnnotations, id: string, rawPatch: object): MonthAnnotations {
  const current = state.postits.find((p) => p.id === id)
  const patch = clampPostItPatch(sanitizePatch(rawPatch))
  if (!current || !patch) return state
  const next = validatePostIt({ ...current, ...patch })
  const unchanged = next === null || (Object.keys(next) as (keyof PostIt)[]).every((k) => next[k] === current[k])
  if (unchanged) return state
  return { ...state, postits: state.postits.map((p) => (p.id === id ? next : p)) }
}

export function annotationsReducer(state: MonthAnnotations, action: AnnotationAction): MonthAnnotations {
  switch (action.type) {
    case 'addStroke': {
      const stroke = validateStroke(action.stroke)
      const rejected =
        stroke === null ||
        state.strokes.length >= MAX_STROKES_PER_MONTH ||
        state.strokes.some((s) => s.id === stroke.id)
      return rejected ? state : { ...state, strokes: [...state.strokes, stroke] }
    }
    case 'removeStroke':
      return state.strokes.some((s) => s.id === action.id)
        ? { ...state, strokes: state.strokes.filter((s) => s.id !== action.id) }
        : state
    case 'removeStrokes': {
      const ids = new Set(action.ids)
      return state.strokes.some((s) => ids.has(s.id))
        ? { ...state, strokes: state.strokes.filter((s) => !ids.has(s.id)) }
        : state
    }
    case 'addPostIt': {
      const postit = validatePostIt(action.postit)
      const rejected =
        postit === null ||
        state.postits.length >= MAX_POSTITS_PER_MONTH ||
        state.postits.some((p) => p.id === postit.id)
      return rejected ? state : { ...state, postits: [...state.postits, postit] }
    }
    case 'updatePostIt':
      return updatePostIt(state, action.id, action.patch)
    case 'removePostIt':
      return state.postits.some((p) => p.id === action.id)
        ? { ...state, postits: state.postits.filter((p) => p.id !== action.id) }
        : state
  }
}
