import { listStyles, readStyle } from '../test-utils/cssSource'

const NO_COMMENTS = /\/\*[\s\S]*?\*\//g
/** Hex literals of 3, 4, 6 or 8 digits, and the rgb/rgba/hsl functions. */
const LITERAL = /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?)\(/g
const literalsIn = (name: string): string[] => readStyle(name).replace(NO_COMMENTS, '').match(LITERAL) ?? []

const sheets = listStyles().filter((f) => f !== 'theme.css')

describe('colours live in theme.css only', () => {
  it('finds the stylesheets to scan', () => {
    expect(sheets.length).toBeGreaterThanOrEqual(10)
  })

  it.each(sheets)('%s has no colour literal', (name) => {
    expect(literalsIn(name)).toEqual([])
  })
})
