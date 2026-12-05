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

  it('reads body text in Lora by default and keeps the old-print face only as the display token', () => {
    expect(theme).toMatch(/--font-body:\s*'Lora', Georgia, serif;/)
    expect(theme).toMatch(/--font-display:\s*'IM Fell English'/)
  })

  it('switches the body token per data-font and never touches the display token', () => {
    const block = (font: string) => new RegExp(`:root\\[data-font="${font}"\\]\\s*\\{([^}]*)\\}`).exec(theme)?.[1] ?? ''
    expect(block('literata')).toMatch(/--font-body:\s*'Literata', Georgia, serif;/)
    expect(block('atkinson')).toMatch(/--font-body:\s*'Atkinson Hyperlegible', Verdana, sans-serif;/)
    for (const font of ['literata', 'atkinson']) expect(block(font), font).not.toContain('--font-display')
    expect(theme).not.toMatch(/data-font="lora"/)
  })

  it('keeps the picker previews equal to the stacks --font-body switches between', () => {
    const preview = (name: string) => new RegExp(`--font-${name}:\\s*([^;]+);`).exec(theme)?.[1]
    expect(theme).toContain(`--font-body: ${preview('lora')};`)
    expect(theme).toContain(`--font-body: ${preview('literata')};`)
    expect(theme).toContain(`--font-body: ${preview('atkinson')};`)
  })

  it('names fonts only in theme.css: every other rule goes through a token', () => {
    for (const sheet of STYLES) {
      const css = readStyle(sheet).replace(/\/\*[\s\S]*?\*\//g, '')
      expect(css, sheet).not.toMatch(/font(-family)?:[^;]*['"](Lora|Literata|Atkinson|IM Fell English|Cormorant)/)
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

  it.each([
    { pkg: 'literata', faces: ['400', '500', '600', '400-italic'] },
    { pkg: 'atkinson-hyperlegible', faces: ['400', '700', '400-italic'] },
  ])('loads $pkg in $faces for latin and latin-ext', ({ pkg, faces }) => {
    for (const subset of ['latin', 'latin-ext']) {
      for (const face of faces) {
        expect(main).toContain(`@fontsource/${pkg}/${subset}-${face}.css`)
        expect(existsSync(`node_modules/@fontsource/${pkg}/${subset}-${face}.css`), `${pkg} ${subset}-${face}`).toBe(true)
      }
    }
  })

  it('has no font package left unused', () => {
    expect(Object.keys(pkg.dependencies).filter((n) => n.startsWith('@fontsource/')).sort()).toEqual([
      '@fontsource/atkinson-hyperlegible',
      '@fontsource/im-fell-english',
      '@fontsource/literata',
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
