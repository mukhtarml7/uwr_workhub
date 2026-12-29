import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import '@fontsource-variable/geist-mono'
import '@fontsource-variable/funnel-sans'
import { Theme } from '@astryxdesign/core/theme'
import { circuitTheme } from './theme/circuitTheme'
import App from './App.jsx'
import { initTheme, useThemeChoice } from './data/theme'
import { StoreProvider } from './data/store.jsx'
import AuthGate from './components/AuthGate.jsx'
import PublicReport from './pages/PublicReport.jsx'

const shared = window.location.pathname.match(/^\/r\/([a-f0-9]{36})$/)

initTheme()

function Root({ children }) {
  const mode = useThemeChoice()
  return <Theme theme={circuitTheme} mode={mode}>{children}</Theme>
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Root>
    {shared ? <PublicReport token={shared[1]} /> : (
      <BrowserRouter>
        <AuthGate>
          <StoreProvider>
            <App />
          </StoreProvider>
        </AuthGate>
      </BrowserRouter>
    )}
    </Root>
  </StrictMode>,
)
