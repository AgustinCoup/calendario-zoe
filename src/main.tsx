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
import { initMotionPref } from './prefs/motion'
import { App } from './ui/App'

initMotionPref()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
