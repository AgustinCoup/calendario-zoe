import { createItem } from '../state/itemsReducer'
import { newId } from './id'

afterEach(() => vi.unstubAllGlobals())

describe('newId', () => {
  it('uses randomUUID when there is one', () => {
    vi.stubGlobal('crypto', { randomUUID: () => 'uuid-1' })
    expect(newId()).toBe('uuid-1')
  })

  it('falls back to getRandomValues without randomUUID (insecure origin)', () => {
    vi.stubGlobal('crypto', { getRandomValues: (a: Uint8Array) => a.fill(255) })
    expect(newId()).toBe('ff'.repeat(16))
  })

  it('falls back to time + counter without any crypto, and never repeats', () => {
    vi.stubGlobal('crypto', undefined)
    const ids = new Set(Array.from({ length: 500 }, () => newId()))
    expect(ids.size).toBe(500)
  })

  it('createItem works with randomUUID undefined', () => {
    vi.stubGlobal('crypto', { getRandomValues: (a: Uint8Array) => a.fill(1) })
    expect(createItem({ title: 'x', date: null, folderId: 'general' }, []).id).toBe('01'.repeat(16))
  })
})
