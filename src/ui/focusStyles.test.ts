import { readStyle } from '../test-utils/cssSource'

const SHEETS = ['base.css', 'day.css', 'tray.css', 'focus.css'].map(readStyle)
const ALL = SHEETS.join('\n')
const FOCUS = readStyle('focus.css')

const selectorsOf = (css: string, declaration: RegExp): string[] =>
  [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter((m) => declaration.test(m[2]))
    .flatMap((m) => m[1].split(',').map((s) => s.trim()))

describe('visible focus', () => {
  it.each(['.cell', '.task', '.more', '.tray-chip', '.topbar button'])('%s has a focus-visible ring', (selector) => {
    expect(selectorsOf(FOCUS, /outline:\s*2px solid/)).toContain(`${selector}:focus-visible`)
  })

  it('never removes an outline without a :focus-visible replacement', () => {
    const removed = selectorsOf(ALL, /outline:\s*(none|0)\b/)
    const ringed = selectorsOf(ALL, /outline:\s*\d/)
    for (const selector of removed) expect(ringed, selector).toContain(`${selector}:focus-visible`)
  })

  it('insets the ring on elements inside overflow-hidden ancestors', () => {
    expect(FOCUS).toMatch(/\.cell:focus-visible\s*\{[^}]*outline-offset:\s*-/)
    expect(FOCUS).toMatch(/\.task:focus-visible[^{]*\{[^}]*outline-offset:\s*-/)
  })
})

describe('reduced-motion stylesheet', () => {
  const motion = readStyle('motion.css').replace(/\/\*[\s\S]*?\*\//g, '')

  it('switches transitions and animations off (grid weights, hover, embers, popover, day backdrop)', () => {
    expect(motion).toMatch(/transition:\s*none\s*!important/)
    expect(motion).toMatch(/animation:\s*none\s*!important/)
  })

  it('answers the in-app switch: forced off, or system reduce unless forced on', () => {
    expect(motion).toMatch(/:root\[data-motion="off"\]/)
    expect(motion).toMatch(/@media \(prefers-reduced-motion: reduce\)[^{]*\{[^@]*:root:not\(\[data-motion="on"\]\)/)
  })

  it('is the only stylesheet with reduced-motion rules', () => {
    for (const sheet of ['base.css', 'day.css', 'tray.css', 'annotations.css', 'postits.css', 'focus.css']) {
      expect(readStyle(sheet), sheet).not.toMatch(/prefers-reduced-motion/)
    }
  })
})
