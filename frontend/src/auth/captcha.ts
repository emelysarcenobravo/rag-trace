/**
 * Bot protection for signing in, signing up, and starting a guest or demo
 * session, with Cloudflare Turnstile.
 *
 * Turnstile runs a check in the browser (usually invisible to people) and
 * gives the page a one-time token. The page sends the token with the sign-in
 * request, and Supabase verifies it with Cloudflare using the *secret* key,
 * which is set in the Supabase dashboard only, never here.
 *
 * Only on when VITE_TURNSTILE_SITE_KEY is set (the deployed site). Local
 * development and tests run without it.
 */

const SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'

export interface TurnstileOptions {
  sitekey: string
  callback: (token: string) => void
  'expired-callback'?: () => void
  'error-callback'?: () => void
  'refresh-expired'?: 'auto' | 'manual' | 'never'
  theme?: 'light' | 'dark' | 'auto'
  size?: 'normal' | 'flexible' | 'compact'
}

/** The part of Cloudflare's browser API (window.turnstile) the app uses. */
export interface TurnstileApi {
  render(container: HTMLElement, options: TurnstileOptions): string
  reset(widgetId: string): void
  remove(widgetId: string): void
}

declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

/** The public site key, or null when bot protection is off. */
export function turnstileSiteKey(): string | null {
  return import.meta.env.VITE_TURNSTILE_SITE_KEY?.trim() || null
}

let loading: Promise<TurnstileApi> | null = null

/** Loads Cloudflare's script once and resolves with its API. */
export function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile)
  if (!loading) {
    loading = new Promise<TurnstileApi>((resolve, reject) => {
      const script = document.createElement('script')
      script.src = SCRIPT_URL
      script.async = true
      script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('Turnstile missing')))
      script.onerror = () => reject(new Error('Turnstile failed to load'))
      document.head.append(script)
    }).catch((error: unknown) => {
      // Let a later visit to the page try again (e.g. after a network hiccup).
      loading = null
      throw error
    })
  }
  return loading
}
