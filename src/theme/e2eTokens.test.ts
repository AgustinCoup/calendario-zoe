// @ts-expect-error @types/node is not installed; vitest runs in Node so the module exists.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { tokensFor } from '../test-utils/tokens'
import type { ThemeName } from './themes'

describe('e2e/themes.spec.ts', () => {
  const spec = readFileSync('e2e/themes.spec.ts', 'utf8') as string
  it.each(['forest', 'dark', 'blue'] as ThemeName[])('expects the real --parch of %s', (name) => {
    const hex = tokensFor(name, { requireBlock: name !== 'forest' }).parch
    expect(spec).toContain(`name: '${name}', radio:`)
    expect(spec).toMatch(new RegExp(`name: '${name}'[^}]*parch: '${hex}'`))
  })
})
