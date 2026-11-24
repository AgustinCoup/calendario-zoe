import { contrastRatio } from '../ui/contrast'
import { readStyle } from '../ui/cssSource'
import { POSTIT_COLORS } from './types'

const POSTITS = readStyle('postits.css')
const ANNOTATIONS = readStyle('annotations.css')
const THEME = readStyle('theme.css')
const AA_TEXT = 4.5
const MIN_HIT_PX = 24

const strip = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '')

/** Declarations of the first rule whose selector list contains exactly `selector`. */
function rule(css: string, selector: string): string {
  const re = /([^{}]+)\{([^{}]*)\}/g
  for (const m of strip(css).matchAll(re)) {
    if (m[1].split(',').map((s) => s.trim()).includes(selector)) return m[2]
  }
  throw new Error(`no rule for ${selector}`)
}
const prop = (body: string, name: string) => new RegExp(String.raw`${name}\s*:\s*([^;]+)`).exec(body)?.[1].trim()
const token = (name: string) => new RegExp(String.raw`--${name}:\s*(#[0-9a-fA-F]{6})`).exec(THEME)![1]

describe('post-it palette', () => {
  const ink = token('ink')
  it.each(POSTIT_COLORS)('ink text on the %s fill passes AA for text and for the limit warning', (color) => {
    expect(contrastRatio(ink, token(`postit-${color}`))).toBeGreaterThanOrEqual(AA_TEXT)
  })

  it('has a visibly different fill per colour', () => {
    const fills = POSTIT_COLORS.map((c) => token(`postit-${c}`))
    expect(new Set(fills).size).toBe(3)
  })

  it('uses the ink text colour from the theme', () => {
    expect(prop(rule(POSTITS, '.postit-text'), 'color')).toBe('var(--ink)')
    expect(token('ink')).toBe('#2b2114')
  })
})

describe('post-it stacking and pointer rules', () => {
  const z = (css: string, selector: string) => Number(prop(rule(css, selector), 'z-index'))

  it('sits above the stroke layer and below the day panel, the popover and the form', () => {
    const postits = z(POSTITS, '.postit-layer')
    expect(postits).toBeGreaterThan(z(ANNOTATIONS, '.annotation-layer'))
    expect(postits).toBeLessThan(z(readStyle('day.css'), '.day-backdrop'))
    expect(postits).toBeLessThan(z(readStyle('base.css'), '.popover'))
    expect(postits).toBeLessThan(z(readStyle('base.css'), '.form-backdrop'))
  })

  it('raises the selected post-it above the others', () => {
    expect(z(POSTITS, '.postit.is-selected')).toBeGreaterThan(z(POSTITS, '.postit'))
  })

  it('the layer lets every pointer through, only each post-it takes it', () => {
    expect(prop(rule(POSTITS, '.postit-layer'), 'pointer-events')).toBe('none')
    expect(prop(rule(POSTITS, '.postit'), 'pointer-events')).toBe('auto')
    // Not switched on by annotate mode either.
    expect(strip(POSTITS)).not.toMatch(/postit-layer[^{]*\[data-active/)
  })

  it('touch-action: none only on the drag handle and the grip, not on the text', () => {
    expect(prop(rule(POSTITS, '.postit-handle'), 'touch-action')).toBe('none')
    expect(prop(rule(POSTITS, '.postit-resize'), 'touch-action')).toBe('none')
    expect(prop(rule(POSTITS, '.postit-text'), 'touch-action')).toBeUndefined()
    expect(prop(rule(POSTITS, '.postit'), 'touch-action')).toBeUndefined()
  })

  it('long text scrolls inside the post-it', () => {
    expect(prop(rule(POSTITS, '.postit-text'), 'overflow')).toBe('auto')
  })
})

describe('post-it controls', () => {
  it('buttons, header and grip have at least a 24 px hit area', () => {
    expect(prop(rule(POSTITS, '.postit-controls button'), 'width')).toBe(`${MIN_HIT_PX}px`)
    expect(prop(rule(POSTITS, '.postit-controls button'), 'height')).toBe(`${MIN_HIT_PX}px`)
    expect(parseInt(prop(rule(POSTITS, '.postit-handle'), 'min-height')!)).toBeGreaterThanOrEqual(MIN_HIT_PX)
    expect(prop(rule(POSTITS, '.postit-resize'), 'width')).toBe(`${MIN_HIT_PX}px`)
    expect(prop(rule(POSTITS, '.postit-resize'), 'height')).toBe(`${MIN_HIT_PX}px`)
  })

  it('shows a brass focus ring on buttons and the text area', () => {
    const buttons = rule(POSTITS, '.postit button:focus-visible')
    expect(buttons).toMatch(/outline:\s*2px solid var\(--ink\)/)
    expect(buttons).toMatch(/var\(--brass2\)/)
    expect(strip(POSTITS)).toMatch(/\.postit-text:focus-visible/)
  })
})
