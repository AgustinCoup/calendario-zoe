import { render, screen } from '@testing-library/react'
import { App } from './App'

test('renders the month title and the tray strip', () => {
  render(<App />)
  expect(screen.getByText('Pendientes')).toBeInTheDocument()
  expect(screen.getByRole('grid')).toBeInTheDocument()
})

test('the arrows change the month shown by the app', async () => {
  const { default: userEvent } = await import('@testing-library/user-event')
  render(<App />)
  const before = screen.getByRole('heading').textContent
  await userEvent.click(screen.getByRole('button', { name: 'Mes siguiente' }))
  expect(screen.getByRole('heading').textContent).not.toBe(before)
})
