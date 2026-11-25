import { createLocalItemStorage, STORAGE_KEY_V2 } from './itemStorage'
import { FOLDER_PALETTE, GENERAL_FOLDER } from '../domain/folders'
import { fakeStorage } from '../test-utils/fakeStorage'

const item = { id: 'a', title: 'Comprar pan', date: '2026-11-24', folderId: 'general', done: false, createdAt: 1 }
const work = { id: 'f1', name: 'Trabajo', color: '#35629a', createdAt: 5 }

function loadStatus(items: unknown[], folders: unknown[] = [GENERAL_FOLDER]): string {
  const s = fakeStorage()
  s.setItem(STORAGE_KEY_V2, JSON.stringify({ version: 2, folders, items }))
  return createLocalItemStorage(s).load().status
}

describe('v2 document: folder colour', () => {
  it.each(['red', '', '#fff', '#GGGGGG', '#12345', '#1234567', 'c2b28e'])('treats colour %j as corrupt', (color) => {
    expect(loadStatus([item], [GENERAL_FOLDER, { ...work, color }])).toBe('corrupt')
  })

  it('treats a non-string colour as corrupt', () => {
    expect(loadStatus([item], [GENERAL_FOLDER, { ...work, color: 123 }])).toBe('corrupt')
  })

  it.each([...FOLDER_PALETTE, '#ABCDEF', '#abcdef'])('accepts colour %s', (color) => {
    expect(loadStatus([item], [GENERAL_FOLDER, { ...work, color }])).toBe('ok')
  })
})

describe('v2 document: durationMin', () => {
  it.each([-30, 0, 7.5, 20, 1455, 1440.5, Number.NaN])('treats durationMin %s as corrupt', (durationMin) => {
    expect(loadStatus([{ ...item, durationMin }])).toBe('corrupt')
  })

  it('treats a string durationMin as corrupt', () => {
    expect(loadStatus([{ ...item, durationMin: '30' }])).toBe('corrupt')
  })

  it.each([15, 60, 1440])('accepts durationMin %s', (durationMin) => {
    expect(loadStatus([{ ...item, durationMin }])).toBe('ok')
  })

  it('accepts an absent durationMin', () => {
    expect(loadStatus([item])).toBe('ok')
  })
})
