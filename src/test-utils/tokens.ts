import { readStyle } from './cssSource'

/** Plain-hex theme tokens (`--name: #rrggbb;`) read from the real theme.css. */
export const tokens = Object.fromEntries(
  [...readStyle('theme.css').matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})\s*;/gi)].map((m) => [m[1], m[2]]),
) as Record<string, string>

/** `var(--name)` becomes the token's hex; any other value is returned as is. */
export const resolveColor = (value: string): string => {
  const ref = /^var\(--([\w-]+)\)$/.exec(value)
  if (!ref) return value
  const hex = tokens[ref[1]]
  if (!hex) throw new Error(`token --${ref[1]} is not a plain hex in theme.css`)
  return hex
}
