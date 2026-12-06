/**
 * What the app needs from an authentication provider. The real one wraps
 * Supabase Auth (supabaseAuthService.ts); tests use a fake (src/test/auth.tsx).
 */

/** Anonymous sessions are either the read-only demo or a guest workspace. */
export type AnonymousWorkspace = 'demo' | 'guest'

/** How the current visitor is using RagTrace. */
export type AuthMode = AnonymousWorkspace | 'account'

export interface AuthUser {
  id: string
  /** Null for demo and guest sessions. */
  email: string | null
  isAnonymous: boolean
  /** The workspace chosen for an anonymous session, if any. */
  workspace: AnonymousWorkspace | null
}

export interface AuthSession {
  /** Sent to the backend as "Authorization: Bearer <token>". */
  accessToken: string
  user: AuthUser
}

export interface SignUpResult {
  /** True when the user must confirm their email before signing in. */
  needsEmailConfirmation: boolean
}

/**
 * A one-time Cloudflare Turnstile token (see captcha.ts), or null when bot
 * protection is off. Supabase checks it before signing anyone in.
 */
export type CaptchaToken = string | null

export interface AuthService {
  /** The current session, refreshed if needed, or null when signed out. */
  getSession(): Promise<AuthSession | null>
  /** Calls `listener` whenever the session changes. Returns an unsubscribe function. */
  onSessionChange(listener: (session: AuthSession | null) => void): () => void
  /** Starts a demo or guest session without any sign-up. */
  startAnonymous(workspace: AnonymousWorkspace, captchaToken?: CaptchaToken): Promise<void>
  /** Switches an anonymous session between demo and guest (same user). */
  setWorkspace(workspace: AnonymousWorkspace): Promise<void>
  signUp(email: string, password: string, captchaToken?: CaptchaToken): Promise<SignUpResult>
  signIn(email: string, password: string, captchaToken?: CaptchaToken): Promise<void>
  signOut(): Promise<void>
}

/** How a session is being used: an account, or the workspace of an anonymous session. */
export function authModeOf(user: AuthUser): AuthMode {
  if (!user.isAnonymous) return 'account'
  return user.workspace === 'demo' ? 'demo' : 'guest'
}
