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

describe('focus band of a focused today cell', () => {
  const BASE = readStyle('base.css')
  const WEEKS = readStyle('weeks.css')
  const body = (css: string, selector: string) =>
    new RegExp(`(?:^|\\})\\s*${selector.replace(/[.:()]/g, '\\$&')}\\s*\\{([^}]*)\\}`, 'm').exec(css.replace(/\/\*[\s\S]*?\*\//g, ''))?.[1]
  const pxList = (value: string) => value.trim().split(/\s+/).map((v) => parseFloat(v))
  const band = Number(/inset 0 0 0 (\d+)px var\(--focus-band\)/.exec(body(FOCUS, '.cell:focus-visible')!)![1])
  const plate = body(BASE, '.cell.today .day-num')!
  const ring = Number(/box-shadow:\s*0 0 0 (\d+)px var\(--bgc\)/.exec(plate)?.[1] ?? 0)

  it('the day-number plate reaches into the band in month and week cells (padding minus its ring is under the band width)', () => {
    for (const padding of [body(BASE, '.cell')!, body(WEEKS, '.week-cell')!].map((b) => pxList(/padding:\s*([^;]+)/.exec(b)![1]))) {
      const [top, left] = [padding[0], padding[1] ?? padding[0]]
      expect(Math.min(top, left) - ring).toBeLessThan(band)
    }
  })

  it('so the band is repainted above the plate: a positioned overlay over the in-flow plate, letting every pointer through', () => {
    expect(plate).not.toMatch(/position:|z-index:/)
    expect(body(BASE, '.cell')).toMatch(/position:\s*relative/)
    const overlay = body(FOCUS, '.cell.today:focus-visible::after')
    expect(overlay).toBeDefined()
    expect(overlay).toMatch(/content:\s*''/)
    expect(overlay).toMatch(/position:\s*absolute/)
    expect(overlay).toMatch(/inset:\s*0/)
    expect(overlay).toMatch(/pointer-events:\s*none/)
    expect(overlay).toMatch(new RegExp(`box-shadow:\\s*inset 0 0 0 ${band}px var\\(--focus-band\\)`))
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
