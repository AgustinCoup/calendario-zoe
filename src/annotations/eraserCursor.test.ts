import { describe, expect, it } from 'vitest'
import { THEMES, type ThemeName } from '../theme/themes'
import { tokensFor } from '../test-utils/tokens'
import { eraserCursor } from './eraserCursor'

const NAMES: ThemeName[] = ['forest', 'dark', 'blue']
const decode = (cursor: string) => decodeURIComponent(cursor).toLowerCase()

describe.each(NAMES)('eraserCursor(%s)', (name) => {
  const tokens = tokensFor(name, { requireBlock: name !== 'forest' })
  const cursor = decode(eraserCursor(name))

  it('draws its outline, fill and ring with the theme tokens --ink, --cream and --brass2', () => {
    expect(cursor).toContain(`stroke='${tokens.ink}'`)
    expect(cursor).toContain(`fill='${tokens.cream}55'`)
    expect(cursor).toContain(`stroke='${tokens.brass2}'`)
  })

  it('uses no other colour', () => {
    const literals = [...cursor.matchAll(/#[0-9a-f]{6}/g)].map((m) => m[0])
    expect(new Set(literals)).toEqual(new Set([tokens.ink, tokens.cream, tokens.brass2]))
  })

  it('falls back to the cell cursor and is a url() data URI', () => {
    expect(eraserCursor(name)).toMatch(/^url\("data:image\/svg\+xml;utf8,.*"\) 11 11, cell$/)
  })
})

describe('theme name', () => {
  it('every theme object knows its own name', () => {
    for (const name of NAMES) expect(THEMES[name].name).toBe(name)
  })
})
