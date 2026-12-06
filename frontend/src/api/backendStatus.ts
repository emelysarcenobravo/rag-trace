import { apiUrl } from './client'

/**
 * Is the backend awake?
 *
 * The deployed backend (on Google Cloud Run) sleeps when nobody uses it, and
 * the first request afterwards waits while it starts (usually under a minute).
 * Instead of showing errors during that time, the app waits here: it calls
 * GET /health (public, no sign-in) until the backend answers.
 *
 * The check starts as soon as the app loads (see main.tsx), so the backend is
 * already waking up while a visitor reads the welcome page. Once it has
 * answered, it's considered awake for the rest of the visit.
 */

/** How long to keep trying before telling the user something is wrong. */
export const WAKE_UP_TIMEOUT_MS = 4 * 60_000
/** Pause between attempts. */
export const RETRY_DELAY_MS = 5_000
/** Give up on a single attempt after this long (a starting server may hang). */
export const ATTEMPT_TIMEOUT_MS = 15_000

let isAwake = false
let pending: Promise<void> | null = null

export class BackendUnavailableError extends Error {
  constructor() {
    super("The RagTrace server isn't responding. Please try again in a few minutes.")
    this.name = 'BackendUnavailableError'
  }
}

/** True once the backend has answered during this visit. */
export function backendIsAwake(): boolean {
  return isAwake
}

async function healthCheckSucceeds(): Promise<boolean> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), ATTEMPT_TIMEOUT_MS)
  try {
    const response = await fetch(apiUrl('/health'), { signal: controller.signal })
    if (!response.ok) return false
    const body: unknown = await response.json()
    // A proxy or error page may answer instead; only our API says "healthy".
    return typeof body === 'object' && body !== null && 'status' in body && body.status === 'healthy'
  } catch {
    return false
  } finally {
    clearTimeout(timer)
  }
}

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds))
}

async function pollUntilAwake(): Promise<void> {
  const deadline = Date.now() + WAKE_UP_TIMEOUT_MS
  for (;;) {
    if (await healthCheckSucceeds()) {
      isAwake = true
      return
    }
    if (Date.now() + RETRY_DELAY_MS > deadline) throw new BackendUnavailableError()
    await wait(RETRY_DELAY_MS)
  }
}

/**
 * Resolves once the backend answers; rejects with BackendUnavailableError if
 * it doesn't within WAKE_UP_TIMEOUT_MS. Every caller shares the same check,
 * and calling it again after a failure starts a new one.
 */
export function waitForBackend(): Promise<void> {
  if (isAwake) return Promise.resolve()
  if (!pending) {
    pending = pollUntilAwake().finally(() => {
      pending = null
    })
  }
  return pending
}

/** Tests only: pretend the backend is (or isn't yet) awake. */
export function setBackendAwakeForTests(awake: boolean): void {
  isAwake = awake
  pending = null
}
