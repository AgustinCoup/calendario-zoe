import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { FolderDeleteDialog } from './FolderDeleteDialog'

const setup = (count: number) => {
  const onDelete = vi.fn()
  const onCancel = vi.fn()
  render(<FolderDeleteDialog name="Trabajo" taskCount={count} onDelete={onDelete} onCancel={onCancel} />)
  return { onDelete, onCancel }
}

describe('a folder without tasks', () => {
  it('asks a simple confirmation and removes it', async () => {
    const { onDelete } = setup(0)
    expect(screen.getByRole('alertdialog')).toHaveTextContent('Trabajo')
    expect(screen.queryByRole('button', { name: /Mover/ })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Eliminar carpeta' }))
    expect(onDelete).toHaveBeenCalledExactlyOnceWith('remove')
  })

  it('Cancelar changes nothing', async () => {
    const { onDelete, onCancel } = setup(0)
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onDelete).not.toHaveBeenCalled()
  })
})

describe('a folder with tasks', () => {
  it('offers exactly the three explicit buttons', () => {
    setup(3)
    const names = screen.getAllByRole('button').map((b) => b.textContent)
    expect(names).toEqual(['Mover 3 tareas a General', 'Eliminar la carpeta y sus 3 tareas', 'Cancelar'])
  })

  it('moving sends the tasks to General without a second step', async () => {
    const { onDelete } = setup(3)
    await userEvent.click(screen.getByRole('button', { name: 'Mover 3 tareas a General' }))
    expect(onDelete).toHaveBeenCalledExactlyOnceWith('move')
  })

  it('removing needs a second confirmation that repeats the number', async () => {
    const { onDelete } = setup(3)
    await userEvent.click(screen.getByRole('button', { name: 'Eliminar la carpeta y sus 3 tareas' }))
    expect(onDelete).not.toHaveBeenCalled()
    expect(screen.getByRole('alertdialog')).toHaveTextContent('3 tareas')
    await userEvent.click(screen.getByRole('button', { name: 'Sí, eliminar 3 tareas' }))
    expect(onDelete).toHaveBeenCalledExactlyOnceWith('remove')
  })

  it('the second step can go back without deleting', async () => {
    const { onDelete, onCancel } = setup(2)
    await userEvent.click(screen.getByRole('button', { name: 'Eliminar la carpeta y sus 2 tareas' }))
    await userEvent.click(screen.getByRole('button', { name: 'Volver' }))
    expect(screen.getByRole('button', { name: 'Mover 2 tareas a General' })).toBeInTheDocument()
    expect(onDelete).not.toHaveBeenCalled()
    expect(onCancel).not.toHaveBeenCalled()
  })

  it('speaks in the singular for one task', () => {
    setup(1)
    expect(screen.getByRole('button', { name: 'Mover 1 tarea a General' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Eliminar la carpeta y su tarea' })).toBeInTheDocument()
  })
})

describe('focus and keyboard', () => {
  it('starts on the safe button, traps Tab and Esc cancels', async () => {
    const { onCancel } = setup(3)
    expect(screen.getByRole('button', { name: 'Cancelar' })).toHaveFocus()
    await userEvent.tab()
    expect(screen.getByRole('button', { name: 'Mover 3 tareas a General' })).toHaveFocus()
    await userEvent.tab({ shift: true })
    expect(screen.getByRole('button', { name: 'Cancelar' })).toHaveFocus()
    await userEvent.tab({ shift: true })
    expect(screen.getByRole('button', { name: 'Eliminar la carpeta y sus 3 tareas' })).toHaveFocus()
    await userEvent.keyboard('{Escape}')
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it('the second step also starts on the safe button', async () => {
    setup(3)
    await userEvent.click(screen.getByRole('button', { name: 'Eliminar la carpeta y sus 3 tareas' }))
    expect(screen.getByRole('button', { name: 'Volver' })).toHaveFocus()
  })
})
