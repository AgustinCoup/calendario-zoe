import { isRealDateKey } from './dates'
import { validateTitle } from './validateTitle'
import { createLocalItemStorage, DEFAULT_STORAGE_KEY as KEY } from '../storage/itemStorage'

function storageAcceptsDate(date: string): boolean {
  const store = new Map<string, string>()
  const fake = {
    get length() { return store.size },
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
  } as Storage
  const item = { id: 'a', title: 't', date, priority: 'low', done: false, createdAt: 1 }
  fake.setItem(KEY, JSON.stringify({ version: 1, items: [item] }))
  return createLocalItemStorage(fake).load().status === 'ok'
}

describe('isRealDateKey and the storage validator agree', () => {
  it.each([
    ['2026-11-24', true],
    ['1900-01-01', true],
    ['9999-12-31', true],
    ['2024-02-29', true],
    ['2026-02-29', false],
    ['0024-11-24', false],
    ['0001-01-01', false],
    ['1899-12-31', false],
    ['2026-13-01', false],
    ['2026-00-10', false],
    ['2026-04-31', false],
    ['2026-1-1', false],
    ['', false],
  ])('%s -> %s', (key, expected) => {
    expect(isRealDateKey(key)).toBe(expected)
    expect(storageAcceptsDate(key)).toBe(expected)
  })
})

describe('validateTitle with invisible characters and emoji', () => {
  it('counts Unicode characters: 120 emoji pass, 121 fail', () => {
    expect(validateTitle('🔥'.repeat(120)).ok).toBe(true)
    expect(validateTitle('🔥'.repeat(121)).ok).toBe(false)
  })
  it('rejects a title made only of zero-width characters', () => {
    expect(validateTitle('​‍⁠').ok).toBe(false)
  })
  it('strips bidi overrides and controls', () => {
    expect(validateTitle('a‮b\u0007c')).toEqual({ ok: true, title: 'abc' })
  })
})
