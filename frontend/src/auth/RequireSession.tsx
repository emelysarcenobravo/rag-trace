import { Navigate, Outlet } from 'react-router'
import { ROUTES } from '../components/layout/navigation'
import { askSessionStorageKey } from '../state/askSession'
import { AskSessionProvider } from '../state/AskSessionProvider'
import { useAuth } from './authContext'

/**
 * Guards the app's pages: signed-out visitors go to the welcome page.
 *
 * Each user gets their own conversation (keyed by user id), so switching
 * users never shows someone else's questions.
 */
export function RequireSession() {
  const { state } = useAuth()

  if (state.status === 'loading') {
    return (
      <p role="status" className="p-8 text-center text-sm text-ink-muted">
        Loading…
      </p>
    )
  }

  if (state.status === 'signedOut') return <Navigate to={ROUTES.welcome} replace />

  const userId = state.session.user.id
  return (
    <AskSessionProvider key={userId} storageKey={askSessionStorageKey(userId)}>
      <Outlet />
    </AskSessionProvider>
  )
}
