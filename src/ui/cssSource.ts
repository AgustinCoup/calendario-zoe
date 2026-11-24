// @ts-expect-error @types/node is not installed; vitest runs in Node so the module exists.
import { readFileSync } from 'node:fs'

/** Raw text of a stylesheet in `src/styles` (tests run from the project root). */
export const readStyle = (name: string): string => readFileSync(`src/styles/${name}`, 'utf8')
