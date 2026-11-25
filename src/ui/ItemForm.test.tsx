import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { validateTitle } from '../domain/validateTitle'
import { contrastRatio } from './heatColors'
import { ItemForm } from './ItemForm'
import { PRIORITY_TAG, UNPRESSED_BUTTON } from './priorityPalette'
import { resolveColor } from '../test-utils/tokens'

function setup(props: Partial<React.ComponentProps<typeof ItemForm>> = {}) {
  const onSubmit = vi.fn()
  const onCancel = vi.fn()
  render(<ItemForm defaultDate="2026-11-24" onSubmit={onSubmit} onCancel={onCancel} {...props} />)
  return { onSubmit, onCancel }
}
const titleField = () => screen.getByLabelText('Título')
const submit = () => userEvent.click(screen.getByRole('button', { name: 'Guardar' }))

describe('validateTitle', () => {
  it('trims and accepts', () => {
    expect(validateTitle('  hola  ')).toEqual({ ok: true, title: 'hola' })
  })
  it('rejects empty and whitespace-only', () => {
    expect(validateTitle('').ok).toBe(false)
    expect(validateTitle('   \n ').ok).toBe(false)
  })
  it('accepts 120 and rejects 300 characters', () => {
    expect(validateTitle('a'.repeat(120)).ok).toBe(true)
    const r = validateTitle('a'.repeat(300))
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toMatch(/120/)
  })
})

describe('ItemForm invalid field focus', () => {
  it('focuses the title when it is the invalid one', async () => {
    setup()
    screen.getByLabelText('Fecha').focus()
    await submit()
    expect(titleField()).toHaveFocus()
  })

  it('focuses the date when only the date is invalid', async () => {
    setup()
    await userEvent.type(titleField(), 'Tarea')
    fireEvent.change(screen.getByLabelText('Fecha'), { target: { value: '1800-01-01' } })
    titleField().focus()
    await submit()
    expect(screen.getByLabelText('Fecha')).toHaveFocus()
    expect(screen.getByLabelText('Fecha')).toHaveAttribute('aria-invalid', 'true')
  })

  it('goes to the first invalid field in form order when several fail', async () => {
    setup()
    fireEvent.change(screen.getByLabelText('Fecha'), { target: { value: '1800-01-01' } })
    screen.getByLabelText('Fecha').focus()
    await submit()
    expect(titleField()).toHaveFocus()
  })

  it('moves no focus when everything is valid', async () => {
    const { onSubmit } = setup()
    await userEvent.type(titleField(), 'Tarea')
    await submit()
    expect(onSubmit).toHaveBeenCalled()
  })
})

