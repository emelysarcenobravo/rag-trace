import { Navigate, Route, Routes } from 'react-router'
import { AppShell } from './components/layout/AppShell'
import { ROUTES } from './components/layout/navigation'
import { AskPage } from './pages/AskPage'
import { DocumentsPage } from './pages/DocumentsPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { AskSessionProvider } from './state/AskSessionProvider'

/**
 * Maps URLs to pages. Every page renders inside AppShell (top bar + sidebar).
 * The router itself (BrowserRouter) is set up in main.tsx so tests can supply
 * their own router (MemoryRouter) with any starting URL.
 */
function App() {
  return (
    <AskSessionProvider>
      <Routes>
        <Route element={<AppShell />}>
          {/* "replace" swaps "/" out of history so Back doesn't bounce to it. */}
          <Route index element={<Navigate to={ROUTES.ask} replace />} />
          <Route path={ROUTES.ask} element={<AskPage />} />
          <Route path={ROUTES.documents} element={<DocumentsPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </AskSessionProvider>
  )
}

export default App
