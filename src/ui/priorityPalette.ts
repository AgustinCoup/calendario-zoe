import { GENERAL_FOLDER } from '../domain/folders'
import { INK_TEXT } from './heatColors'

/**
 * TEMPORARY (Tasks 20/21 replace it with per-folder colours): until folders drive the colour every task is shown in
 * the General folder's neutral tone, with ink text (AA, tested).
 */
export const TASK_COLORS = { background: GENERAL_FOLDER.color, color: INK_TEXT }

/** Finished tasks and chips: muted parchment with ink text (AA, tested); the folder colour stays as a left stripe. */
export const DONE_SURFACE = { background: 'var(--done)', color: INK_TEXT }
export const DONE_STRIPE_WIDTH = '4px'
/** A 1px ink line between the stripe and the surface keeps the stripe visible (a light folder colour on parchment is faint). */
export const DONE_STRIPE_EDGE = `inset 1px 0 0 ${INK_TEXT}, 0 1px 2px #0005`
