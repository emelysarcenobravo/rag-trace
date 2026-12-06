import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { loadTurnstile, turnstileSiteKey } from './captcha'

export const CAPTCHA_LOAD_ERROR_MESSAGE =
  "The security check couldn't load. Turn off content blockers for this site or reload the page."
export const CAPTCHA_FAILED_MESSAGE = 'The security check failed. Please try again.'

export interface Captcha {
  /** False when bot protection is off (local development, tests). */
  required: boolean
  /** The one-time token to send with the next sign-in request, once the check has passed. */
  token: string | null
  /** The widget to place in the form. Null when bot protection is off. */
  widget: ReactNode
  /** Tokens work only once: call after every sign-in attempt to get a new one. */
  reset: () => void
  /** A problem to show the user, if the check couldn't load or failed. */
  error: string | null
}

/**
 * Cloudflare Turnstile for a sign-in form. When protection is off, `token` is
 * always null and `required` is false, so forms work as before.
 */
export function useCaptcha(): Captcha {
  const siteKey = turnstileSiteKey()
  const containerRef = useRef<HTMLDivElement>(null)
  const widgetIdRef = useRef<string | null>(null)
  const [token, setToken] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!siteKey) return

    let active = true
    loadTurnstile().then(
      (turnstile) => {
        const container = containerRef.current
        if (!active || !container) return
        widgetIdRef.current = turnstile.render(container, {
          sitekey: siteKey,
          callback: (newToken) => {
            setToken(newToken)
            setError(null)
          },
          'expired-callback': () => setToken(null),
          'error-callback': () => {
            setToken(null)
            setError(CAPTCHA_FAILED_MESSAGE)
          },
          'refresh-expired': 'auto',
          theme: 'light',
          size: 'flexible',
        })
      },
      () => {
        if (active) setError(CAPTCHA_LOAD_ERROR_MESSAGE)
      },
    )

    return () => {
      active = false
      if (widgetIdRef.current && window.turnstile) window.turnstile.remove(widgetIdRef.current)
      widgetIdRef.current = null
    }
  }, [siteKey])

  const reset = useCallback(() => {
    setToken(null)
    if (widgetIdRef.current && window.turnstile) window.turnstile.reset(widgetIdRef.current)
  }, [])

  return {
    required: siteKey !== null,
    token,
    widget: siteKey ? <div ref={containerRef} className="min-h-[65px]" data-testid="captcha" /> : null,
    reset,
    error,
  }
}
