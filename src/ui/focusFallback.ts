/** Where focus lands when its owner vanished: the open day panel if there is one, else the grid. */
export function fallbackFocusTarget(): HTMLElement | null {
  return document.querySelector<HTMLElement>('.day-panel') ?? document.querySelector<HTMLElement>('[role="grid"]')
}
