/*
 * Spec tanda 3 §9.4-9.6: the timing of the view switch, the theme cross-fade and the exit of the layers. The stylesheet
 * (transitions.css) carries `--theme-ms` and `--exit-ms`; viewMotion.test.ts checks they agree. The view switch is a
 * script animation (useViewSwitchMotion), so its timing lives here only.
 */

/** Month <-> weeks, 1/2/3 weeks: a short fade with a slight scale of the calendar area. */
export const VIEW_SWITCH_MS = 220
export const VIEW_SWITCH_EASE = 'cubic-bezier(0.25, 0.8, 0.3, 1)'
/** A theme change: the colours of every surface cross-fade (CSS colour transitions; layout never animates). */
export const THEME_MS = 260
/** A balloon, the day panel or the form leaving: the reverse of their opening, a little quicker. */
export const EXIT_MS = 180
