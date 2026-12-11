import { StrictMode } from 'react'
import { initTheme } from './utils/theme'
initTheme()
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import './i18n'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
