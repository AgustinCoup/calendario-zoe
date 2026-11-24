import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StorageBanner } from './StorageBanner'

describe('StorageBanner', () => {
  it('renders nothing without an issue', () => {
    const { container } = render(<StorageBanner issue={null} backupOk onStartFresh={() => {}} />)
    expect(container).toBeEmptyDOMElement()
  })

  it.each(['unavailable', 'quota'] as const)('shows a message without button for %s', (issue) => {
    render(<StorageBanner issue={issue} backupOk onStartFresh={() => {}} />)
    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('offers "Empezar de cero" for corrupt', async () => {
    const onStartFresh = vi.fn()
    render(<StorageBanner issue="corrupt" backupOk onStartFresh={onStartFresh} />)
    await userEvent.click(screen.getByRole('button', { name: 'Empezar de cero' }))
    expect(onStartFresh).toHaveBeenCalledOnce()
  })

  it('warns about unsaved changes when corrupt', () => {
    render(<StorageBanner issue="corrupt" backupOk onStartFresh={() => {}} />)
    expect(screen.getByRole('alert')).toHaveTextContent(/no se guardan/)
  })

  it('requires a two-step confirm when no backup exists', async () => {
    const onStartFresh = vi.fn()
    render(<StorageBanner issue="corrupt" backupOk={false} onStartFresh={onStartFresh} />)
    expect(screen.getByRole('alert')).toHaveTextContent(/no se pudo hacer una copia/)
    await userEvent.click(screen.getByRole('button', { name: 'Empezar de cero' }))
    expect(onStartFresh).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: /Sí, borrar/ }))
    expect(onStartFresh).toHaveBeenCalledOnce()
  })
})

describe('StorageBanner for annotations', () => {
  it.each([
    ['corrupt', true, /Las anotaciones de este mes están dañadas.*no se guardan/],
    ['corrupt', false, /Las anotaciones de este mes están dañadas y no se pudo hacer una copia/],
    ['quota', true, /El almacenamiento está lleno\. Tus últimas anotaciones no se guardaron\./],
    ['unavailable', true, /No se puede acceder al almacenamiento.*tus anotaciones no se guardarán/i],
  ] as const)('says what is affected for %s (backup %s)', (issue, backupOk, text) => {
    render(<StorageBanner subject="anotaciones" issue={issue} backupOk={backupOk} onStartFresh={() => {}} />)
    expect(screen.getByRole('alert')).toHaveTextContent(text)
    expect(screen.getByRole('alert')).not.toHaveTextContent(/tareas/)
  })

  it('keeps the same two-step confirm when there is no backup', async () => {
    const onStartFresh = vi.fn()
    render(<StorageBanner subject="anotaciones" issue="corrupt" backupOk={false} onStartFresh={onStartFresh} />)
    await userEvent.click(screen.getByRole('button', { name: 'Empezar de cero' }))
    expect(onStartFresh).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: /Sí, borrar/ }))
    expect(onStartFresh).toHaveBeenCalledOnce()
  })

  it('the task banner keeps saying "datos", never "anotaciones"', () => {
    render(<StorageBanner issue="corrupt" backupOk onStartFresh={() => {}} />)
    expect(screen.getByRole('alert')).toHaveTextContent(/Los datos guardados están dañados/)
  })
})
