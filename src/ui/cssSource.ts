// @ts-expect-error @types/node is not installed; vitest runs in Node so the module exists.
import { readFileSync } from 'node:fs'

/** Raw text of a stylesheet in `src/styles`, resolved from this file (not from the working directory). */
export function readStyle(name: string): string {
  // `base` in a variable: Vite rewrites a literal `new URL('x', import.meta.url)` into an asset import.
  const base = import.meta.url
  const path = decodeURIComponent(new URL(`../styles/${name}`, base).pathname)
  // On Windows a file URL's path is "/C:/..."; Node wants "C:/...".
  return readFileSync(path.replace(/^\/(?=[A-Za-z]:)/, ''), 'utf8')
}
