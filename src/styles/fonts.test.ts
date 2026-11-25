// @ts-expect-error @types/node is not installed; vitest runs in Node so the module exists.
import { existsSync, readFileSync } from 'node:fs'
import { readStyle } from '../test-utils/cssSource'

const STYLES = ['base.css', 'day.css', 'tray.css', 'annotations.css', 'postits.css', 'focus.css']
const MIN_TEXT_PX = 12
const read = (path: string): string => readFileSync(path, 'utf8')

describe('typography', () => {
  const theme = readStyle('theme.css')
  const main = read('src/main.tsx')
  const pkg = JSON.parse(read('package.json')) as { dependencies: Record<string, string> }

  it('reads body text in Lora and keeps the old-print face only as the display token', () => {
    expect(theme).toMatch(/--font-body:\s*'Lora'/)
    expect(theme).toMatch(/--font-display:\s*'IM Fell English'/)
  })

  it('names fonts only in theme.css: every other rule goes through a token', () => {
    for (const sheet of STYLES) {
      const css = readStyle(sheet).replace(/\/\*[\s\S]*?\*\//g, '')
      expect(css, sheet).not.toMatch(/font(-family)?:[^;]*['"](Lora|IM Fell English|Cormorant)/)
      expect(css, sheet).not.toMatch(/--font-text/)
    }
  })

  it('loads the Lora weights 400, 500, 600 and italic 400 for latin and latin-ext (accents, ñ)', () => {
    for (const subset of ['latin', 'latin-ext']) {
      for (const face of ['400', '500', '600', '400-italic']) {
        expect(main).toContain(`@fontsource/lora/${subset}-${face}.css`)
        expect(existsSync(`node_modules/@fontsource/lora/${subset}-${face}.css`), `${subset}-${face}`).toBe(true)
      }
    }
  })

  it('has no font package left unused', () => {
    expect(Object.keys(pkg.dependencies).filter((n) => n.startsWith('@fontsource/')).sort()).toEqual([
      '@fontsource/im-fell-english',
      '@fontsource/lora',
    ])
    expect(main).not.toContain('cormorant')
  })

  it(`has no text smaller than ${MIN_TEXT_PX}px`, () => {
    for (const sheet of STYLES) {
      const sizes = [...readStyle(sheet).matchAll(/font-size:\s*(\d+(?:\.\d+)?)px|font:[^;]*?\b(\d+(?:\.\d+)?)px/g)].map((m) => Number(m[1] ?? m[2]))
      for (const size of sizes) expect(size, sheet).toBeGreaterThanOrEqual(MIN_TEXT_PX)
    }
  })
})
