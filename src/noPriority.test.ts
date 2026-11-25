/**
 * The only non-test module allowed to name the old field: the v1 -> v2 migration has to read `priority` to drop it
 * (spec tanda 2 §3, §11.10).
 */
const ALLOWED = new Set(['./storage/migrate.ts'])

const sources = import.meta.glob(['./**/*.{ts,tsx,css}', '!./**/*.test.{ts,tsx}'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

describe('priorities are gone from the source', () => {
  it('reads the source files (guards against an empty glob)', () => {
    expect(Object.keys(sources)).toContain('./storage/migrate.ts')
    expect(Object.keys(sources).length).toBeGreaterThan(50)
  })

  it('names no priority outside the migration', () => {
    const offenders = Object.entries(sources)
      .filter(([path, text]) => !ALLOWED.has(path) && /priorit/i.test(text))
      .map(([path]) => path)
    expect(offenders).toEqual([])
  })

  it('no longer has the priority palette module', () => {
    expect(Object.keys(sources).some((p) => p.endsWith('priorityPalette.ts'))).toBe(false)
  })
})
