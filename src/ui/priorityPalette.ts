import type { Priority } from '../domain/types'
import { INK_TEXT } from './heatColors'

export interface PriorityColors {
  label: string
  background: string
  color: string
}

/** Fill and text per priority, shared by the popover tag and the form; each pair reaches AA contrast (tested). */
export const PRIORITY_TAG: Record<Priority, PriorityColors> = {
  high: { label: 'Alta', background: '#9a3329', color: '#fff1dc' },
  medium: { label: 'Media', background: '#d9a23c', color: '#2b2114' },
  low: { label: 'Baja', background: '#4d6e3a', color: '#f6f0d8' },
}

/** Unpressed form buttons: parchment fill, ink text, border in the priority colour. */
export const UNPRESSED_BUTTON = { background: '#f6ecd0', color: '#2b2114' }

/** Finished tasks and chips: muted parchment with ink text (AA, tested); the priority stays as a left stripe. */
export const DONE_SURFACE = { background: '#cdbd91', color: INK_TEXT }
export const DONE_STRIPE_WIDTH = '4px'
/** A 1px ink line between the stripe and the surface keeps every priority's stripe visible (gold on parchment is 1.2:1). */
export const DONE_STRIPE_EDGE = `inset 1px 0 0 ${INK_TEXT}, 0 1px 2px #0005`
