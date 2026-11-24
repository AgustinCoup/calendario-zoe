import type { Priority } from '../domain/types'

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
