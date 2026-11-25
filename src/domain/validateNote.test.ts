import { NOTE_MAX_LENGTH, clipNote, clipToCodePoints, codePointCount } from './validateTitle'

describe('note limit', () => {
  it('is 1000 code points', () => {
    expect(NOTE_MAX_LENGTH).toBe(1000)
  })

  it('keeps a note at the limit and cuts a longer one', () => {
    expect(clipNote('a'.repeat(1000))).toHaveLength(1000)
    expect(clipNote('a'.repeat(1500))).toBe('a'.repeat(1000))
  })

  it('counts by code points, not UTF-16 units, and never splits a pair', () => {
    const emoji = '😀'.repeat(1000) // 2000 UTF-16 units, 1000 code points
    expect(codePointCount(emoji)).toBe(1000)
    expect(clipNote(emoji)).toBe(emoji)
    const clipped = clipNote(`${emoji}😀x`)
    expect(codePointCount(clipped)).toBe(1000)
    expect(clipped.endsWith('😀')).toBe(true)
  })

  it('clips to any limit and returns short text untouched', () => {
    expect(clipToCodePoints('abc', 2)).toBe('ab')
    expect(clipToCodePoints('abc', 5)).toBe('abc')
  })
})
