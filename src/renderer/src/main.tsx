import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { I18nextProvider } from 'react-i18next'
import { AiOverlayApp } from './AiOverlayApp'
import App from './App'
import { LockOverlayApp } from './LockOverlayApp'
import { initI18n } from './i18n'
import './styles.css'

const i18n = await initI18n()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <I18nextProvider i18n={i18n}>
      {window.location.hash === '#lock' ? (
        <LockOverlayApp />
      ) : window.location.hash === '#ai-pill' ? (
        <AiOverlayApp part="pill" />
      ) : window.location.hash === '#ai-panel' ? (
        <AiOverlayApp part="panel" />
      ) : (
        <App />
      )}
    </I18nextProvider>
  </StrictMode>,
)
