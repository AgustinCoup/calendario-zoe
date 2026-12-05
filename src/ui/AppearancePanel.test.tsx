import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import type { FontName } from '../prefs/appearancePref'
import type { ThemeName } from '../theme/themes'
import { AppearancePanel } from './AppearancePanel'

function Harness({ initial = 'forest', onClose = () => {}, startOpen = true }: { initial?: ThemeName; onClose?: () => void; startOpen?: boolean }) {
  const [theme, setTheme] = useState<ThemeName>(initial)
  const [font] = useState<FontName>('lora')
  const [open, setOpen] = useState(startOpen)
  return (
    <>
      <button type="button" onClick={() => setOpen((o) => !o)}>Apariencia</button>
      {open && (
        <AppearancePanel theme={theme} font={font} onTheme={setTheme} onFont={() => {}} onClose={() => { setOpen(false); onClose() }} />
      )}
    </>
  )
}

const radio = (name: string) => screen.getByRole('radio', { name })

describe('AppearancePanel', () => {
  it('is a non-modal dialog named Apariencia with a Tema radio group', () => {
    render(<Harness />)
    const dialog = screen.getByRole('dialog', { name: 'Apariencia' })
    expect(dialog).not.toHaveAttribute('aria-modal', 'true')
    const group = screen.getByRole('radiogroup', { name: 'Tema' })
    expect(group.querySelectorAll('input[type="radio"]')).toHaveLength(3)
    expect(['Bosque', 'Oscuro', 'Azulado claro'].map((n) => radio(n))).toHaveLength(3)
  })

  it('shows the active theme as checked', () => {
    render(<Harness initial="dark" />)
    expect(radio('Oscuro')).toBeChecked()
    expect(radio('Bosque')).not.toBeChecked()
    expect(radio('Azulado claro')).not.toBeChecked()
  })

  it('puts the focus on the checked radio when it opens', () => {
    render(<Harness initial="blue" />)
    expect(radio('Azulado claro')).toHaveFocus()
  })

  it('applies a click at once', async () => {
    render(<Harness />)
    await userEvent.click(radio('Azulado claro'))
    expect(radio('Azulado claro')).toBeChecked()
  })

  it('moves within the group with the arrow keys and applies the new choice', async () => {
    render(<Harness />)
    expect(radio('Bosque')).toHaveFocus()
    await userEvent.keyboard('{ArrowDown}')
    expect(radio('Oscuro')).toHaveFocus()
    expect(radio('Oscuro')).toBeChecked()
    await userEvent.keyboard('{ArrowRight}')
    expect(radio('Azulado claro')).toBeChecked()
    await userEvent.keyboard('{ArrowUp}{ArrowLeft}')
    expect(radio('Bosque')).toBeChecked()
  })

  it('Esc closes it and returns the focus to the button that opened it', async () => {
    const onClose = vi.fn()
    render(<Harness onClose={onClose} startOpen={false} />)
    await userEvent.click(screen.getByRole('button', { name: 'Apariencia' }))
    expect(radio('Bosque')).toHaveFocus()
    await userEvent.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Apariencia' })).toHaveFocus()
  })

  it('keeps Tab inside the panel', async () => {
    render(<Harness />)
    const dialog = screen.getByRole('dialog')
    for (let i = 0; i < 8; i++) {
      await userEvent.tab()
      expect(dialog).toContainElement(document.activeElement as HTMLElement)
    }
    await userEvent.tab({ shift: true })
    expect(dialog).toContainElement(document.activeElement as HTMLElement)
  })

  it('has a Cerrar button', async () => {
    const onClose = vi.fn()
    render(<Harness onClose={onClose} />)
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
    expect(onClose).toHaveBeenCalled()
  })
})

function FontHarness() {
  const [theme, setTheme] = useState<ThemeName>('forest')
  const [font, setFont] = useState<FontName>('lora')
  return (
    <>
      <AppearancePanel theme={theme} font={font} onTheme={setTheme} onFont={setFont} onClose={() => {}} />
      <output data-testid="state">{`${theme}/${font}`}</output>
    </>
  )
}

describe('AppearancePanel font group', () => {
  it('has a Fuente radio group with Lora, Literata and Atkinson Hyperlegible, Lora checked', () => {
    render(<FontHarness />)
    const group = screen.getByRole('radiogroup', { name: 'Fuente' })
    expect(group.querySelectorAll('input[type="radio"]')).toHaveLength(3)
    expect(radio('Lora')).toBeChecked()
    expect(radio('Literata')).not.toBeChecked()
    expect(radio('Atkinson Hyperlegible')).not.toBeChecked()
  })

  it('shows each option in its own face as a preview', () => {
    render(<FontHarness />)
    expect(radio('Literata').closest('label')).toHaveAttribute('data-font-preview', 'literata')
    expect(radio('Atkinson Hyperlegible').closest('label')).toHaveAttribute('data-font-preview', 'atkinson')
  })

  it('changes the font without changing the theme, and the theme without changing the font', async () => {
    render(<FontHarness />)
    await userEvent.click(radio('Atkinson Hyperlegible'))
    expect(screen.getByTestId('state')).toHaveTextContent('forest/atkinson')
    await userEvent.click(radio('Oscuro'))
    expect(screen.getByTestId('state')).toHaveTextContent('dark/atkinson')
    await userEvent.click(radio('Literata'))
    expect(screen.getByTestId('state')).toHaveTextContent('dark/literata')
  })

  it('arrows move within one group only: Tab reaches the font group next', async () => {
    render(<FontHarness />)
    expect(radio('Bosque')).toHaveFocus()
    await userEvent.tab()
    expect(radio('Lora')).toHaveFocus()
    await userEvent.keyboard('{ArrowDown}')
    expect(radio('Literata')).toHaveFocus()
    expect(screen.getByTestId('state')).toHaveTextContent('forest/literata')
  })
})
