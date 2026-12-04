import { COLOR_VARS } from '../annotations/brush'
import { POSTIT_COLORS } from '../annotations/types'
import { toOklab } from '../domain/colorMix'
import { FOLDER_COLOR_NAMES, FOLDER_PALETTE, GENERAL_FOLDER } from '../domain/folders'
import { readStyle } from '../test-utils/cssSource'
import { tokens, tokensFor } from '../test-utils/tokens'
import { CREAM_TEXT, INK_TEXT } from '../ui/contrast'
import { DEFAULT_THEME, THEMES, themedFolderColor, type ThemeName } from './themes'

const NEW_THEMES: ThemeName[] = ['dark', 'blue']
const ALL_THEMES: ThemeName[] = ['forest', ...NEW_THEMES]
const THEME_CSS = readStyle('theme.css').replace(/\/\*[\s\S]*?\*\//g, '')
/** Maximum OKLab hue drift of a themed palette colour from its forest colour (same perceived colour). */
const MAX_HUE_DRIFT_DEG = 15
const HEX = /^#[0-9a-f]{6}$/

/** `name: value` of the custom properties declared in the rule with exactly this selector. */
function declared(selector: string): Record<string, string> {
  const escaped = selector.replace(/[[\]"()]/g, '\\$&')
  const body = new RegExp(`(?:^|\\})\\s*${escaped}\\s*\\{([^}]*)\\}`).exec(THEME_CSS)?.[1]
  if (body === undefined) throw new Error(`no ${selector} rule in theme.css`)
  return Object.fromEntries([...body.matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]))
}
const themeSelector = (theme: ThemeName) => `:root[data-theme="${theme}"]`
/** Colours that are maths constants (the cell gradient mixes in white), not theme choices. */
const CONSTANTS = ['white', 'black']

const hue = (hex: string) => {
  const { a, b } = toOklab(hex)
  return (Math.atan2(b, a) * 180) / Math.PI
}
const hueDrift = (x: string, y: string) => {
  const d = Math.abs(hue(x) - hue(y)) % 360
  return Math.min(d, 360 - d)
}

describe('THEMES.forest', () => {
  const forest = THEMES.forest
  it('equals the forest tokens', () => {
    expect(forest.parch).toBe(tokens.parch)
    expect(forest.empty).toBe(tokens.empty)
    expect(forest.dimTarget).toBe(tokens['forest-hi'])
    expect(forest.inkText).toBe('#1b140a')
    expect(forest.creamText).toBe('#fff8e6')
    expect(forest.general).toBe(GENERAL_FOLDER.color)
  })

  it('is the default and its text colours are the contrast constants', () => {
    expect(DEFAULT_THEME).toBe('forest')
    expect(INK_TEXT).toBe(forest.inkText)
    expect(CREAM_TEXT).toBe(forest.creamText)
  })

  it('maps every palette colour to itself', () => {
    expect(Object.keys(forest.palette).sort()).toEqual([...FOLDER_PALETTE].sort())
    for (const c of FOLDER_PALETTE) expect(forest.palette[c]).toBe(c)
  })
})

describe.each(ALL_THEMES)('THEMES.%s against its CSS tokens', (name) => {
  const theme = THEMES[name]
  const css = tokensFor(name, { requireBlock: true })

  it('has the same parchment, empty day, dim target, done surface and text colours as theme.css', () => {
    expect(theme.parch).toBe(css.parch)
    expect(theme.empty).toBe(css.empty)
    expect(theme.dimTarget).toBe(css['forest-hi'])
    expect(theme.done).toBe(css.done)
    expect(theme.inkText).toBe(css['ink-text'])
    expect(theme.creamText).toBe(css['cream-text'])
  })

  it('defines every brush colour and post-it fill as a colour token', () => {
    for (const ref of Object.values(COLOR_VARS)) {
      const token = /^var\(--([\w-]+)\)$/.exec(ref)?.[1] as string
      expect(css[token], `${ref} in ${name}`).toMatch(HEX)
    }
    for (const color of POSTIT_COLORS) expect(css[`postit-${color}`], `${color} in ${name}`).toMatch(HEX)
  })
})

describe.each(NEW_THEMES)('THEMES.%s', (name) => {
  const theme = THEMES[name]

  it('is its own frozen object, not a copy of forest', () => {
    expect(theme).not.toBe(THEMES.forest)
    expect(Object.isFrozen(theme)).toBe(true)
    expect(Object.isFrozen(theme.palette)).toBe(true)
    expect(theme.parch).not.toBe(THEMES.forest.parch)
  })

  it('has a variant of every palette colour: same name, same perceived hue, all different', () => {
    expect(Object.keys(theme.palette).sort()).toEqual([...FOLDER_PALETTE].sort())
    for (const forest of FOLDER_PALETTE) {
      const themed = theme.palette[forest]
      expect(themed, forest).toMatch(HEX)
      expect(FOLDER_COLOR_NAMES[forest], forest).toBeDefined()
      expect(hueDrift(themed, forest), `${forest} -> ${themed}`).toBeLessThanOrEqual(MAX_HUE_DRIFT_DEG)
    }
    expect(new Set(Object.values(theme.palette)).size).toBe(FOLDER_PALETTE.length)
    expect(FOLDER_PALETTE.some((c) => theme.palette[c] !== c)).toBe(true)
  })

  it('has its own General colour', () => {
    expect(theme.general).toMatch(HEX)
    expect(themedFolderColor(GENERAL_FOLDER.color, theme)).toBe(theme.general)
  })
})

describe('theme.css blocks', () => {
  const root = declared(':root')
  const literalColours = Object.keys(root).filter((k) => /#[0-9a-f]{3,8}\b/i.test(root[k]) && !CONSTANTS.includes(k))

  it.each(NEW_THEMES)('the %s block redeclares every literal colour token of :root and leaves the constants alone', (name) => {
    const block = declared(themeSelector(name))
    expect(literalColours.filter((k) => !(k in block))).toEqual([])
    for (const k of CONSTANTS) expect(block[k], k).toBeUndefined()
    expect(Object.keys(block).filter((k) => !(k in root))).toEqual([])
  })

  it('builds the scrim and the panel shadow from tokens, so a theme tunes them in one place', () => {
    for (const k of ['scrim', 'panel-shadow']) {
      expect(root[k], k).not.toMatch(/#[0-9a-f]{3,8}\b/i)
      expect(root[k], k).toMatch(/var\(--/)
    }
    expect(root.scrim).toBe('var(--shade-7)')
  })

  it('defines the moss brush colour (--lo) as the moss green', () => {
    expect(tokens.lo).toBe('#4d6e3a')
  })
})

describe('themedFolderColor', () => {
  it('is the identity on forest for palette colours and General', () => {
    for (const c of [...FOLDER_PALETTE, GENERAL_FOLDER.color]) expect(themedFolderColor(c, THEMES.forest)).toBe(c)
  })
  it('passes a free colour through', () => {
    expect(themedFolderColor('#123456', THEMES.forest)).toBe('#123456')
  })
  it('swaps palette and General for the theme variant', () => {
    const fake = { ...THEMES.forest, general: '#111111', palette: { ...THEMES.forest.palette, [FOLDER_PALETTE[0]]: '#222222' } }
    expect(themedFolderColor(FOLDER_PALETTE[0], fake)).toBe('#222222')
    expect(themedFolderColor(GENERAL_FOLDER.color, fake)).toBe('#111111')
    expect(themedFolderColor('#123456', fake)).toBe('#123456')
  })
  it('ignores the case of a stored hex', () => {
    const fake = { ...THEMES.forest, general: '#111111', palette: { ...THEMES.forest.palette, '#9a3329': '#222222' } }
    expect(themedFolderColor('#9A3329', fake)).toBe('#222222')
    expect(themedFolderColor(GENERAL_FOLDER.color.toUpperCase(), fake)).toBe('#111111')
    expect(themedFolderColor('#ABCDEF', fake)).toBe('#ABCDEF')
  })
})

describe('tokensFor', () => {
  it('forest is the :root set', () => {
    expect(tokensFor('forest')).toEqual(tokens)
  })
})
