import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import './index.css'
import App from './App.tsx'
import { waitForBackend } from './api/backendStatus'
import { AuthNotConfigured } from './auth/AuthNotConfigured'
import { AuthProvider } from './auth/AuthProvider'
import { createAuthServiceFromEnv } from './auth/supabaseAuthService'

// Created once, outside React, so it's the same object on every render.
const authService = createAuthServiceFromEnv()

// Start waking the backend right away (it may be asleep), so it's ready by the
// time the visitor has chosen how to use RagTrace. Errors are shown by BackendGate.
waitForBackend().catch(() => {})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {authService ? (
      <AuthProvider service={authService}>
        {/* BrowserRouter keeps the UI in sync with the address bar URL. */}
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </AuthProvider>
    ) : (
      <AuthNotConfigured />
    )}
  </StrictMode>,
)
