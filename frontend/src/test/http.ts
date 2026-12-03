import { vi } from 'vitest'

/** Creates a fetch Response with a JSON body. */
export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

/** The fake fetch installed by src/test/setup.ts, typed for convenience. */
export function mockedFetch() {
  return vi.mocked(fetch)
}
