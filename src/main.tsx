import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/im-fell-english/400.css'
import '@fontsource/cormorant-garamond/400.css'
import '@fontsource/cormorant-garamond/600.css'
import './styles/theme.css'
import './styles/base.css'
import './styles/day.css'
import './styles/tray.css'
import './styles/annotations.css'
import './styles/postits.css'
import './styles/focus.css'
import { App } from './ui/App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
