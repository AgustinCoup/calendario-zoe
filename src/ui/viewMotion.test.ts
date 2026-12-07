import { readStyle } from '../test-utils/cssSource'
import { EXIT_MS, THEME_MS } from './viewMotion'

describe('transitions.css agrees with viewMotion.ts', () => {
  const css = readStyle('transitions.css')
  it.each([
    ['--theme-ms', `${THEME_MS}ms`],
    ['--exit-ms', `${EXIT_MS}ms`],
  ])('%s', (name, value) => {
    expect(css).toContain(`${name}: ${value};`)
  })

  it('the theme cross-fade transitions colours only, never layout', () => {
    const rule = css.slice(css.indexOf(':root[data-theme-switching] *'), css.indexOf('/* Exits'))
    expect(rule).toContain('background-color var(--theme-ms)')
    expect(rule).toContain('color var(--theme-ms)')
    expect(rule).toContain('border-color var(--theme-ms)')
    expect(rule).not.toMatch(/\b(width|height|top|left|margin|padding|grid-template|transform)\b/)
  })

  it('every exit reads --exit-ms', () => {
    expect(css.match(/var\(--exit-ms\)/g)).toHaveLength(4)
  })
})
