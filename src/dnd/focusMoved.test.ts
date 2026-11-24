import { focusMovedItem } from './focusMoved'

const html = (s: string) => {
  document.body.innerHTML = s
}
afterEach(() => {
  document.body.innerHTML = ''
})

describe('focusMovedItem', () => {
  it('focuses the moved item in the grid', () => {
    html('<button data-item-id="x" id="grid"></button><button data-item-id="y"></button>')
    focusMovedItem('x')
    expect(document.activeElement?.id).toBe('grid')
  })

  it('focuses a tray chip by its tray id', () => {
    html('<button data-tray-id="x" id="chip"></button>')
    focusMovedItem('x')
    expect(document.activeElement?.id).toBe('chip')
  })

  it('prefers the copy inside the open day panel', () => {
    html('<button data-item-id="x" id="grid"></button><div class="day-panel"><button data-item-id="x" id="panel"></button></div>')
    focusMovedItem('x')
    expect(document.activeElement?.id).toBe('panel')
  })

  it('falls back instead of throwing when the item is gone', () => {
    html('<div role="grid" tabindex="0" id="g"></div>')
    focusMovedItem('missing')
    expect(document.activeElement?.id).toBe('g')
  })
})
