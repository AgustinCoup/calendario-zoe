import { render, screen } from '@testing-library/react'
import { GENERAL_FOLDER } from '../domain/folders'
import userEvent from '@testing-library/user-event'
import { todayKey } from '../domain/dates'
import { DEFAULT_STORAGE_KEY } from '../storage/itemStorage'
import { App } from './App'

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem(
    DEFAULT_STORAGE_KEY,
    JSON.stringify({
      version: 2,
      folders: [GENERAL_FOLDER],
      items: [{ id: 'x', title: 'Tarea de prueba', date: todayKey(), folderId: 'general', done: false, createdAt: 1 }],
    }),
  )
})

const lift = async () => {
  render(<App />)
  screen.getByTestId('task-block').focus()
  await userEvent.keyboard('m')
  await screen.findByText(/recogida/)
}

test('N does not open the form while a keyboard drag is live', async () => {
  await lift()
  await userEvent.keyboard('n')
  expect(screen.queryByRole('dialog', { name: 'Nueva tarea' })).toBeNull()
})

test('the top-bar and tray + buttons do not open a form during a drag', async () => {
  await lift()
  for (const button of screen.getAllByRole('button', { name: /Nueva tarea/ })) button.click()
  expect(screen.queryByRole('dialog', { name: /Nueva tarea/ })).toBeNull()
})

test('N opens the form again once the drag is cancelled', async () => {
  await lift()
  await userEvent.keyboard('{Escape}')
  await screen.findByText(/cancelado/i)
  await userEvent.keyboard('n')
  expect(screen.getByRole('dialog', { name: 'Nueva tarea' })).toBeInTheDocument()
})
