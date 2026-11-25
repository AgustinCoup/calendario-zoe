export const MAX_TITLE_LENGTH = 120
/** A task's note holds at most this many Unicode code points (the form and the reducer cut at it). */
export const NOTE_MAX_LENGTH = 1000

export type TitleResult = { ok: true; title: string } | { ok: false; error: string }

// Stripped from the stored title. U+200C/U+200D (ZWNJ/ZWJ) are kept on purpose:
// emoji ZWJ sequences and several scripts depend on them.
const STRIPPED = /[​‎‏‪-‮⁠⁦-⁩﻿]/g
const CONTROLS = /\p{Cc}/gu
// For the emptiness check only: anything invisible or blank.
const BLANK = /[\p{Cf}\p{Cc}\s]/gu

/**
 * Cleans the raw title (invisible/bidi characters removed, whitespace runs
 * collapsed to one space, trimmed). It must contain something visible and be at
 * most 120 Unicode code points.
 */
export function validateTitle(raw: string): TitleResult {
  if (raw.replace(BLANK, '').length === 0) return { ok: false, error: 'El título es obligatorio.' }
  const title = raw.replace(STRIPPED, '').replace(/\s+/g, ' ').replace(CONTROLS, '').trim()
  if (Array.from(title).length > MAX_TITLE_LENGTH) {
    return { ok: false, error: `El título admite como máximo ${MAX_TITLE_LENGTH} caracteres.` }
  }
  return { ok: true, title }
}

export const codePointCount = (text: string): number => {
  let count = 0
  for (const _ of text) count++
  return count
}

/** Cuts `text` to `max` code points (never inside a surrogate pair); shorter text comes back as is. */
export function clipToCodePoints(text: string, max: number): string {
  // A string of `max` or fewer UTF-16 units has at most `max` code points.
  if (text.length <= max) return text
  const points = Array.from(text)
  return points.length <= max ? text : points.slice(0, max).join('')
}

export const clipNote = (note: string): string => clipToCodePoints(note, NOTE_MAX_LENGTH)
