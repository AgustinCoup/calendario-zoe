import { canAnimate } from './StepTrack'
import { THEME_MS } from './viewMotion'

let timer: ReturnType<typeof setTimeout> | undefined

/** Ends the colour cross-fade flag now (a new change, unmount). */
export function endThemeSwitch() {
  clearTimeout(timer)
  timer = undefined
  delete document.documentElement.dataset.themeSwitching
}

/**
 * Marks <html> so the stylesheet cross-fades colours for THEME_MS (transitions.css). Call right before the theme is
 * applied; the change itself is never delayed or blocked. Animations off: nothing is marked and the change is instant.
 */
export function startThemeSwitch() {
  endThemeSwitch()
  if (!canAnimate()) return
  document.documentElement.dataset.themeSwitching = ''
  timer = setTimeout(endThemeSwitch, THEME_MS)
}
