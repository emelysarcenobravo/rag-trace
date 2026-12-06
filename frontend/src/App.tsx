import { Navigate, Route, Routes } from 'react-router'
import { RequireSession } from './auth/RequireSession'
import { AppShell } from './components/layout/AppShell'
import { BackendGate } from './components/layout/BackendGate'
import { ROUTES } from './components/layout/navigation'
import { AskPage } from './pages/AskPage'
import { DocumentsPage } from './pages/DocumentsPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { SignInPage } from './pages/SignInPage'
import { WelcomePage } from './pages/WelcomePage'

/**
 * Maps URLs to pages.
 *
 * The welcome and sign-in pages are public. Every other page needs a session
 * (demo, guest, or account) and renders inside AppShell (top bar + sidebar).
 * RequireSession sends signed-out visitors to welcome, and holds each user's
 * conversation so it's kept while visiting other pages. BackendGate waits for
 * a sleeping backend to wake up before showing those pages.
 *
 * The router (BrowserRouter) and AuthProvider are set up in main.tsx, so tests
 * can supply their own router (MemoryRouter) and a fake sign-in service.
 */
function App() {
  return (
    <Routes>
      <Route path={ROUTES.welcome} element={<WelcomePage />} />
      <Route path={ROUTES.signIn} element={<SignInPage />} />
      <Route element={<RequireSession />}>
        <Route element={<BackendGate />}>
          <Route element={<AppShell />}>
            {/* "replace" swaps "/" out of history so Back doesn't bounce to it. */}
            <Route index element={<Navigate to={ROUTES.ask} replace />} />
            <Route path={ROUTES.ask} element={<AskPage />} />
            <Route path={ROUTES.documents} element={<DocumentsPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Route>
      </Route>
    </Routes>
  )
}

export default App
