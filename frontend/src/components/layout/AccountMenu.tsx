import { LogOut } from 'lucide-react'
import { useState } from 'react'
import { useAuth } from '../../auth/authContext'
import type { AuthMode } from '../../auth/authService'
import { clearSavedAskSessions } from '../../state/askSession'
import { Badge, Button } from '../ui'

const MODE_LABELS: Record<AuthMode, { badge: string; signOut: string }> = {
  demo: { badge: 'Demo', signOut: 'Exit demo' },
  guest: { badge: 'Guest', signOut: 'End guest session' },
  account: { badge: 'Account', signOut: 'Sign out' },
}

/** Shows how you're using RagTrace (demo, guest, or your email) and lets you leave. */
export function AccountMenu() {
  const { state, signOut } = useAuth()
  const [isSigningOut, setIsSigningOut] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (state.status !== 'signedIn') return null

  const labels = MODE_LABELS[state.mode]
  const email = state.session.user.email

  async function handleSignOut() {
    setIsSigningOut(true)
    setError(null)
    try {
      await signOut()
    } catch {
      setError("Couldn't sign out. Check your connection and try again.")
    } finally {
      // Remove saved conversations even if the server call failed, so the next
      // person using this browser can't see them.
      clearSavedAskSessions(window.sessionStorage)
      setIsSigningOut(false)
    }
  }

  return (
    <div className="ml-auto flex min-w-0 items-center gap-2">
      <Badge tone={state.mode === 'account' ? 'neutral' : 'brand'}>{labels.badge}</Badge>
      {email && (
        <span className="hidden max-w-48 truncate text-sm text-ink-muted sm:inline" title={email}>
          {email}
        </span>
      )}
      <Button
        variant="ghost"
        size="sm"
        icon={<LogOut className="size-4" />}
        onClick={handleSignOut}
        disabled={isSigningOut}
        // One accessible name on every screen size; the text is only visible on wider screens.
        aria-label={labels.signOut}
      >
        <span aria-hidden="true" className="hidden sm:inline">
          {labels.signOut}
        </span>
      </Button>
      {error && (
        <p role="alert" className="sr-only">
          {error}
        </p>
      )}
    </div>
  )
}
