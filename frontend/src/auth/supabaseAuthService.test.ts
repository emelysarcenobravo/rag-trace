import type { Session, SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'
import {
  AUTH_NETWORK_ERROR_MESSAGE,
  friendlyAuthMessage,
  supabaseAuthService,
  toAuthSession,
} from './supabaseAuthService'

function supabaseSession(user: Record<string, unknown>): Session {
  return { access_token: 'token-123', user } as unknown as Session
}

/** A stand-in for supabase.auth with only the methods the adapter uses. */
function fakeClient(overrides: Record<string, unknown> = {}) {
  const auth = {
    getSession: vi.fn().mockResolvedValue({ data: { session: null }, error: null }),
    onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
    signInAnonymously: vi.fn().mockResolvedValue({ data: {}, error: null }),
    updateUser: vi.fn().mockResolvedValue({ data: {}, error: null }),
    signUp: vi.fn().mockResolvedValue({ data: { session: {} }, error: null }),
    signInWithPassword: vi.fn().mockResolvedValue({ data: {}, error: null }),
    signOut: vi.fn().mockResolvedValue({ error: null }),
    ...overrides,
  }
  return { client: { auth } as unknown as SupabaseClient, auth }
}

describe('toAuthSession', () => {
  it('maps an account', () => {
    expect(
      toAuthSession(supabaseSession({ id: 'u1', email: 'a@b.com', is_anonymous: false, user_metadata: {} })),
    ).toEqual({
      accessToken: 'token-123',
      user: { id: 'u1', email: 'a@b.com', isAnonymous: false, workspace: null },
    })
  })

  it.each(['demo', 'guest'] as const)('maps an anonymous %s session', (workspace) => {
    expect(
      toAuthSession(supabaseSession({ id: 'u2', is_anonymous: true, user_metadata: { workspace } }))?.user,
    ).toEqual({ id: 'u2', email: null, isAnonymous: true, workspace })
  })

  it('ignores an unknown workspace value and treats a missing session as signed out', () => {
    expect(
      toAuthSession(supabaseSession({ id: 'u3', is_anonymous: true, user_metadata: { workspace: 'admin' } }))
        ?.user.workspace,
    ).toBeNull()
    expect(toAuthSession(null)).toBeNull()
  })
})

describe('friendlyAuthMessage', () => {
  it.each([
    ['Invalid login credentials', 'The email or password is incorrect.'],
    ['User already registered', 'An account with this email already exists. Sign in instead.'],
    ['Anonymous sign-ins are disabled', 'Guest and demo access are turned off on the server.'],
    ['Failed to fetch', AUTH_NETWORK_ERROR_MESSAGE],
    ['Something new from Supabase', 'Something new from Supabase'],
  ])('turns "%s" into a readable message', (raw, friendly) => {
    expect(friendlyAuthMessage(raw)).toBe(friendly)
  })
})

describe('supabaseAuthService', () => {
  it('starts an anonymous session labelled with its workspace', async () => {
    const { client, auth } = fakeClient()

    await supabaseAuthService(client).startAnonymous('demo')

    expect(auth.signInAnonymously).toHaveBeenCalledWith({ options: { data: { workspace: 'demo' } } })
  })

  it('sends the bot-protection token to Supabase when there is one', async () => {
    const { client, auth } = fakeClient()
    const service = supabaseAuthService(client)

    await service.startAnonymous('guest', 'token-1')
    await service.signUp('a@b.com', 'password1', 'token-2')
    await service.signIn('a@b.com', 'password1', 'token-3')
    await service.signIn('a@b.com', 'password1', null)

    expect(auth.signInAnonymously).toHaveBeenCalledWith({
      options: { data: { workspace: 'guest' }, captchaToken: 'token-1' },
    })
    expect(auth.signUp).toHaveBeenCalledWith({
      email: 'a@b.com',
      password: 'password1',
      options: { captchaToken: 'token-2' },
    })
    expect(auth.signInWithPassword).toHaveBeenNthCalledWith(1, {
      email: 'a@b.com',
      password: 'password1',
      options: { captchaToken: 'token-3' },
    })
    // Without bot protection, no token is sent.
    expect(auth.signInWithPassword).toHaveBeenNthCalledWith(2, {
      email: 'a@b.com',
      password: 'password1',
      options: {},
    })
  })

  it('switches workspace by updating the same user', async () => {
    const { client, auth } = fakeClient()

    await supabaseAuthService(client).setWorkspace('guest')

    expect(auth.updateUser).toHaveBeenCalledWith({ data: { workspace: 'guest' } })
  })

  it('reports when a new account must confirm its email first', async () => {
    const { client } = fakeClient({
      signUp: vi.fn().mockResolvedValue({ data: { user: {}, session: null }, error: null }),
    })

    await expect(supabaseAuthService(client).signUp('a@b.com', 'password1')).resolves.toEqual({
      needsEmailConfirmation: true,
    })
  })

  it('throws Supabase errors as readable messages', async () => {
    const { client } = fakeClient({
      signInWithPassword: vi
        .fn()
        .mockResolvedValue({ data: {}, error: { message: 'Invalid login credentials' } }),
    })

    await expect(supabaseAuthService(client).signIn('a@b.com', 'wrong')).rejects.toThrow(
      'The email or password is incorrect.',
    )
  })

  it('forwards session changes and can unsubscribe', () => {
    const unsubscribe = vi.fn()
    let callback!: (event: string, session: Session | null) => void
    const { client } = fakeClient({
      onAuthStateChange: vi.fn((received) => {
        callback = received
        return { data: { subscription: { unsubscribe } } }
      }),
    })
    const listener = vi.fn()

    const stop = supabaseAuthService(client).onSessionChange(listener)
    callback('SIGNED_OUT', null)
    stop()

    expect(listener).toHaveBeenCalledWith(null)
    expect(unsubscribe).toHaveBeenCalled()
  })
})
