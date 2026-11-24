import { createLocalItemStorage } from './itemStorage'
import type { Item } from '../domain/types'

const KEY = 'calendario-zoe:items:v1'
const item: Item = {
  id: 'a', title: 'Comprar pan', date: '2026-11-24', priority: 'high', done: false, createdAt: 1,
}

function fakeStorage(overrides: Partial<Storage> = {}): Storage {
  const data = new Map<string, string>()
  return {
    get length() { return data.size },
    clear: () => data.clear(),
    getItem: (k: string) => data.get(k) ?? null,
    key: (i: number) => [...data.keys()][i] ?? null,
    removeItem: (k: string) => { data.delete(k) },
    setItem: (k: string, v: string) => { data.set(k, v) },
    ...overrides,
  }
}

describe('createLocalItemStorage', () => {
  it('returns empty when nothing is stored', () => {
    expect(createLocalItemStorage(fakeStorage()).load()).toEqual({ status: 'empty' })
  })

  it('round-trips items wrapped with a version', () => {
    const s = fakeStorage()
    const st = createLocalItemStorage(s)
    expect(st.save([item])).toEqual({ ok: true })
    expect(JSON.parse(s.getItem(KEY)!)).toEqual({ version: 1, items: [item] })
    expect(st.load()).toEqual({ status: 'ok', items: [item] })
  })

  it('flags invalid JSON as corrupt and keeps the raw text via backupCorrupt', () => {
    const s = fakeStorage()
    s.setItem(KEY, '{not json')
    const st = createLocalItemStorage(s)
    const result = st.load()
    expect(result).toEqual({ status: 'corrupt', raw: '{not json' })
    if (result.status === 'corrupt') st.backupCorrupt(result.raw)
    expect(s.getItem(KEY)).toBe('{not json')
    expect(s.getItem(`${KEY}:corrupt-backup`)).toBe('{not json')
  })

  it('flags an item without title as corrupt', () => {
    const s = fakeStorage()
    const { title: _t, ...noTitle } = item
    s.setItem(KEY, JSON.stringify({ version: 1, items: [noTitle] }))
    expect(createLocalItemStorage(s).load().status).toBe('corrupt')
  })

  it('flags an unknown version as corrupt', () => {
    const s = fakeStorage()
    s.setItem(KEY, JSON.stringify({ version: 2, items: [] }))
    expect(createLocalItemStorage(s).load().status).toBe('corrupt')
  })

  it('reports unavailable when reading throws', () => {
    const s = fakeStorage({ getItem: () => { throw new Error('denied') } })
    expect(createLocalItemStorage(s).load()).toEqual({ status: 'unavailable' })
  })

  it('reports quota when setItem throws QuotaExceededError', () => {
    const s = fakeStorage({
      setItem: () => { throw new DOMException('full', 'QuotaExceededError') },
    })
    expect(createLocalItemStorage(s).save([item])).toEqual({ ok: false, reason: 'quota' })
  })

  it('reports unavailable when setItem throws another error', () => {
    const s = fakeStorage({ setItem: () => { throw new Error('denied') } })
    expect(createLocalItemStorage(s).save([item])).toEqual({ ok: false, reason: 'unavailable' })
  })

  it('does not throw if the backup itself cannot be written', () => {
    const s = fakeStorage({ setItem: () => { throw new Error('x') } })
    expect(() => createLocalItemStorage(s).backupCorrupt('raw')).not.toThrow()
  })
})
