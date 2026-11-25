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
  const item = { id: 'a', title: 't', date, folderId: 'general', done: false, createdAt: 1 }
  fake.setItem(KEY, JSON.stringify({ version: 2, folders: [], items: [item] }))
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

describe('validateTitle keeps ZWJ sequences', () => {
  const family = '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}'
  const tech = '\u{1F469}\u200D\u{1F4BB}'
  it('returns ZWJ emoji titles unchanged', () => {
    expect(validateTitle(`${family} familia`)).toEqual({ ok: true, title: `${family} familia` })
    expect(validateTitle(tech)).toEqual({ ok: true, title: tech })
  })
  it('turns newlines and tabs into a single space', () => {
    expect(validateTitle('a\nb')).toEqual({ ok: true, title: 'a b' })
    expect(validateTitle('a \t\r\n b')).toEqual({ ok: true, title: 'a b' })
  })
  it('rejects titles of only invisible characters', () => {
    expect(validateTitle('\u200B\u200D\u200C\u202E\uFEFF').ok).toBe(false)
  })
  it('strips a leading bidi override', () => {
    expect(validateTitle('\u202Eabc')).toEqual({ ok: true, title: 'abc' })
  })
  it('counts code points: a family sequence is 5 code points: 24 pass (120), 25 fail', () => {
    expect(validateTitle(family.repeat(24)).ok).toBe(true)
    expect(validateTitle(family.repeat(25)).ok).toBe(false)
  })
})
