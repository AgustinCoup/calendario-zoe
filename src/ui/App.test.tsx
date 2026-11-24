import { render, screen } from '@testing-library/react'
import { App } from './App'

test('renders the month title and the tray strip', () => {
  render(<App />)
  expect(screen.getByText('Pendientes')).toBeInTheDocument()
  expect(screen.getByRole('grid')).toBeInTheDocument()
})
