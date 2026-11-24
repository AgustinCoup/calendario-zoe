export const MAX_TITLE_LENGTH = 120

export type TitleResult = { ok: true; title: string } | { ok: false; error: string }

/** Trims the raw title; it must be non-empty and at most 120 characters. */
export function validateTitle(raw: string): TitleResult {
  const title = raw.trim()
  if (title.length === 0) return { ok: false, error: 'El título es obligatorio.' }
  if (title.length > MAX_TITLE_LENGTH) {
    return { ok: false, error: `El título admite como máximo ${MAX_TITLE_LENGTH} caracteres.` }
  }
  return { ok: true, title }
}
