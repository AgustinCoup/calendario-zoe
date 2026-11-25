const RANDOM_BYTES = 16
const RADIX = 36
let counter = 0

const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')

/**
 * Unique id. `crypto.randomUUID` only exists in secure contexts (https, localhost): over plain http on a LAN it is
 * undefined, so fall back to `getRandomValues` (available everywhere) and, last, to time + counter + Math.random.
 */
export function newId(): string {
  const c = typeof crypto === 'undefined' ? undefined : crypto
  if (typeof c?.randomUUID === 'function') return c.randomUUID()
  if (typeof c?.getRandomValues === 'function') return hex(c.getRandomValues(new Uint8Array(RANDOM_BYTES)))
  counter += 1
  return `id-${Date.now().toString(RADIX)}-${counter.toString(RADIX)}-${Math.random().toString(RADIX).slice(2, 10)}`
}
