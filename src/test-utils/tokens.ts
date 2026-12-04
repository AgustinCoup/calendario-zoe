import { readStyle } from './cssSource'

export type TokenTheme = 'forest' | 'dark' | 'blue'

const BLOCK = /:root(?:\[data-theme="(\w+)"\])?\s*\{([^}]*)\}/g
const HEX_TOKEN = /--([\w-]+):\s*(#[0-9a-f]{6})\s*;/gi

/** Plain-hex tokens (`--name: #rrggbb;`) of one `:root` block of theme.css (`null` = the base block). */
const blockTokens = (theme: string | null): Record<string, string> => {
  const css = readStyle('theme.css')
  const entries: [string, string][] = []
  for (const block of css.matchAll(BLOCK)) {
    if ((block[1] ?? null) !== theme) continue
    for (const m of block[2].matchAll(HEX_TOKEN)) entries.push([m[1], m[2]])
  }
  return Object.fromEntries(entries)
}

/** The tokens a theme resolves to: the base `:root` set overlaid with `:root[data-theme="<name>"]`. */
export const tokensFor = (theme: TokenTheme): Record<string, string> => ({ ...blockTokens(null), ...blockTokens(theme) })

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
