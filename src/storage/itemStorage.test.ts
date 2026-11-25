import { createLocalItemStorage } from './itemStorage'
import type { Item } from '../domain/types'
import { fakeStorage } from '../test-utils/fakeStorage'

const KEY = 'calendario-zoe:items:v1'
const item: Item = {
  id: 'a', title: 'Comprar pan', date: '2026-11-24', priority: 'high', done: false, createdAt: 1,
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

  it('loads a note longer than the form limit exactly as stored', () => {
    const long: Item = { ...item, note: 'n'.repeat(5000) }
    const s = fakeStorage()
    s.setItem(KEY, JSON.stringify({ version: 1, items: [long] }))
    expect(createLocalItemStorage(s).load()).toEqual({ status: 'ok', items: [long] })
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

  it('returns unavailable/false instead of throwing when the global storage is blocked', () => {
    const spy = vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError')
    })
    try {
      const st = createLocalItemStorage()
      expect(st.load()).toEqual({ status: 'unavailable' })
      expect(st.save([item])).toEqual({ ok: false, reason: 'unavailable' })
      expect(st.backupCorrupt('x')).toBe(false)
    } finally {
      spy.mockRestore()
    }
  })

  it('backupCorrupt returns true when stored and false when it fails', () => {
    expect(createLocalItemStorage(fakeStorage()).backupCorrupt('raw')).toBe(true)
    const full = fakeStorage({ setItem: () => { throw new Error('x') } })
    expect(createLocalItemStorage(full).backupCorrupt('raw')).toBe(false)
  })

  it('keeps both copies for two different corruption events', () => {
    const s = fakeStorage()
    const st = createLocalItemStorage(s)
    st.backupCorrupt('first')
    st.backupCorrupt('second')
    const copies = [...Array(s.length).keys()].map((i) => s.getItem(s.key(i)!))
    expect(copies.sort()).toEqual(['first', 'second'])
  })

  it('keeps a single copy for the same corruption seen twice', () => {
    const s = fakeStorage()
    const st = createLocalItemStorage(s)
    st.backupCorrupt('same')
    st.backupCorrupt('same')
    expect(s.length).toBe(1)
    st.backupCorrupt('other')
    st.backupCorrupt('other')
    expect(s.length).toBe(2)
  })

  const loadWith = (items: unknown[]) => {
    const s = fakeStorage()
    s.setItem(KEY, JSON.stringify({ version: 1, items }))
    return createLocalItemStorage(s).load()
  }

  it.each([
    ['impossible date', { ...item, date: '2026-13-45' }],
    ['non-existent day', { ...item, date: '2026-02-30' }],
    ['bad time', { ...item, time: '25:99' }],
  ])('flags %s as corrupt', (_n, bad) => {
    expect(loadWith([bad]).status).toBe('corrupt')
  })

  it('accepts a valid HH:mm time', () => {
    expect(loadWith([{ ...item, time: '09:30' }]).status).toBe('ok')
  })

  it('flags duplicate ids as corrupt', () => {
    expect(loadWith([item, { ...item }]).status).toBe('corrupt')
  })

  it('preserves unknown fields through a load/save round-trip', () => {
    const s = fakeStorage()
    s.setItem(KEY, JSON.stringify({ version: 1, items: [{ ...item, extra: 42 }] }))
    const st = createLocalItemStorage(s)
    const loaded = st.load()
    if (loaded.status !== 'ok') throw new Error('expected ok')
    st.save(loaded.items)
    expect(JSON.parse(s.getItem(KEY)!).items[0].extra).toBe(42)
  })

  it('preserves unknown TOP-LEVEL fields through a load/save round-trip', () => {
    const s = fakeStorage()
    s.setItem(KEY, JSON.stringify({ version: 1, items: [item], settings: { theme: 'x' } }))
    const st = createLocalItemStorage(s)
    const loaded = st.load()
    if (loaded.status !== 'ok') throw new Error('expected ok')
    st.save(loaded.items)
    expect(JSON.parse(s.getItem(KEY)!)).toEqual({ version: 1, items: [item], settings: { theme: 'x' } })
  })

  it('forgets the extra fields once the key is gone, so they are not written back', () => {
    const s = fakeStorage()
    s.setItem(KEY, JSON.stringify({ version: 1, items: [item], settings: 1 }))
    const st = createLocalItemStorage(s)
    st.load()
    s.removeItem(KEY)
    expect(st.load().status).toBe('empty')
    st.save([item])
    expect(JSON.parse(s.getItem(KEY)!)).toEqual({ version: 1, items: [item] })
  })

  it('still flags a newer version as corrupt with extra top-level fields', () => {
    const s = fakeStorage()
    s.setItem(KEY, JSON.stringify({ version: 2, items: [], settings: 1 }))
    expect(createLocalItemStorage(s).load().status).toBe('corrupt')
  })
})
