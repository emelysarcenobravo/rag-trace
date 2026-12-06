import { useEffect, useState } from 'react'
import { Outlet } from 'react-router'
import { backendIsAwake, waitForBackend } from '../../api/backendStatus'
import { ErrorState } from '../ui'

/** Don't flash a message when the backend answers quickly. */
export const WAKING_MESSAGE_DELAY_MS = 1_500

type Status = 'checking' | 'waking' | 'ready' | 'unavailable'

/**
 * Shows the app's pages only once the backend is awake. While a sleeping
 * backend starts, it explains the wait instead of letting every page fail.
 */
export function BackendGate() {
  const [status, setStatus] = useState<Status>(() => (backendIsAwake() ? 'ready' : 'checking'))
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    // Always wait (it resolves at once if the backend is awake): the check may
    // have finished between the first render and this effect.
    let active = true
    const showWaking = setTimeout(() => {
      if (active) setStatus((current) => (current === 'checking' ? 'waking' : current))
    }, WAKING_MESSAGE_DELAY_MS)

    waitForBackend().then(
      () => {
        if (active) setStatus('ready')
      },
      () => {
        if (active) setStatus('unavailable')
      },
    )

    return () => {
      active = false
      clearTimeout(showWaking)
    }
  }, [attempt])

  if (status === 'ready') return <Outlet />

  if (status === 'unavailable') {
    return (
      <main className="flex min-h-screen items-center justify-center bg-canvas px-4">
        <ErrorState
          title="The server isn't responding"
          message="The RagTrace server isn't responding. Please try again in a few minutes."
          onRetry={() => {
            setStatus('waking')
            setAttempt((count) => count + 1)
          }}
        />
      </main>
    )
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas px-4">
      {/* role="status" makes screen readers announce the message politely. */}
      <div role="status" className="flex max-w-sm flex-col items-center gap-3 text-center">
        {status === 'waking' && (
          <>
            <span
              aria-hidden="true"
              className="size-8 animate-spin rounded-full border-4 border-brand-100 border-t-brand-600 motion-reduce:animate-none"
            />
            <p className="text-base font-medium text-ink">Waking up the RagTrace server…</p>
            <p className="text-sm text-ink-muted">
              It sleeps when nobody has used it for a while, so this can take a minute or two. The page
              will continue on its own.
            </p>
          </>
        )}
      </div>
    </main>
  )
}
