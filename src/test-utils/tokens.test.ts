import { parseThemeTokens, tokensFor } from './tokens'

const css = (selector: string) => `:root { --a: #111111; --b: #222222; }\n${selector} { --b: #333333; --c: #444444; }`

describe('parseThemeTokens', () => {
  it.each([':root[data-theme="dark"]', ":root[data-theme='dark']", ':root[data-theme=dark]', ':root[data-theme="dark"] '])(
    'overlays the themed block (%s): overrides one token and adds another',
    (selector) => {
      expect(parseThemeTokens(css(selector), 'dark')).toEqual({ a: '#111111', b: '#333333', c: '#444444' })
    },
  )

  it('forest is the base block only, and another theme block does not leak in', () => {
    expect(parseThemeTokens(css(':root[data-theme="dark"]'), 'forest')).toEqual({ a: '#111111', b: '#222222' })
    expect(parseThemeTokens(css(':root[data-theme="blue"]'), 'dark')).toEqual({ a: '#111111', b: '#222222' })
  })

  it('throws for a missing block only when it is required', () => {
    expect(parseThemeTokens(css(':root[data-theme="blue"]'), 'dark')).toBeDefined()
    expect(() => parseThemeTokens(css(':root[data-theme="blue"]'), 'dark', { requireBlock: true })).toThrow(/dark/)
  })

  it('a block the parser cannot read counts as missing, not as forest', () => {
    for (const selector of ['html[data-theme=dark]', ':root[data-theme="dark"], :root[data-theme="blue"]']) {
      expect(() => parseThemeTokens(css(selector), 'dark', { requireBlock: true }), selector).toThrow()
    }
  })

  it('forest never needs a themed block', () => {
    expect(parseThemeTokens(':root { --a: #111111; }', 'forest', { requireBlock: true })).toEqual({ a: '#111111' })
  })

  it('reads a block preceded by a comment, and ignores tokens that are only in comments', () => {
    const commented = `/* base */\n:root { --a: #111111; /* --z: #999999; */ }\n/* "Oscuro": {dark} */\n:root[data-theme="dark"] { --b: #333333; }`
    expect(parseThemeTokens(commented, 'dark', { requireBlock: true })).toEqual({ a: '#111111', b: '#333333' })
  })
})

describe('tokensFor on the real theme.css', () => {
  it('reads the forest tokens', () => {
    expect(tokensFor('forest').parch).toBe('#e2d4ad')
  })
})
