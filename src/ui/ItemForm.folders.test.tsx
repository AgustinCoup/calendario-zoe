import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { GENERAL_FOLDER } from '../domain/folders'
import type { Folder } from '../domain/types'
import { FoldersContext } from './FoldersContext'
import { ItemForm } from './ItemForm'

const WORK: Folder = { id: 'work', name: 'Trabajo', color: '#35629a', createdAt: 5 }
const HOME: Folder = { id: 'home', name: 'Casa', color: '#4d6e3a', createdAt: 6 }
const FOLDERS = [GENERAL_FOLDER, WORK, HOME]

function setup(props: Partial<React.ComponentProps<typeof ItemForm>> = {}) {
  const onSubmit = vi.fn()
  const onCancel = vi.fn()
  render(
    <FoldersContext.Provider value={FOLDERS}>
      <ItemForm defaultDate="2026-11-24" onSubmit={onSubmit} onCancel={onCancel} {...props} />
    </FoldersContext.Provider>,
  )
  return { onSubmit, onCancel }
}
const titleField = () => screen.getByLabelText('Título')
const submit = () => userEvent.click(screen.getByRole('button', { name: 'Guardar' }))

describe('ItemForm folder selector', () => {
  const folderField = () => screen.getByLabelText('Carpeta') as HTMLSelectElement

  it('lists the folders, General first, each with its colour', () => {
    setup()
    const options = Array.from(folderField().options)
    expect(options.map((o) => o.textContent)).toEqual(['General', 'Trabajo', 'Casa'])
    expect(options.map((o) => o.value)).toEqual(['general', 'work', 'home'])
    expect(options[1].style.background).not.toBe('')
    expect(options[1].style.color).not.toBe('')
  })

  it('defaults to General', () => {
    setup()
    expect(folderField()).toHaveValue('general')
  })

  it('defaults to the given folder (the active filter) for a new task', async () => {
    const { onSubmit } = setup({ defaultFolderId: 'work' })
    expect(folderField()).toHaveValue('work')
    await userEvent.type(titleField(), 'Informe')
    await submit()
    expect(onSubmit.mock.calls[0][0].folderId).toBe('work')
  })

  it('falls back to General for an unknown default', () => {
    setup({ defaultFolderId: 'gone' })
    expect(folderField()).toHaveValue('general')
  })

  it('submits the chosen folder', async () => {
    const { onSubmit } = setup()
    await userEvent.type(titleField(), 'Cocinar')
    await userEvent.selectOptions(folderField(), 'home')
    await submit()
    expect(onSubmit.mock.calls[0][0].folderId).toBe('home')
  })

  it('keeps the folder of the task it edits, ahead of the default', async () => {
    const { onSubmit } = setup({
      defaultFolderId: 'home',
      initial: { id: 'a', title: 'Vieja', date: null, folderId: 'work', done: false, createdAt: 1 },
    })
    expect(folderField()).toHaveValue('work')
    await submit()
    expect(onSubmit.mock.calls[0][0].folderId).toBe('work')
  })

  it('shows the colour of the chosen folder next to the selector', async () => {
    setup()
    const before = screen.getByTestId('folder-swatch').style.background
    await userEvent.selectOptions(folderField(), 'work')
    expect(screen.getByTestId('folder-swatch').style.background).not.toBe(before)
  })
})

