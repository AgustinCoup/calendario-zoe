export const MAX_TITLE_LENGTH = 120

export type TitleResult = { ok: true; title: string } | { ok: false; error: string }

// Invisible characters (zero-width, bidi overrides) and control characters.
const INVISIBLE = /[\p{Cf}\p{Cc}]/gu

/**
 * Removes invisible/control characters and trims; the result must be non-empty
 * and at most 120 Unicode characters.
 */
export function validateTitle(raw: string): TitleResult {
  const title = raw.replace(INVISIBLE, '').trim()
  if (title.length === 0) return { ok: false, error: 'El título es obligatorio.' }
  if (Array.from(title).length > MAX_TITLE_LENGTH) {
    return { ok: false, error: `El título admite como máximo ${MAX_TITLE_LENGTH} caracteres.` }
  }
  return { ok: true, title }
}
