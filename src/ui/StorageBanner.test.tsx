import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StorageBanner } from './StorageBanner'

describe('StorageBanner', () => {
  it('renders nothing without an issue', () => {
    const { container } = render(<StorageBanner issue={null} onStartFresh={() => {}} />)
    expect(container).toBeEmptyDOMElement()
  })

  it.each(['unavailable', 'quota'] as const)('shows a message without button for %s', (issue) => {
    render(<StorageBanner issue={issue} onStartFresh={() => {}} />)
    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('offers "Empezar de cero" for corrupt', async () => {
    const onStartFresh = vi.fn()
    render(<StorageBanner issue="corrupt" onStartFresh={onStartFresh} />)
    await userEvent.click(screen.getByRole('button', { name: 'Empezar de cero' }))
    expect(onStartFresh).toHaveBeenCalledOnce()
  })
})
