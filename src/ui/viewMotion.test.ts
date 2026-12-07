import { readStyle } from '../test-utils/cssSource'
import { EXIT_MS, THEME_MS, VIEW_SWITCH_EASE, VIEW_SWITCH_MS } from './viewMotion'

describe('transitions.css agrees with viewMotion.ts', () => {
  const css = readStyle('transitions.css')
  it.each([
    ['--view-switch-ms', `${VIEW_SWITCH_MS}ms`],
    ['--view-switch-ease', VIEW_SWITCH_EASE],
    ['--theme-ms', `${THEME_MS}ms`],
    ['--exit-ms', `${EXIT_MS}ms`],
  ])('%s', (name, value) => {
    expect(css).toContain(`${name}: ${value};`)
  })

  it('every animation of the view switch and the exits reads those variables', () => {
    expect(css).toContain('animation-duration: var(--view-switch-ms)')
    expect(css).toContain('animation-duration: var(--theme-ms)')
    expect(css.match(/var\(--exit-ms\)/g)).toHaveLength(4)
  })
})