describe('ItemForm note limit', () => {
  const noteField = () => screen.getByLabelText('Nota') as HTMLTextAreaElement

  it('shows a counter that follows the text', async () => {
    setup()
    expect(screen.getByText('0/1000')).toBeInTheDocument()
    await userEvent.type(noteField(), 'hola')
    expect(screen.getByText('4/1000')).toBeInTheDocument()
  })

  it('cuts a pasted text at once, by code points', () => {
    setup()
    fireEvent.change(noteField(), { target: { value: '😀'.repeat(1200) } })
    expect(noteField().value).toBe('😀'.repeat(1000))
    expect(screen.getByText('1000/1000')).toBeInTheDocument()
  })

  it('submits at most 1000 code points', async () => {
    const { onSubmit } = setup()
    await userEvent.type(titleField(), 'T')
    fireEvent.change(noteField(), { target: { value: 'x'.repeat(2000) } })
    await submit()
    expect(onSubmit.mock.calls[0][0].note).toHaveLength(1000)
  })

  it('shows an existing longer note as it is until it is edited, and counts it', () => {
    setup({ initial: { id: 'a', title: 'T', note: 'y'.repeat(1500), date: null, priority: 'low', done: false, createdAt: 1 } })
    expect(noteField().value).toHaveLength(1500)
    expect(screen.getByText('1500/1500')).toBeInTheDocument()
  })

  const longItem = (len: number) => ({
    id: 'a', title: 'T', note: 'abcdefghij'.repeat(len / 10), date: null, priority: 'low' as const, done: false, createdAt: 1,
  })

  it('a title-only edit keeps a 1500-character note whole', async () => {
    const { onSubmit } = setup({ initial: longItem(1500) })
    await userEvent.type(titleField(), 'x')
    await submit()
    expect(onSubmit.mock.calls[0][0].note).toHaveLength(1500)
  })

  it('deleting one character in the middle of a 1500-character note keeps the tail', () => {
    const initial = longItem(1500)
    const { onSubmit } = setup({ initial })
    const edited = initial.note.slice(0, 700) + initial.note.slice(701)
    fireEvent.change(noteField(), { target: { value: edited } })
    expect(noteField().value).toBe(edited)
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(onSubmit.mock.calls[0][0].note).toBe(edited)
  })

  it('typing beyond the limit on a short note is still clipped', () => {
    setup()
    fireEvent.change(noteField(), { target: { value: 'x'.repeat(1200) } })
    expect(noteField().value).toHaveLength(1000)
  })

  it('does not lengthen a long note past its opening length', () => {
    setup({ initial: longItem(1500) })
    fireEvent.change(noteField(), { target: { value: `${noteField().value}zzzz` } })
    expect(noteField().value).toHaveLength(1500)
  })

  it('explains politely that an already-long note cannot grow, only while it sits at its length', () => {
    const initial = longItem(1500)
    setup({ initial })
    const hint = () => document.querySelector('.note-warning') as HTMLElement
    expect(hint()).toHaveAttribute('aria-live', 'polite')
    expect(hint()).toHaveTextContent('Esta nota ya superaba 1000 caracteres: no se puede alargar más')
    fireEvent.change(noteField(), { target: { value: initial.note.slice(1) } })
    expect(screen.getByText('1499/1500')).toBeInTheDocument()
    expect(hint()).toHaveTextContent('')
  })

  it('shows no hint for a short note', () => {
    setup()
    fireEvent.change(noteField(), { target: { value: 'x'.repeat(1200) } })
    expect(document.querySelector('.note-warning')).toHaveTextContent('')
  })

  it('the counter is a polite status only at the limit', () => {
    setup()
    fireEvent.change(noteField(), { target: { value: 'x'.repeat(1000) } })
    expect(screen.getByText('1000/1000')).toHaveAttribute('role', 'status')
  })
})

