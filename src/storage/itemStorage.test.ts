import { createLocalItemStorage, STORAGE_KEY_V1, STORAGE_KEY_V2 } from './itemStorage'
import { GENERAL_FOLDER } from '../domain/folders'
import type { Folder, Item } from '../domain/types'
import { fakeStorage } from '../test-utils/fakeStorage'

const KEY = STORAGE_KEY_V2
const BACKUP_KEY = 'calendario-zoe:items:migration-backup-v1'
const item: Item = { id: 'a', title: 'Comprar pan', date: '2026-11-24', folderId: 'general', done: false, createdAt: 1 }
const work: Folder = { id: 'f1', name: 'Trabajo', color: '#35629a', createdAt: 5 }
const doc = (items: unknown[], folders: unknown[] = [GENERAL_FOLDER], extra: Record<string, unknown> = {}) =>
  JSON.stringify({ version: 2, folders, items, ...extra })

describe('createLocalItemStorage', () => {
  it('uses the v2 key by default', () => {
    expect(STORAGE_KEY_V2).toBe('calendario-zoe:items:v2')
    expect(createLocalItemStorage(fakeStorage()).key).toBe(STORAGE_KEY_V2)
  })

  it('returns empty when nothing is stored', () => {
    expect(createLocalItemStorage(fakeStorage()).load()).toEqual({ status: 'empty' })
  })

  it('round-trips items and folders wrapped with version 2', () => {
    const s = fakeStorage()
    const st = createLocalItemStorage(s)
    expect(st.save({ items: [item], folders: [GENERAL_FOLDER, work] })).toEqual({ ok: true })
    expect(JSON.parse(s.getItem(KEY)!)).toEqual({ version: 2, folders: [GENERAL_FOLDER, work], items: [item] })
    expect(st.load()).toEqual({ status: 'ok', items: [item], folders: [GENERAL_FOLDER, work] })
  })

  it('loads a note longer than the form limit exactly as stored', () => {
    const long: Item = { ...item, note: 'n'.repeat(5000) }
    const s = fakeStorage()
    s.setItem(KEY, doc([long]))
    expect(createLocalItemStorage(s).load()).toEqual({ status: 'ok', items: [long], folders: [GENERAL_FOLDER] })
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
    s.setItem(KEY, doc([noTitle]))
    expect(createLocalItemStorage(s).load().status).toBe('corrupt')
  })

  it.each([[1], [3], [99]])('flags version %i in the v2 key as corrupt', (version) => {
    const s = fakeStorage()
    s.setItem(KEY, JSON.stringify({ version, folders: [], items: [] }))
    expect(createLocalItemStorage(s).load().status).toBe('corrupt')
  })

  it('flags a v2 document without folders, or with duplicate folder ids, as corrupt', () => {
    const s = fakeStorage()
    s.setItem(KEY, JSON.stringify({ version: 2, items: [] }))
    expect(createLocalItemStorage(s).load().status).toBe('corrupt')
    s.setItem(KEY, doc([], [work, { ...work }]))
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
    expect(createLocalItemStorage(s).save({ items: [item], folders: [GENERAL_FOLDER] })).toEqual({ ok: false, reason: 'quota' })
  })

  it('reports unavailable when setItem throws another error', () => {
    const s = fakeStorage({ setItem: () => { throw new Error('denied') } })
    expect(createLocalItemStorage(s).save({ items: [item], folders: [GENERAL_FOLDER] })).toEqual({ ok: false, reason: 'unavailable' })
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
      expect(st.save({ items: [item], folders: [GENERAL_FOLDER] })).toEqual({ ok: false, reason: 'unavailable' })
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
    s.setItem(KEY, doc(items))
    return createLocalItemStorage(s).load()
  }

  it.each([
    ['impossible date', { ...item, date: '2026-13-45' }],
    ['non-existent day', { ...item, date: '2026-02-30' }],
    ['bad start', { ...item, start: '25:99' }],
    ['loose start', { ...item, start: '9:5' }],
    ['missing folderId', (({ folderId: _f, ...rest }) => rest)(item)],
  ])('flags %s as corrupt', (_n, bad) => {
    expect(loadWith([bad]).status).toBe('corrupt')
  })

  it('accepts a valid HH:mm start, a duration, an order and a legacyTime', () => {
    expect(loadWith([{ ...item, start: '09:30', durationMin: 45, order: 2, legacyTime: 'tarde' }]).status).toBe('ok')
  })

  it('flags duplicate ids as corrupt', () => {
    expect(loadWith([item, { ...item }]).status).toBe('corrupt')
  })

  it('turns an unknown folderId on a loaded item into general (never orphaned)', () => {
    const loaded = loadWith([{ ...item, folderId: 'vanished' }])
    expect(loaded).toMatchObject({ status: 'ok', items: [{ id: 'a', folderId: 'general' }] })
  })

  it('injects the General folder in memory when the document lacks it', () => {
    const s = fakeStorage()
    s.setItem(KEY, doc([{ ...item, folderId: 'f1' }], [work]))
    const loaded = createLocalItemStorage(s).load()
    expect(loaded).toMatchObject({ status: 'ok', folders: [GENERAL_FOLDER, work], items: [{ folderId: 'f1' }] })
    expect(JSON.parse(s.getItem(KEY)!).folders).toEqual([work]) // nothing written by a load
  })

  it('preserves unknown fields on items and folders through a load/save round-trip', () => {
    const s = fakeStorage()
    s.setItem(KEY, doc([{ ...item, extra: 42 }], [GENERAL_FOLDER, { ...work, icon: 'x' }]))
    const st = createLocalItemStorage(s)
    const loaded = st.load()
    if (loaded.status !== 'ok') throw new Error('expected ok')
    st.save(loaded)
    const saved = JSON.parse(s.getItem(KEY)!)
    expect(saved.items[0].extra).toBe(42)
    expect(saved.folders[1].icon).toBe('x')
  })

  it('preserves unknown TOP-LEVEL fields through a load/save round-trip', () => {
    const s = fakeStorage()
    s.setItem(KEY, doc([item], [GENERAL_FOLDER], { settings: { theme: 'x' } }))
    const st = createLocalItemStorage(s)
    const loaded = st.load()
    if (loaded.status !== 'ok') throw new Error('expected ok')
    st.save(loaded)
    expect(JSON.parse(s.getItem(KEY)!)).toEqual({
      version: 2, folders: [GENERAL_FOLDER], items: [item], settings: { theme: 'x' },
    })
  })

  it('forgets the extra fields once the key is gone, so they are not written back', () => {
    const s = fakeStorage()
    s.setItem(KEY, doc([item], [GENERAL_FOLDER], { settings: 1 }))
    const st = createLocalItemStorage(s)
    st.load()
    s.removeItem(KEY)
    expect(st.load().status).toBe('empty')
    st.save({ items: [item], folders: [GENERAL_FOLDER] })
    expect(JSON.parse(s.getItem(KEY)!)).toEqual({ version: 2, folders: [GENERAL_FOLDER], items: [item] })
  })

  it('still flags a newer version as corrupt with extra top-level fields', () => {
    const s = fakeStorage()
    s.setItem(KEY, JSON.stringify({ version: 3, items: [], folders: [], settings: 1 }))
    expect(createLocalItemStorage(s).load().status).toBe('corrupt')
  })
})

describe('v1 to v2 migration on load', () => {
  const v1Doc = JSON.stringify({
    version: 1,
    settings: 'keep',
    items: [
      { id: 'a', title: 'A', date: '2026-11-24', priority: 'high', time: '9:5', done: false, createdAt: 1 },
      { id: 'b', title: 'B', date: null, priority: 'low', done: true, createdAt: 2, extra: 1 },
    ],
  })
  const seeded = (overrides: Partial<Storage> = {}) => {
    const s = fakeStorage()
    s.setItem(STORAGE_KEY_V1, v1Doc)
    return Object.assign(s, overrides)
  }
  const allKeys = (s: Storage) => [...Array(s.length).keys()].map((i) => s.key(i)!).sort()

  it('backs up the v1 document, then writes v2, and leaves the v1 document in place', () => {
    const s = seeded()
    const loaded = createLocalItemStorage(s).load()
    expect(loaded).toMatchObject({ status: 'ok', folders: [GENERAL_FOLDER] })
    if (loaded.status !== 'ok') throw new Error('expected ok')
    expect(loaded.issue).toBeUndefined()
    expect(loaded.items).toEqual([
      { id: 'a', title: 'A', date: '2026-11-24', start: '09:05', folderId: 'general', done: false, createdAt: 1 },
      { id: 'b', title: 'B', date: null, folderId: 'general', done: true, createdAt: 2, extra: 1, order: 0 },
    ])
    expect(s.getItem(BACKUP_KEY)).toBe(v1Doc)
    expect(s.getItem(STORAGE_KEY_V1)).toBe(v1Doc)
    expect(JSON.parse(s.getItem(KEY)!)).toEqual({
      version: 2, settings: 'keep', folders: [GENERAL_FOLDER], items: loaded.items,
    })
  })

  it('writes the backup before the v2 document', () => {
    const s = seeded()
    const writes: string[] = []
    const real = s.setItem
    s.setItem = (k, v) => { writes.push(k); real.call(s, k, v) }
    createLocalItemStorage(s).load()
    expect(writes).toEqual([BACKUP_KEY, KEY])
  })

  it('never overwrites an existing backup: it writes a timestamped one instead', () => {
    const s = seeded()
    s.setItem(BACKUP_KEY, 'an older backup')
    createLocalItemStorage(s).load()
    expect(s.getItem(BACKUP_KEY)).toBe('an older backup')
    const stamped = allKeys(s).filter((k) => k.startsWith(`${BACKUP_KEY}:`))
    expect(stamped).toHaveLength(1)
    expect(stamped[0]).toMatch(/:\d+$/)
    expect(s.getItem(stamped[0])).toBe(v1Doc)
    expect(s.getItem(KEY)).not.toBeNull()
  })

  it('ignores the v1 document once a v2 key exists, even when v2 is corrupt', () => {
    const s = seeded()
    s.setItem(KEY, '{broken')
    expect(createLocalItemStorage(s).load()).toEqual({ status: 'corrupt', raw: '{broken' })
    expect(allKeys(s)).toEqual([KEY, STORAGE_KEY_V1].sort())
    s.setItem(KEY, doc([item]))
    expect(createLocalItemStorage(s).load()).toMatchObject({ status: 'ok', items: [item] })
    expect(s.getItem(BACKUP_KEY)).toBeNull()
  })

  it('does not migrate again on the next load', () => {
    const s = seeded()
    createLocalItemStorage(s).load()
    const before = allKeys(s)
    const loaded = createLocalItemStorage(s).load()
    expect(loaded.status).toBe('ok')
    expect(allKeys(s)).toEqual(before)
  })

  it('on backup failure migrates in memory only and writes NOTHING to either key', () => {
    const writes: string[] = []
    const s = seeded({ setItem: (k: string) => { writes.push(k); throw new DOMException('full', 'QuotaExceededError') } })
    const loaded = createLocalItemStorage(s).load()
    expect(loaded).toMatchObject({ status: 'ok', issue: 'migration-backup-failed' })
    if (loaded.status !== 'ok') throw new Error('expected ok')
    expect(loaded.items).toHaveLength(2)
    expect(loaded.items[0]).toMatchObject({ start: '09:05', folderId: 'general' })
    expect(s.getItem(KEY)).toBeNull()
    expect(s.getItem(STORAGE_KEY_V1)).toBe(v1Doc)
    expect(writes).not.toContain(KEY)
  })

  it('reports a quota issue when the v2 write fails after the backup succeeded', () => {
    const s = seeded()
    const real = s.setItem
    s.setItem = (k, v) => {
      if (k === KEY) throw new DOMException('full', 'QuotaExceededError')
      real.call(s, k, v)
    }
    const loaded = createLocalItemStorage(s).load()
    expect(loaded).toMatchObject({ status: 'ok', issue: 'quota' })
    expect(s.getItem(BACKUP_KEY)).toBe(v1Doc)
  })

  it('reports an unavailable issue for any other v2 write failure after the backup', () => {
    const s = seeded()
    const real = s.setItem
    s.setItem = (k, v) => {
      if (k === KEY) throw new Error('denied')
      real.call(s, k, v)
    }
    expect(createLocalItemStorage(s).load()).toMatchObject({ status: 'ok', issue: 'unavailable' })
  })

  const v1WithExtra = (extra: Record<string, unknown>) =>
    JSON.stringify({ version: 1, items: [{ id: 'a', title: 'A', date: '2026-11-24', priority: 'high', done: false, createdAt: 1, ...extra }] })

  it.each([
    ['invalid JSON', '{nope'],
    ['an invalid v1 document', JSON.stringify({ version: 1, items: [{ id: 'a' }] })],
    ['a v1-key document of a newer version', JSON.stringify({ version: 3, items: [] })],
    // Unknown v1 fields that collide with v2 ones would make the migrated document fail its own schema on the next load.
    ['a v1 item with a bad unknown start', v1WithExtra({ start: 5 })],
    ['a v1 item with a bad unknown durationMin', v1WithExtra({ durationMin: 7 })],
    ['a timed v1 item with a bad unknown order', v1WithExtra({ time: '09:00', order: 'x' })],
    ['a v1 item with a bad unknown legacyTime', v1WithExtra({ legacyTime: 3 })],
  ])('flags %s in the v1 key as corrupt and writes nothing (never partially migrated)', (_n, raw) => {
    const s = fakeStorage()
    s.setItem(STORAGE_KEY_V1, raw)
    expect(createLocalItemStorage(s).load()).toEqual({ status: 'corrupt', raw })
    expect(allKeys(s)).toEqual([STORAGE_KEY_V1])
  })

  it('reports unavailable when the v1 key cannot be read', () => {
    const s = fakeStorage({ getItem: (k: string) => { if (k === STORAGE_KEY_V1) throw new Error('x'); return null } })
    expect(createLocalItemStorage(s).load()).toEqual({ status: 'unavailable' })
  })

  it('migrates an empty v1 document into an empty v2 one', () => {
    const s = fakeStorage()
    s.setItem(STORAGE_KEY_V1, JSON.stringify({ version: 1, items: [] }))
    expect(createLocalItemStorage(s).load()).toEqual({ status: 'ok', items: [], folders: [GENERAL_FOLDER] })
    expect(JSON.parse(s.getItem(KEY)!)).toEqual({ version: 2, folders: [GENERAL_FOLDER], items: [] })
  })
})
