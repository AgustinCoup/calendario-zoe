import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/im-fell-english/400.css'
import '@fontsource/lora/latin-400.css'
import '@fontsource/lora/latin-500.css'
import '@fontsource/lora/latin-600.css'
import '@fontsource/lora/latin-400-italic.css'
import '@fontsource/lora/latin-ext-400.css'
import '@fontsource/lora/latin-ext-500.css'
import '@fontsource/lora/latin-ext-600.css'
import '@fontsource/lora/latin-ext-400-italic.css'
import '@fontsource/literata/latin-400.css'
import '@fontsource/literata/latin-500.css'
import '@fontsource/literata/latin-600.css'
import '@fontsource/literata/latin-400-italic.css'
import '@fontsource/literata/latin-ext-400.css'
import '@fontsource/literata/latin-ext-500.css'
import '@fontsource/literata/latin-ext-600.css'
import '@fontsource/literata/latin-ext-400-italic.css'
import '@fontsource/atkinson-hyperlegible/latin-400.css'
import '@fontsource/atkinson-hyperlegible/latin-700.css'
import '@fontsource/atkinson-hyperlegible/latin-400-italic.css'
import '@fontsource/atkinson-hyperlegible/latin-ext-400.css'
import '@fontsource/atkinson-hyperlegible/latin-ext-700.css'
import '@fontsource/atkinson-hyperlegible/latin-ext-400-italic.css'
import './styles/theme.css'
import './styles/base.css'
import './styles/day.css'
import './styles/tray.css'
import './styles/folders.css'
import './styles/weeks.css'
import './styles/annotations.css'
import './styles/postits.css'
import './styles/burn.css'
import './styles/focus.css'
import './styles/motion.css'
import './styles/transitions.css'
import './styles/appearance.css'
import { applyAppearance, loadFont, loadTheme } from './prefs/appearancePref'
import { initMotionPref } from './prefs/motion'
import { App } from './ui/App'

initMotionPref()
// Before the first render: the saved theme and font are on <html> from the first paint (no forest flash).
applyAppearance(loadTheme(), loadFont())

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