describe('ItemForm', () => {
  it('is a named dialog with focus on the title', () => {
    setup()
    expect(screen.getByRole('dialog', { name: 'Nueva tarea' })).toBeInTheDocument()
    expect(titleField()).toHaveFocus()
  })

  it('shows an error and does not submit with an empty or blank title', async () => {
    const { onSubmit } = setup()
    await submit()
    expect(screen.getByRole('alert')).toHaveTextContent('obligatorio')
    await userEvent.type(titleField(), '   ')
    await submit()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('rejects 300 characters with the 120 message and accepts 120', async () => {
    const { onSubmit } = setup()
    fireEvent.change(titleField(), { target: { value: 'x'.repeat(300) } })
    await submit()
    expect(screen.getByRole('alert')).toHaveTextContent('120')
    expect(onSubmit).not.toHaveBeenCalled()
    fireEvent.change(titleField(), { target: { value: 'x'.repeat(120) } })
    await submit()
    expect(onSubmit).toHaveBeenCalledTimes(1)
  })

  it('keeps hostile markup and emojis as literal text', async () => {
    const hostile = '<img src=x onerror=alert(1)> 🔥✨'
    const { onSubmit } = setup()
    fireEvent.change(titleField(), { target: { value: hostile } })
    expect(titleField()).toHaveValue(hostile)
    expect(document.querySelector('img')).toBeNull()
    await submit()
    expect(onSubmit.mock.calls[0][0].title).toBe(hostile)
  })

  it('renders an initial hostile title as text only', () => {
    setup({
      initial: { id: 'a', title: '<img src=x onerror=alert(1)>', note: '<b>n</b>', date: null, priority: 'low', done: false, createdAt: 1 },
    })
    expect(titleField()).toHaveValue('<img src=x onerror=alert(1)>')
    expect(document.querySelector('img')).toBeNull()
    expect(document.querySelector('b')).toBeNull()
  })

  it('submits date null when the date is empty, and defaults priority to medium', async () => {
    const { onSubmit } = setup({ defaultDate: null })
    await userEvent.type(titleField(), 'Sin fecha')
    await submit()
    expect(onSubmit).toHaveBeenCalledWith({ title: 'Sin fecha', date: null, priority: 'medium' })
  })

  it('prefills defaultDate and submits note, time and priority', async () => {
    const { onSubmit } = setup()
    expect(screen.getByLabelText('Fecha')).toHaveValue('2026-11-24')
    await userEvent.type(titleField(), '  Dentista ')
    await userEvent.type(screen.getByLabelText('Nota'), 'traer radiografía')
    fireEvent.change(screen.getByLabelText('Hora'), { target: { value: '09:30' } })
    await userEvent.click(screen.getByRole('button', { name: 'Alta' }))
    await submit()
    expect(onSubmit).toHaveBeenCalledWith({
      title: 'Dentista', note: 'traer radiografía', date: '2026-11-24', time: '09:30', priority: 'high',
    })
  })

  it('priority buttons expose aria-pressed and reach AA contrast', async () => {
    setup()
    expect(screen.getByRole('button', { name: 'Media' })).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(screen.getByRole('button', { name: 'Baja' }))
    expect(screen.getByRole('button', { name: 'Baja' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Media' })).toHaveAttribute('aria-pressed', 'false')
    for (const { background, color } of Object.values(PRIORITY_TAG)) {
      // pressed state: solid fill with its text colour
      expect(contrastRatio(resolveColor(color), resolveColor(background))).toBeGreaterThanOrEqual(4.5)
    }
    // unpressed state: ink on parchment, no opacity
    expect(contrastRatio(resolveColor(UNPRESSED_BUTTON.color), resolveColor(UNPRESSED_BUTTON.background))).toBeGreaterThanOrEqual(4.5)
    for (const name of ['Alta', 'Media', 'Baja']) {
      expect(screen.getByRole('button', { name }).style.opacity).toBe('')
    }
    expect((document.querySelector('.form-priority button[aria-pressed="false"]') as HTMLElement).style.background).toBe(
      UNPRESSED_BUTTON.background,
    )
  })

  it('prefills when editing', () => {
    setup({
      initial: { id: 'a', title: 'Vieja', note: 'n', date: '2026-12-01', time: '08:00', priority: 'high', done: false, createdAt: 1 },
    })
    expect(screen.getByRole('dialog', { name: 'Editar tarea' })).toBeInTheDocument()
    expect(titleField()).toHaveValue('Vieja')
    expect(screen.getByLabelText('Fecha')).toHaveValue('2026-12-01')
    expect(screen.getByLabelText('Hora')).toHaveValue('08:00')
    expect(screen.getByRole('button', { name: 'Alta' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('Esc and Cancelar cancel', async () => {
    const { onCancel } = setup()
    await userEvent.keyboard('{Escape}')
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(onCancel).toHaveBeenCalledTimes(2)
  })

  it('rejects a year below 1900 with a message on the date field only', async () => {
    const { onSubmit } = setup()
    await userEvent.type(titleField(), 'Tarea')
    fireEvent.change(screen.getByLabelText('Fecha'), { target: { value: '0024-11-24' } })
    await submit()
    expect(onSubmit).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent('fecha no es válida')
    expect(screen.getByLabelText('Fecha')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Fecha')).toHaveAttribute('aria-describedby', screen.getByRole('alert').id)
    expect(titleField()).not.toHaveAttribute('aria-invalid')
    expect(screen.getByLabelText('Fecha')).toHaveAttribute('min', '1900-01-01')
    expect(screen.getByLabelText('Fecha')).toHaveAttribute('max', '9999-12-31')
  })

  it('traps Tab and Shift+Tab inside the dialog', async () => {
    setup()
    const cancel = screen.getByRole('button', { name: 'Cancelar' })
    cancel.focus()
    await userEvent.tab()
    expect(titleField()).toHaveFocus()
    await userEvent.tab({ shift: true })
    expect(cancel).toHaveFocus()
  })
})