describe('ItemForm start and end', () => {
  const start = () => screen.getByLabelText('Hora de inicio')
  const end = () => screen.getByLabelText('Hora de fin')
  const fill = async (values: { start?: string; end?: string }) => {
    await userEvent.type(titleField(), 'Tarea')
    if (values.start !== undefined) fireEvent.change(start(), { target: { value: values.start } })
    if (values.end !== undefined) fireEvent.change(end(), { target: { value: values.end } })
  }
  const item = (startValue: string, durationMin?: number) => ({
    id: 'a', title: 'Vieja', date: '2026-12-01', start: startValue, ...(durationMin ? { durationMin } : {}), folderId: 'general', done: false, createdAt: 1,
  })

  it('has no "Duración (min)" field any more and hints at midnight', () => {
    setup()
    expect(screen.queryByLabelText('Duración (min)')).toBeNull()
    expect(screen.getByText('00:00 = medianoche')).toBeInTheDocument()
  })

  it('stores start and the duration given by the end', async () => {
    const { onSubmit } = setup()
    await fill({ start: '09:30', end: '11:00' })
    await submit()
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ start: '09:30', durationMin: 90 })
  })

  it('stores a start without end WITHOUT durationMin', async () => {
    const { onSubmit } = setup()
    await fill({ start: '09:30' })
    await submit()
    const draft = onSubmit.mock.calls[0][0]
    expect(draft.start).toBe('09:30')
    expect('durationMin' in draft).toBe(false)
  })

  it.each([
    ['10:00', '10:05', 5],
    ['23:00', '00:00', 60],
    ['00:00', '00:00', 1440],
    ['10:07', '10:44', 37],
  ])('accepts %s to %s as %d min', async (startValue, endValue, expected) => {
    const { onSubmit } = setup()
    await fill({ start: startValue, end: endValue })
    await submit()
    expect(onSubmit.mock.calls[0][0].durationMin).toBe(expected)
  })

  it.each([
    ['10:00', '09:00', 'debe ser posterior'],
    ['10:00', '10:00', 'debe ser posterior'],
    ['10:00', '10:04', 'al menos 5 minutos'],
    ['23:58', '00:00', 'al menos 5 minutos'],
  ])('rejects %s to %s, keeps the form open and focuses the end', async (startValue, endValue, message) => {
    const { onSubmit } = setup()
    await fill({ start: startValue, end: endValue })
    await submit()
    expect(onSubmit).not.toHaveBeenCalled()
    expect(end()).toHaveFocus()
    expect(end()).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByRole('alert')).toHaveTextContent(new RegExp(message))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('rejects an end without a start, focusing the start field', async () => {
    const { onSubmit } = setup()
    await fill({ end: '10:00' })
    await submit()
    expect(onSubmit).not.toHaveBeenCalled()
    expect(start()).toHaveFocus()
    expect(screen.getByRole('alert')).toHaveTextContent('La hora de fin necesita una hora de inicio.')
  })

  it('focuses the first invalid field in form order', async () => {
    setup()
    await fill({ start: '10:00', end: '09:00' })
    fireEvent.change(screen.getByLabelText('Fecha'), { target: { value: '1800-01-01' } })
    await submit()
    expect(screen.getByLabelText('Fecha')).toHaveFocus()
  })

  it('shows the end of a task being edited, 10:07 + 37 min = 10:44', () => {
    setup({ initial: item('10:07', 37) })
    expect(end()).toHaveValue('10:44')
  })

  it('shows midnight as 00:00 for a task that ends at 24:00', () => {
    setup({ initial: item('23:00', 60) })
    expect(end()).toHaveValue('00:00')
  })

  it('drops the duration when the end is cleared', async () => {
    const { onSubmit } = setup({ initial: item('08:00', 45) })
    fireEvent.change(end(), { target: { value: '' } })
    await submit()
    expect('durationMin' in onSubmit.mock.calls[0][0]).toBe(false)
  })

  it('moves the end with the start, keeping the duration', () => {
    setup({ initial: item('10:00', 60) })
    fireEvent.change(start(), { target: { value: '11:30' } })
    expect(end()).toHaveValue('12:30')
  })

  it('does not invent an end when there was none', () => {
    setup()
    fireEvent.change(start(), { target: { value: '11:30' } })
    expect(end()).toHaveValue('')
  })

  it('clearing the start of a task that has an end asks for the start again', async () => {
    const { onSubmit } = setup({ initial: item('08:00', 45) })
    fireEvent.change(start(), { target: { value: '' } })
    await submit()
    expect(onSubmit).not.toHaveBeenCalled()
    expect(start()).toHaveFocus()
  })
})
