import { vi } from 'vitest'
import type { AuthMode, AuthService, AuthSession } from '../auth/authService'

export const TEST_ACCESS_TOKEN = 'test-access-token'

/** A session for each way of using RagTrace, with stable ids. */
export function makeSession(mode: AuthMode, email = 'reader@example.com'): AuthSession {
  return {
    accessToken: TEST_ACCESS_TOKEN,
    user:
      mode === 'account'
        ? { id: 'user-account', email, isAnonymous: false, workspace: null }
        : { id: `user-${mode}`, email: null, isAnonymous: true, workspace: mode },
  }
}

/**
 * An in-memory AuthService for tests. Every method is a vi.fn, so tests can
 * check calls or make one fail (e.g. signIn.mockRejectedValueOnce(...)).
 */
export function createFakeAuth(initial: AuthMode | 'signedOut' = 'guest') {
  let session: AuthSession | null = initial === 'signedOut' ? null : makeSession(initial)
  const listeners = new Set<(session: AuthSession | null) => void>()

  function setSession(next: AuthSession | null) {
    session = next
    listeners.forEach((listener) => listener(session))
  }

  const service = {
    getSession: vi.fn(() => Promise.resolve(session)),
    onSessionChange: vi.fn((listener: (session: AuthSession | null) => void) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    }),
    startAnonymous: vi.fn(async (workspace: 'demo' | 'guest', _captchaToken?: string | null) =>
      setSession(makeSession(workspace)),
    ),
    setWorkspace: vi.fn(async (workspace: 'demo' | 'guest') => {
      if (!session) throw new Error('Not signed in.')
      setSession({ ...session, user: { ...session.user, workspace } })
    }),
    signUp: vi.fn(async (email: string, _password: string, _captchaToken?: string | null) => {
      setSession(makeSession('account', email))
      return { needsEmailConfirmation: false }
    }),
    signIn: vi.fn(async (email: string, _password: string, _captchaToken?: string | null) =>
      setSession(makeSession('account', email)),
    ),
    signOut: vi.fn(async () => setSession(null)),
  } satisfies AuthService

  return service
}

export type FakeAuth = ReturnType<typeof createFakeAuth>
