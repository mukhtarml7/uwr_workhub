import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import '@fontsource-variable/inter'
import './index.css'
import App from './App.jsx'
import { initTheme } from './data/theme'
import { StoreProvider } from './data/store.jsx'
import AuthGate from './components/AuthGate.jsx'
import PublicReport from './pages/PublicReport.jsx'

const shared = window.location.pathname.match(/^\/r\/([a-f0-9]{36})$/)

initTheme()
createRoot(document.getElementById('root')).render(
  <StrictMode>
    {shared ? <PublicReport token={shared[1]} /> : (
      <BrowserRouter>
        <AuthGate>
          <StoreProvider>
            <App />
          </StoreProvider>
        </AuthGate>
      </BrowserRouter>
    )}
  </StrictMode>,
)
