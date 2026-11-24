/** Where focus lands when its owner vanished: the open day panel, else the grid's tab stop, else the grid. */
export function fallbackFocusTarget(): HTMLElement | null {
  return (
    document.querySelector<HTMLElement>('.day-panel') ??
    document.querySelector<HTMLElement>('[role="gridcell"][tabindex="0"]') ??
    document.querySelector<HTMLElement>('[role="grid"]')
  )
}
