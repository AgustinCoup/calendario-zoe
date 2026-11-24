import { fallbackFocusTarget } from '../ui/focusFallback'

/** Focus the moved item's new element (inside the day panel when one is open), else the panel or grid. */
export function focusMovedItem(itemId: string): void {
  const copies = Array.from(document.querySelectorAll<HTMLElement>('[data-item-id], [data-tray-id]')).filter(
    (el) => (el.dataset.itemId ?? el.dataset.trayId) === itemId,
  )
  const panelOpen = document.querySelector('.day-panel') !== null
  const target = panelOpen ? copies.find((el) => el.closest('.day-panel')) : copies[0]
  ;(target ?? fallbackFocusTarget())?.focus()
}
