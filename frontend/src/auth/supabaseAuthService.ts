import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js'
import type { AnonymousWorkspace, AuthService, AuthSession, CaptchaToken } from './authService'

/**
 * Supabase gives the same error for a wrong password and for an email with no
 * account, so nobody can find out which emails are registered. Keep it that way.
 */
export const INVALID_CREDENTIALS_MESSAGE = 'The email or password is incorrect.'

export const AUTH_NETWORK_ERROR_MESSAGE =
  "Couldn't reach the sign-in service. Check your connection and try again."

/**
 * Supabase's error messages, rewritten for people. Unknown messages are
 * shown as they are (Supabase's messages are already readable).
 */
const FRIENDLY_MESSAGES: Array<[RegExp, string]> = [
  [/invalid login credentials/i, INVALID_CREDENTIALS_MESSAGE],
  [/user already registered/i, 'An account with this email already exists. Sign in instead.'],
  [/email not confirmed/i, 'Confirm your email first: check your inbox for the link.'],
  [/password should be at least/i, 'Use a password with at least 8 characters.'],
  [/anonymous sign-ins are disabled/i, 'Guest and demo access are turned off on the server.'],
  [/captcha/i, 'The security check failed or expired. Please try again.'],
  [/fetch|network/i, AUTH_NETWORK_ERROR_MESSAGE],
]

export function friendlyAuthMessage(message: string): string {
  for (const [pattern, friendly] of FRIENDLY_MESSAGES) {
    if (pattern.test(message)) return friendly
  }
  return message
}

function fail(error: { message: string } | null): void {
  if (error) throw new Error(friendlyAuthMessage(error.message))
}

function isWorkspace(value: unknown): value is AnonymousWorkspace {
  return value === 'demo' || value === 'guest'
}

/** Converts Supabase's session into the app's smaller AuthSession. */
export function toAuthSession(session: Session | null): AuthSession | null {
  if (!session) return null
  const { user } = session
  const workspace = user.user_metadata?.workspace
  return {
    accessToken: session.access_token,
    user: {
      id: user.id,
      email: user.email ?? null,
      isAnonymous: user.is_anonymous === true,
      workspace: isWorkspace(workspace) ? workspace : null,
    },
  }
}

/** Supabase's captchaToken option, only when there is a token. */
function captchaOption(captchaToken: CaptchaToken | undefined): { captchaToken?: string } {
  return captchaToken ? { captchaToken } : {}
}

/** The real AuthService, backed by Supabase Auth. */
export function supabaseAuthService(client: SupabaseClient): AuthService {
  const { auth } = client

  return {
    async getSession() {
      const { data, error } = await auth.getSession()
      fail(error)
      return toAuthSession(data.session)
    },

    onSessionChange(listener) {
      const { data } = auth.onAuthStateChange((_event, session) => listener(toAuthSession(session)))
      return () => data.subscription.unsubscribe()
    },

    async startAnonymous(workspace, captchaToken) {
      const { error } = await auth.signInAnonymously({
        options: { data: { workspace }, ...captchaOption(captchaToken) },
      })
      fail(error)
    },

    async setWorkspace(workspace) {
      const { error } = await auth.updateUser({ data: { workspace } })
      fail(error)
    },

    async signUp(email, password, captchaToken) {
      const { data, error } = await auth.signUp({ email, password, options: captchaOption(captchaToken) })
      fail(error)
      // With email confirmation on, Supabase returns a user but no session yet.
      return { needsEmailConfirmation: data.session === null }
    },

    async signIn(email, password, captchaToken) {
      const { error } = await auth.signInWithPassword({
        email,
        password,
        options: captchaOption(captchaToken),
      })
      fail(error)
    },

    async signOut() {
      const { error } = await auth.signOut()
      fail(error)
    },
  }
}

/**
 * The app's AuthService from VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY,
 * or null when they aren't set (the app then explains how to configure them).
 */
export function createAuthServiceFromEnv(): AuthService | null {
  const url = import.meta.env.VITE_SUPABASE_URL
  const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (!url || !publishableKey) return null

  return supabaseAuthService(
    createClient(url, publishableKey, {
      auth: { persistSession: true, autoRefreshToken: true },
    }),
  )
}
