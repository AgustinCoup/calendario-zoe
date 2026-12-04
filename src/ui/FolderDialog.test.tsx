import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { FOLDER_COLOR_NAMES, FOLDER_PALETTE, GENERAL_FOLDER } from '../domain/folders'
import type { Folder } from '../domain/types'
import { FolderDialog } from './FolderDialog'
import { FoldersContext } from './FoldersContext'
import { ThemeContext } from '../theme/ThemeContext'
import { THEMES } from '../theme/themes'

const work: Folder = { id: 'work', name: 'Trabajo', color: '#35629a', createdAt: 2 }
const FOLDERS = [GENERAL_FOLDER, work]

const setup = (folder?: Folder) => {
  const onSubmit = vi.fn()
  const onCancel = vi.fn()
  render(
    <FoldersContext.Provider value={FOLDERS}>
      <FolderDialog folder={folder} onSubmit={onSubmit} onCancel={onCancel} />
    </FoldersContext.Provider>,
  )
  return { onSubmit, onCancel }
}
const nameInput = () => screen.getByLabelText('Nombre')
const swatch = (hex: string) => FOLDER_COLOR_NAMES[hex]
const colorInput = () => screen.getByLabelText('Otro color (#rrggbb)')

describe('the colour palette', () => {
  const radios = () => screen.getAllByRole('radio')

  it('names each swatch in Spanish, never by its hex code', () => {
    setup()
    expect(radios().map((r) => r.getAttribute('aria-label'))).toEqual(FOLDER_PALETTE.map(swatch))
    expect(radios().every((r) => !/^#/.test(r.getAttribute('aria-label') ?? ''))).toBe(true)
  })

  it('is a single Tab stop: the chosen swatch (or the first when none is)', async () => {
    setup()
    expect(radios().filter((r) => r.tabIndex === 0)).toEqual([radios()[0]])
    await userEvent.click(radios()[3])
    expect(radios().filter((r) => r.tabIndex === 0)).toEqual([radios()[3]])
  })

  it('Tab goes from the name straight to the palette and past it to the free colour', async () => {
    setup()
    await userEvent.tab()
    expect(radios()[0]).toHaveFocus()
    await userEvent.tab()
    expect(colorInput()).toHaveFocus()
  })

  it('arrows move the choice and the focus, wrapping around', async () => {
    const { onSubmit } = setup()
    await userEvent.type(nameInput(), 'Casa')
    await userEvent.tab()
    await userEvent.keyboard('{ArrowRight}{ArrowDown}')
    expect(radios()[2]).toHaveFocus()
    expect(radios()[2]).toHaveAttribute('aria-checked', 'true')
    await userEvent.keyboard('{ArrowLeft}{ArrowUp}{ArrowUp}')
    expect(radios()[FOLDER_PALETTE.length - 1]).toHaveFocus()
    await userEvent.keyboard('{Home}')
    expect(radios()[0]).toHaveAttribute('aria-checked', 'true')
    await userEvent.keyboard('{End}')
    expect(radios()[FOLDER_PALETTE.length - 1]).toHaveAttribute('aria-checked', 'true')
    await userEvent.click(screen.getByRole('button', { name: 'Crear' }))
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith({ name: 'Casa', color: FOLDER_PALETTE[FOLDER_PALETTE.length - 1] })
  })
})

describe('creating', () => {
  it('shows the 12 palette colours and focuses the name', () => {
    setup()
    expect(screen.getByRole('dialog', { name: 'Nueva carpeta' })).toBeInTheDocument()
    expect(screen.getAllByRole('radio')).toHaveLength(FOLDER_PALETTE.length)
    expect(nameInput()).toHaveFocus()
  })

  it('submits the cleaned name with the chosen palette colour', async () => {
    const { onSubmit } = setup()
    await userEvent.type(nameInput(), '  Casa  ')
    await userEvent.click(screen.getByRole('radio', { name: swatch(FOLDER_PALETTE[4]) }))
    await userEvent.click(screen.getByRole('button', { name: 'Crear' }))
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith({ name: 'Casa', color: FOLDER_PALETTE[4] })
  })

  it('accepts a free #rrggbb colour and marks no palette swatch', async () => {
    const { onSubmit } = setup()
    await userEvent.type(nameInput(), 'Casa')
    await userEvent.clear(colorInput())
    await userEvent.type(colorInput(), '#12ab9f')
    expect(screen.queryByRole('radio', { checked: true })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Crear' }))
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith({ name: 'Casa', color: '#12ab9f' })
  })

  it.each(['rojo', '#12', '#12ab9', '#12ab9g', '12ab9f'])('rejects the colour %s with a Spanish error', async (bad) => {
    const { onSubmit } = setup()
    await userEvent.type(nameInput(), 'Casa')
    await userEvent.clear(colorInput())
    await userEvent.type(colorInput(), bad)
    await userEvent.click(screen.getByRole('button', { name: 'Crear' }))
    expect(screen.getByRole('alert')).toHaveTextContent('El color debe tener el formato #rrggbb')
    expect(colorInput()).toHaveFocus()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('rejects an empty name', async () => {
    const { onSubmit } = setup()
    await userEvent.click(screen.getByRole('button', { name: 'Crear' }))
    expect(screen.getByRole('alert')).toHaveTextContent('El nombre no puede estar vacío')
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('rejects a name over 40 characters', async () => {
    const { onSubmit } = setup()
    await userEvent.type(nameInput(), 'x'.repeat(41))
    await userEvent.click(screen.getByRole('button', { name: 'Crear' }))
    expect(screen.getByRole('alert')).toHaveTextContent('40')
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('rejects a duplicate name ignoring case and spaces', async () => {
    const { onSubmit } = setup()
    await userEvent.type(nameInput(), '  tRABAJO ')
    await userEvent.click(screen.getByRole('button', { name: 'Crear' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Ya existe una carpeta con ese nombre')
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('Esc and Cancelar close without saving', async () => {
    const { onSubmit, onCancel } = setup()
    await userEvent.keyboard('{Escape}')
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(onCancel).toHaveBeenCalledTimes(2)
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('traps Tab inside the dialog', async () => {
    setup()
    const cancel = screen.getByRole('button', { name: 'Cancelar' })
    cancel.focus()
    await userEvent.tab()
    expect(nameInput()).toHaveFocus()
    await userEvent.tab({ shift: true })
    expect(cancel).toHaveFocus()
  })
})

describe('editing', () => {
  it('starts from the folder and allows keeping its own name', async () => {
    const { onSubmit } = setup(work)
    expect(nameInput()).toHaveValue('Trabajo')
    expect(screen.getByRole('radio', { name: swatch('#35629a'), checked: true })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('radio', { name: swatch(FOLDER_PALETTE[0]) }))
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith({ name: 'Trabajo', color: FOLDER_PALETTE[0] })
  })

  it('renames', async () => {
    const { onSubmit } = setup(work)
    await userEvent.clear(nameInput())
    await userEvent.type(nameInput(), 'Oficina')
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith({ name: 'Oficina', color: '#35629a' })
  })

  it('General only changes colour: the name is fixed and says why', async () => {
    const { onSubmit } = setup(GENERAL_FOLDER)
    expect(screen.queryByLabelText('Nombre')).toBeNull()
    expect(screen.getByText(/nombre de General no se puede cambiar/i)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('radio', { name: swatch(FOLDER_PALETTE[2]) }))
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith({ name: 'General', color: FOLDER_PALETTE[2] })
  })
})

describe('the colour preview in a themed app', () => {
  const FAKE = { ...THEMES.forest, palette: { ...THEMES.forest.palette, [FOLDER_PALETTE[0]]: '#222222' } }
  const preview = () => document.querySelector<HTMLElement>('.folder-pick .folder-swatch')!

  it('shows the themed colour for a palette colour and the raw hex for a free one', async () => {
    render(
      <ThemeContext.Provider value={FAKE}>
        <FoldersContext.Provider value={FOLDERS}>
          <FolderDialog onSubmit={vi.fn()} onCancel={vi.fn()} />
        </FoldersContext.Provider>
      </ThemeContext.Provider>,
    )
    const input = colorInput()
    await userEvent.clear(input)
    await userEvent.type(input, FOLDER_PALETTE[0])
    expect(preview().style.background).toBe('rgb(34, 34, 34)')
    await userEvent.clear(input)
    await userEvent.type(input, '#123456')
    expect(preview().style.background).toBe('rgb(18, 52, 86)')
  })
})
