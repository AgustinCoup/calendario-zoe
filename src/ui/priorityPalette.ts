import type { Priority } from '../domain/types'
import { INK_TEXT } from './heatColors'

export interface PriorityColors {
  label: string
  background: string
  color: string
}

/** Fill and text per priority (theme tokens in theme.css), shared by blocks, chips, the popover tag and the form; each pair reaches AA contrast (tested). */
export const PRIORITY_TAG: Record<Priority, PriorityColors> = {
  high: { label: 'Alta', background: 'var(--hi)', color: 'var(--on-hi)' },
  medium: { label: 'Media', background: 'var(--md)', color: 'var(--ink)' },
  low: { label: 'Baja', background: 'var(--lo)', color: 'var(--on-lo)' },
}

/** Unpressed form buttons: parchment fill, ink text, border in the priority colour. */
export const UNPRESSED_BUTTON = { background: 'var(--cream)', color: 'var(--ink)' }

/** Finished tasks and chips: muted parchment with ink text (AA, tested); the priority stays as a left stripe. */
export const DONE_SURFACE = { background: 'var(--done)', color: INK_TEXT }
export const DONE_STRIPE_WIDTH = '4px'
/** A 1px ink line between the stripe and the surface keeps every priority's stripe visible (gold on parchment is 1.2:1). */
export const DONE_STRIPE_EDGE = `inset 1px 0 0 ${INK_TEXT}, 0 1px 2px #0005`
