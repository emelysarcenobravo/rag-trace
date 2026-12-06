import { createContext, useContext } from 'react'
import type { AnonymousWorkspace, AuthMode, AuthSession, CaptchaToken, SignUpResult } from './authService'

export type AuthState =
  | { status: 'loading' }
  | { status: 'signedOut' }
  | { status: 'signedIn'; session: AuthSession; mode: AuthMode }

export interface AuthContextValue {
  state: AuthState
  startAnonymous: (workspace: AnonymousWorkspace, captchaToken?: CaptchaToken) => Promise<void>
  setWorkspace: (workspace: AnonymousWorkspace) => Promise<void>
  signUp: (email: string, password: string, captchaToken?: CaptchaToken) => Promise<SignUpResult>
  signIn: (email: string, password: string, captchaToken?: CaptchaToken) => Promise<void>
  signOut: () => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)

/** Reads the sign-in state and actions. Must be used inside <AuthProvider>. */
export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>.')
  return value
}
