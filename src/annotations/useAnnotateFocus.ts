import { useCallback, useEffect, useRef, useState } from 'react'

const TOOLBAR_FIRST_CONTROL = '.brush-toolbar button:not(:disabled)'
const TOGGLE_SELECTOR = '[data-annotate-toggle]'
export const ANNOTATE_ON_MESSAGE = 'Modo anotar activado'
export const ANNOTATE_OFF_MESSAGE = 'Modo anotar desactivado'

const isUsable = (el: HTMLElement | null): el is HTMLElement =>
  el !== null && el.isConnected && el.closest('[inert]') === null

/**
 * Focus and announcements around annotate mode. The grid turns inert, so focus would drop to the page:
 * entering moves it to the toolbar, leaving returns it to where it was (else the pencil button).
 * `announcement` is the text for a polite live region ('' until the mode first changes).
 */
export function useAnnotateFocus(isAnnotating: boolean) {
  const before = useRef<HTMLElement | null>(null)
  const previous = useRef(isAnnotating)
  const [announcement, setAnnouncement] = useState('')

  /** Call just before switching the mode on: the element focused now is where Esc brings focus back to. */
  const rememberFocus = useCallback(() => {
    const active = document.activeElement
    before.current = active instanceof HTMLElement && active !== document.body ? active : null
  }, [])

  useEffect(() => {
    if (previous.current === isAnnotating) return
    previous.current = isAnnotating
    setAnnouncement(isAnnotating ? ANNOTATE_ON_MESSAGE : ANNOTATE_OFF_MESSAGE)
    if (isAnnotating) {
      document.querySelector<HTMLElement>(TOOLBAR_FIRST_CONTROL)?.focus()
      return
    }
    const target = isUsable(before.current) ? before.current : document.querySelector<HTMLElement>(TOGGLE_SELECTOR)
    before.current = null
    target?.focus()
  }, [isAnnotating])

  return { announcement, rememberFocus }
}
