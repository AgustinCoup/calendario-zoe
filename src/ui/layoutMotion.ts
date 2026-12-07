/*
 * Spec tanda 3 §9.2-9.3: one timing for every layout change. The stylesheet carries the same values as
 * `--layout-ms` / `--layout-ease` (base.css; reducedMotion.test checks they agree), so a block whose `top`
 * transitions in CSS and slides by script (useFlip) at once moves along one straight path.
 */

/** Week rows and columns, elastic hours, notes over the rows (CSS transitions). */
export const LAYOUT_MS = 300
/** Starts quickly and settles softly: a resize reads at once and never overshoots. */
export const LAYOUT_EASE = 'cubic-bezier(0.25, 0.8, 0.3, 1)'
/** A task sliding to its new place (a drop, or a neighbour making room): the layout's own timing. */
export const FLIP_MS = LAYOUT_MS
export const FLIP_EASE = LAYOUT_EASE
