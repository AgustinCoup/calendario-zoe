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

describe('ItemForm start and duration', () => {
  const start = () => screen.getByLabelText('Hora')
  const duration = () => screen.getByLabelText('Duración (min)')
  const fill = async (values: { start?: string; duration?: string }) => {
    await userEvent.type(titleField(), 'Tarea')
    if (values.start !== undefined) fireEvent.change(start(), { target: { value: values.start } })
    if (values.duration !== undefined) await userEvent.type(duration(), values.duration)
  }

  it('stores start and duration', async () => {
    const { onSubmit } = setup()
    await fill({ start: '09:30', duration: '90' })
    await submit()
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ start: '09:30', durationMin: 90 })
  })

  it('stores a start without duration WITHOUT durationMin', async () => {
    const { onSubmit } = setup()
    await fill({ start: '09:30' })
    await submit()
    const draft = onSubmit.mock.calls[0][0]
    expect(draft.start).toBe('09:30')
    expect('durationMin' in draft).toBe(false)
  })

  it.each([
    ['10:00', '15', 15],
    ['23:00', '60', 60],
    ['00:00', '1440', 1440],
    ['22:45', '75', 75],
  ])('accepts %s + %s min (ends by 24:00)', async (startValue, minutes, expected) => {
    const { onSubmit } = setup()
    await fill({ start: startValue, duration: minutes })
    await submit()
    expect(onSubmit.mock.calls[0][0].durationMin).toBe(expected)
  })

  it.each([
    ['20', 'múltiplo de 15'],
    ['0', 'múltiplo de 15'],
    ['7', 'múltiplo de 15'],
    ['1455', 'máxima'],
    ['15.5', 'número entero'],
    ['abc', 'número entero'],
    ['-15', 'número entero'],
  ])('rejects the duration %j and keeps the form open focusing it', async (value, message) => {
    const { onSubmit } = setup()
    await fill({ start: '09:00', duration: value })
    await submit()
    expect(onSubmit).not.toHaveBeenCalled()
    expect(duration()).toHaveFocus()
    expect(duration()).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByRole('alert')).toHaveTextContent(new RegExp(message))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('rejects a task that would cross midnight', async () => {
    const { onSubmit } = setup()
    await fill({ start: '23:30', duration: '60' })
    await submit()
    expect(onSubmit).not.toHaveBeenCalled()
    expect(duration()).toHaveFocus()
    expect(screen.getByRole('alert')).toHaveTextContent(/24:00/)
  })

  it('rejects a duration without a start, focusing the start field', async () => {
    const { onSubmit } = setup()
    await fill({ duration: '60' })
    await submit()
    expect(onSubmit).not.toHaveBeenCalled()
    expect(start()).toHaveFocus()
    expect(screen.getByRole('alert')).toHaveTextContent(/hora de inicio/)
  })

  it('focuses the first invalid field in form order', async () => {
    setup()
    await fill({ duration: '20' })
    fireEvent.change(screen.getByLabelText('Fecha'), { target: { value: '1800-01-01' } })
    await submit()
    expect(screen.getByLabelText('Fecha')).toHaveFocus()
  })

  it('prefills the duration when editing and drops it when the field is cleared', async () => {
    const { onSubmit } = setup({
      initial: {
        id: 'a', title: 'Vieja', date: '2026-12-01', start: '08:00', durationMin: 45, folderId: 'general', done: false, createdAt: 1,
      },
    })
    expect(duration()).toHaveValue('45')
    await userEvent.clear(duration())
    await submit()
    expect('durationMin' in onSubmit.mock.calls[0][0]).toBe(false)
  })

  it('clearing the start of a task that has a duration asks for the start again', async () => {
    const { onSubmit } = setup({
      initial: { id: 'a', title: 'Vieja', date: null, start: '08:00', durationMin: 45, folderId: 'general', done: false, createdAt: 1 },
    })
    fireEvent.change(start(), { target: { value: '' } })
    await submit()
    expect(onSubmit).not.toHaveBeenCalled()
    expect(start()).toHaveFocus()
  })
})
