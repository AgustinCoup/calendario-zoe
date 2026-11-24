export const MAX_TITLE_LENGTH = 120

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
