import { vi } from 'vitest'
import { API_BASE_URL } from '../api/client'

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

/**
 * A handler for one endpoint. Return a new Response each time (a Response body
 * can only be read once), or a Promise to control when the request finishes.
 */
export type RouteHandler = (request: { body: unknown }) => Response | Promise<Response>

/**
 * Makes the fake fetch behave like a small backend. Keys are "METHOD /path",
 * e.g. { 'GET /documents': () => jsonResponse([]) }. Any request without a
 * matching route fails the same way an unreachable server would.
 */
export function mockApi(routes: Record<string, RouteHandler>) {
  mockedFetch().mockImplementation(async (input, init) => {
    const url = String(input)
    const path = url.startsWith(API_BASE_URL) ? url.slice(API_BASE_URL.length) : url
    const method = (init?.method ?? 'GET').toUpperCase()
    const handler = routes[`${method} ${path}`]

    if (!handler) throw new TypeError(`No mock for ${method} ${path}`)

    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined
    return handler({ body })
  })
}

/** The parsed JSON bodies sent to one endpoint, in order. */
export function sentBodies(method: string, path: string): unknown[] {
  return mockedFetch()
    .mock.calls.filter(
      ([input, init]) =>
        String(input) === `${API_BASE_URL}${path}` &&
        (init?.method ?? 'GET').toUpperCase() === method,
    )
    .map(([, init]) => (typeof init?.body === 'string' ? JSON.parse(init.body) : undefined))
}
