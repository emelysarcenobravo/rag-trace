import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import './index.css'
import App from './App.tsx'
import { AuthNotConfigured } from './auth/AuthNotConfigured'
import { AuthProvider } from './auth/AuthProvider'
import { createAuthServiceFromEnv } from './auth/supabaseAuthService'

// Created once, outside React, so it's the same object on every render.
const authService = createAuthServiceFromEnv()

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
