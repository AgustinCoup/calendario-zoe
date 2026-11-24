import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { DEFAULT_STORAGE_KEY } from '../storage/itemStorage'
import { App } from './App'

const RECT = { left: 0, top: 0, width: 1000, height: 500, right: 1000, bottom: 500, x: 0, y: 0, toJSON: () => ({}) }
const NOTES_PREFIX = 'calendario-zoe:notes:v1:'
const BACKUP_SUFFIX = ':corrupt-backup'
const CORRUPT = '{"version":1,"strokes":[BROKEN'

const pad = (n: number) => String(n).padStart(2, '0')
const now = new Date()
const monthKey = `${now.getFullYear()}-${pad(now.getMonth() + 1)}`
const next = new Date(now.getFullYear(), now.getMonth() + 1, 1)
const nextMonthKey = `${next.getFullYear()}-${pad(next.getMonth() + 1)}`

const alerts = () => screen.queryAllByRole('alert')
const annotationAlert = () => alerts().find((a) => a.getAttribute('data-subject') === 'anotaciones')
const layer = () => screen.getByTestId('annotation-layer')
const at = (x: number, y: number) => ({ clientX: x, clientY: y, pointerId: 1, button: 0, buttons: 1, pointerType: 'mouse', isPrimary: true })

function draw() {
  fireEvent.pointerDown(layer(), at(100, 100))
  fireEvent.pointerMove(layer(), at(300, 200))
  fireEvent.pointerUp(layer(), at(300, 200))
}

beforeEach(() => {
  localStorage.clear()
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(RECT)
})
afterEach(() => vi.restoreAllMocks())

describe('annotation storage warnings in the app', () => {
  it('shows no annotation banner while the storage is healthy', () => {
    render(<App />)
    expect(alerts()).toHaveLength(0)
  })

  it('a corrupt month shows the banner in and out of annotate mode, and nothing is overwritten', async () => {
    localStorage.setItem(NOTES_PREFIX + monthKey, CORRUPT)
    render(<App />)
    expect(annotationAlert()).toHaveTextContent(/Las anotaciones de este mes están dañadas/)
    expect(localStorage.getItem(NOTES_PREFIX + monthKey + BACKUP_SUFFIX)).toBe(CORRUPT)

    await userEvent.keyboard('a')
    expect(annotationAlert()).toBeInTheDocument()
    draw()
    expect(layer().querySelectorAll('path')).toHaveLength(1) // kept in memory
    await userEvent.click(screen.getByRole('button', { name: 'Nuevo post-it' }))
    await userEvent.keyboard('texto')
    await userEvent.tab()
    expect(screen.getAllByTestId('postit')).toHaveLength(1)
    expect(localStorage.getItem(NOTES_PREFIX + monthKey)).toBe(CORRUPT) // untouched

    await userEvent.keyboard('{Escape}')
    expect(annotationAlert()).toBeInTheDocument() // visible outside annotate mode too
  })

  it('"Empezar de cero" recovers only that month and then saves what is on screen', async () => {
    localStorage.setItem(NOTES_PREFIX + monthKey, CORRUPT)
    render(<App />)
    await userEvent.keyboard('a')
    draw()
    await userEvent.click(within(annotationAlert()!).getByRole('button', { name: 'Empezar de cero' }))
    expect(annotationAlert()).toBeUndefined()
    const saved = JSON.parse(localStorage.getItem(NOTES_PREFIX + monthKey)!)
    expect(saved.strokes).toHaveLength(1)
    expect(localStorage.getItem(NOTES_PREFIX + monthKey + BACKUP_SUFFIX)).toBe(CORRUPT)
  })

  it('the warning belongs to its month: it goes away in a healthy one and is back in the corrupt one', async () => {
    localStorage.setItem(NOTES_PREFIX + monthKey, CORRUPT)
    render(<App />)
    await userEvent.click(screen.getByRole('button', { name: 'Mes siguiente' }))
    expect(annotationAlert()).toBeUndefined()
    await userEvent.click(screen.getByRole('button', { name: 'Mes anterior' }))
    expect(annotationAlert()).toBeInTheDocument()
    expect(localStorage.getItem(NOTES_PREFIX + nextMonthKey)).toBeNull()
  })

  it('asks for confirmation before discarding unreadable annotations when the backup failed', async () => {
    localStorage.setItem(NOTES_PREFIX + monthKey, CORRUPT)
    const setItem = Storage.prototype.setItem
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, k: string, v: string) {
      if (k.endsWith(BACKUP_SUFFIX)) throw new DOMException('full', 'QuotaExceededError')
      return setItem.call(this, k, v)
    })
    render(<App />)
    expect(annotationAlert()).toHaveTextContent(/no se pudo hacer una copia de respaldo/)
    await userEvent.click(within(annotationAlert()!).getByRole('button', { name: 'Empezar de cero' }))
    expect(annotationAlert()).toBeInTheDocument()
    await userEvent.click(within(annotationAlert()!).getByRole('button', { name: /Sí, borrar/ }))
    expect(annotationAlert()).toBeUndefined()
  })

  it('stacks with the task banner: both are shown, each saying what it is about', () => {
    localStorage.setItem(DEFAULT_STORAGE_KEY, '{not json')
    localStorage.setItem(NOTES_PREFIX + monthKey, CORRUPT)
    render(<App />)
    const [first, second] = alerts()
    expect(alerts()).toHaveLength(2)
    expect(first).toHaveTextContent(/Los datos guardados están dañados/)
    expect(second).toHaveTextContent(/Las anotaciones de este mes/)
    expect(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('a quota error on save shows the full-storage warning for the annotations', async () => {
    const setItem = Storage.prototype.setItem
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, k: string, v: string) {
      if (k.startsWith(NOTES_PREFIX)) throw new DOMException('full', 'QuotaExceededError')
      return setItem.call(this, k, v)
    })
    render(<App />)
    await userEvent.keyboard('a')
    await act(async () => draw())
    expect(annotationAlert()).toHaveTextContent('El almacenamiento está lleno. Tus últimas anotaciones no se guardaron.')
  })
})
