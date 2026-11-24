import type { KeyboardEvent } from 'react'

const FOCUSABLE = 'input, textarea, select, button:not([disabled])'

/** Keeps Tab and Shift+Tab inside the dialog that owns the handler (also when focus sits on the dialog itself). */
export function trapTab(e: KeyboardEvent<HTMLElement>) {
  const nodes = Array.from(e.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE))
  if (nodes.length === 0) return
  const first = nodes[0]
  const last = nodes[nodes.length - 1]
  const active = document.activeElement as HTMLElement | null
  const isInside = active !== null && nodes.includes(active)
  if (!isInside) {
    e.preventDefault()
    ;(e.shiftKey ? last : first).focus()
  } else if (e.shiftKey && active === first) {
    e.preventDefault()
    last.focus()
  } else if (!e.shiftKey && active === last) {
    e.preventDefault()
    first.focus()
  }
}
