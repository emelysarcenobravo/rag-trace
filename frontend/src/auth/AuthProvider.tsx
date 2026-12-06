import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { setAccessTokenGetter } from '../api/client'
import { AuthContext, type AuthContextValue, type AuthState } from './authContext'
import { authModeOf, type AuthService, type AuthSession } from './authService'

function toState(session: AuthSession | null): AuthState {
  return session ? { status: 'signedIn', session, mode: authModeOf(session.user) } : { status: 'signedOut' }
}

export interface AuthProviderProps {
  /** The auth provider: Supabase in the app, a fake in tests. Must be stable. */
  service: AuthService
  children: ReactNode
}

/**
 * Keeps track of who is signed in (account, guest, or demo) and gives every
 * API request the current access token.
 */
export function AuthProvider({ service, children }: AuthProviderProps) {
  const [state, setState] = useState<AuthState>({ status: 'loading' })

  useEffect(() => {
    // Every backend request asks for a fresh token (Supabase refreshes it when needed).
    setAccessTokenGetter(async () => (await service.getSession())?.accessToken ?? null)

    let active = true
    service.getSession().then(
      (session) => {
        if (active) setState(toState(session))
      },
      // A broken saved session is treated as signed out; the visitor can start again.
      () => {
        if (active) setState({ status: 'signedOut' })
      },
    )
    const unsubscribe = service.onSessionChange((session) => {
      if (active) setState(toState(session))
    })

    return () => {
      active = false
      unsubscribe()
      setAccessTokenGetter(() => Promise.resolve(null))
    }
  }, [service])

  const value = useMemo<AuthContextValue>(
    () => ({
      state,
      startAnonymous: (workspace, captchaToken) => service.startAnonymous(workspace, captchaToken),
      setWorkspace: (workspace) => service.setWorkspace(workspace),
      signUp: (email, password, captchaToken) => service.signUp(email, password, captchaToken),
      signIn: (email, password, captchaToken) => service.signIn(email, password, captchaToken),
      signOut: () => service.signOut(),
    }),
    [service, state],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
