import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { shiftMonth } from '../domain/dates'
import { TopBar } from './TopBar'

function Harness({ start }: { start: { year: number; monthIndex: number } }) {
  const [month, setMonth] = useState(start)
  return <TopBar month={month} onShift={(d) => setMonth((m) => shiftMonth(m, d))} onCreate={() => {}} isAnnotating={false} onToggleAnnotate={() => {}} />
}

describe('TopBar', () => {
  it('shows the month and year and moves with the arrows', async () => {
    render(<Harness start={{ year: 2026, monthIndex: 10 }} />)
    expect(screen.getByRole('heading')).toHaveTextContent('Noviembre2026')
    await userEvent.click(screen.getByRole('button', { name: 'Mes anterior' }))
    expect(screen.getByRole('heading')).toHaveTextContent('Octubre2026')
  })

  it('rolls the year over from December to January and back', async () => {
    render(<Harness start={{ year: 2026, monthIndex: 11 }} />)
    await userEvent.click(screen.getByRole('button', { name: 'Mes siguiente' }))
    expect(screen.getByRole('heading')).toHaveTextContent('Enero2027')
    await userEvent.click(screen.getByRole('button', { name: 'Mes anterior' }))
    expect(screen.getByRole('heading')).toHaveTextContent('Diciembre2026')
  })

  it('has no view switcher: only the month view exists', () => {
    render(<Harness start={{ year: 2026, monthIndex: 10 }} />)
    expect(screen.queryByText(/Semana|Día/)).not.toBeInTheDocument()
    expect(screen.getByRole('banner')).toHaveTextContent(/^↑↓Noviembre2026\+✎◐$/)
  })
})

describe('TopBar in a week view', () => {
  it('names the arrows for weeks, keeps them enabled and calls onShift', async () => {
    const onShift = vi.fn()
    render(<TopBar month={{ year: 2026, monthIndex: 10 }} onShift={onShift} onCreate={() => {}} isAnnotating={false} onToggleAnnotate={() => {}} isWeekView />)
    await userEvent.click(screen.getByRole('button', { name: 'Semana siguiente' }))
    await userEvent.click(screen.getByRole('button', { name: 'Semana anterior' }))
    expect(onShift.mock.calls).toEqual([[1], [-1]])
    expect(screen.queryByRole('button', { name: /^Mes (anterior|siguiente)$/ })).not.toBeInTheDocument()
  })
})

describe('TopBar animation switch', () => {
  it('stays in the bar, after the brush strip, in annotate mode', () => {
    render(
      <TopBar
        month={{ year: 2026, monthIndex: 10 }}
        onShift={() => {}}
        onCreate={() => {}}
        isAnnotating
        onToggleAnnotate={() => {}}
        toolbar={<div data-testid="strip" />}
      />,
    )
    const toggle = screen.getByRole('button', { name: /^Animaciones:/ })
    const strip = screen.getByTestId('strip')
    expect(strip.compareDocumentPosition(toggle) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})

describe('TopBar appearance button', () => {
  const bar = (props: { isAnnotating?: boolean; onToggle?: () => void; isOpen?: boolean }) => (
    <TopBar
      month={{ year: 2026, monthIndex: 10 }}
      onShift={() => {}}
      onCreate={() => {}}
      isAnnotating={props.isAnnotating ?? false}
      onToggleAnnotate={() => {}}
      appearance={{ isOpen: props.isOpen ?? false, onToggle: props.onToggle ?? (() => {}), panel: <div data-testid="panel" /> }}
    />
  )

  it('is a button named Apariencia that toggles the panel', async () => {
    const onToggle = vi.fn()
    render(bar({ onToggle }))
    const button = screen.getByRole('button', { name: 'Apariencia' })
    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(button).toHaveAttribute('aria-haspopup', 'dialog')
    await userEvent.click(button)
    expect(onToggle).toHaveBeenCalledTimes(1)
  })

  it('shows the panel only when open', () => {
    const { rerender } = render(bar({}))
    expect(screen.queryByTestId('panel')).not.toBeInTheDocument()
    rerender(bar({ isOpen: true }))
    expect(screen.getByTestId('panel')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Apariencia' })).toHaveAttribute('aria-expanded', 'true')
  })

  it('is hidden in annotate mode, where the brush strip owns the bar', () => {
    render(bar({ isAnnotating: true, isOpen: true }))
    expect(screen.queryByRole('button', { name: 'Apariencia' })).not.toBeInTheDocument()
    expect(screen.queryByTestId('panel')).not.toBeInTheDocument()
  })
})
