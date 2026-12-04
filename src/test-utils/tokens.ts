import { readStyle } from './cssSource'

export type TokenTheme = 'forest' | 'dark' | 'blue'

const HEX_TOKEN = /--([\w-]+):\s*(#[0-9a-f]{6})\s*;/gi
/** Any `:root` or `:root[data-theme=...]` rule (quotes optional); the selector is captured whole. */
const RULE = /([^{}]*:root[^{}]*)\{([^}]*)\}/g
const COMMENT = /\/\*[\s\S]*?\*\//g
const THEME_ATTR = /\[data-theme=(?:"([\w-]+)"|'([\w-]+)'|([\w-]+))\]/

/** The theme a `:root...` selector is for: null for the plain base `:root`, undefined for anything else. */
const selectorTheme = (selector: string): string | null | undefined => {
  const s = selector.trim()
  if (s === ':root') return null
  const m = /^:root\s*(\[data-theme=[^\]]+\])$/.exec(s)
  const attr = m && THEME_ATTR.exec(m[1])
  return attr ? (attr[1] ?? attr[2] ?? attr[3]) : undefined
}

const hexTokens = (body: string): Record<string, string> =>
  Object.fromEntries([...body.matchAll(HEX_TOKEN)].map((m) => [m[1], m[2]]))

/** Plain-hex tokens of the rules for one theme in `css` (`null` = base `:root`); `found` says whether any such rule exists. */
function blockTokens(css: string, theme: string | null): { found: boolean; tokens: Record<string, string> } {
  let found = false
  let tokens: Record<string, string> = {}
  for (const rule of css.matchAll(RULE)) {
    if (selectorTheme(rule[1]) !== theme) continue
    found = true
    tokens = { ...tokens, ...hexTokens(rule[2]) }
  }
  return { found, tokens }
}

/** The tokens of `theme` in `css`: the base `:root` set overlaid with its `:root[data-theme]` block. */
export function parseThemeTokens(source: string, theme: TokenTheme, opts: { requireBlock?: boolean } = {}): Record<string, string> {
  // A comment before a block would end up in its selector (and one inside could hold a stray token): drop them all.
  const css = source.replace(COMMENT, '')
  const base = blockTokens(css, null).tokens
  if (theme === 'forest') return base
  const themed = blockTokens(css, theme)
  if (!themed.found && opts.requireBlock) throw new Error(`theme.css has no :root[data-theme="${theme}"] block`)
  return { ...base, ...themed.tokens }
}

/** `tokensFor('dark', { requireBlock: true })` throws when the theme's block is missing (use it in per-theme AA tests). */
export const tokensFor = (theme: TokenTheme, opts: { requireBlock?: boolean } = {}): Record<string, string> =>
  parseThemeTokens(readStyle('theme.css'), theme, opts)

/** The forest (default) tokens. */
export const tokens = tokensFor('forest')

/** `var(--name)` becomes the token's hex; any other value is returned as is. */
export const resolveColor = (value: string, theme: Record<string, string> = tokens): string => {
  const ref = /^var\(--([\w-]+)\)$/.exec(value)
  if (!ref) return value
  const hex = theme[ref[1]]
  if (!hex) throw new Error(`token --${ref[1]} is not a plain hex in theme.css`)
  return hex
}
