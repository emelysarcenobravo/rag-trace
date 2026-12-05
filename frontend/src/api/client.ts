/**
 * Central place for talking to the RagTrace backend.
 *
 * The frontend only ever talks to our FastAPI backend. The backend talks to
 * Anthropic, so no API keys are ever needed (or allowed) in browser code.
 */

/** Used when VITE_API_BASE_URL isn't set; matches the backend's local dev address. */
const DEFAULT_API_BASE_URL = 'http://localhost:8000'

export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || DEFAULT_API_BASE_URL).replace(
  /\/+$/,
  '',
)

export const NETWORK_ERROR_MESSAGE =
  "Couldn't connect to the RagTrace server. Make sure the backend is running, then try again."

export const UNEXPECTED_RESPONSE_MESSAGE = 'Received an unexpected response from the server.'

/** An error from an API call, with a message that is safe to show to users. */
export class ApiError extends Error {
  /** HTTP status code, or 0 when the server couldn't be reached. */
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

/** Returns the signed-in user's access token, or null when signed out. */
export type AccessTokenGetter = () => Promise<string | null>

let getAccessToken: AccessTokenGetter = () => Promise.resolve(null)

/**
 * Called by AuthProvider so every request carries the user's Supabase access
 * token ("Authorization: Bearer ..."). The backend uses it to tell users apart.
 */
export function setAccessTokenGetter(getter: AccessTokenGetter): void {
  getAccessToken = getter
}

/** The Authorization header for the current user, or no header when signed out. */
export async function authHeaders(): Promise<Record<string, string>> {
  const token = await getAccessToken()
  return token ? { Authorization: `Bearer ${token}` } : {}
}

/** Request options for sending `data` as a JSON POST body. */
export function jsonPost(data: unknown): RequestInit {
  return {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  }
}

/** Builds a full backend URL from a path such as "/documents". */
export function apiUrl(path: string): string {
  return `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`
}

/**
 * Pulls a readable message out of a FastAPI error body.
 * FastAPI sends {"detail": "message"} for HTTPException, and
 * {"detail": [{"msg": "..."}, ...]} for request validation (422) errors.
 */
export function getErrorDetail(body: unknown): string | null {
  if (typeof body !== 'object' || body === null || !('detail' in body)) return null

  const { detail } = body
  if (typeof detail === 'string' && detail.trim()) return detail

  if (Array.isArray(detail)) {
    const messages = detail
      .map((item: unknown) =>
        typeof item === 'object' && item !== null && 'msg' in item && typeof item.msg === 'string'
          ? item.msg
          : null,
      )
      .filter((message): message is string => message !== null)
    if (messages.length > 0) return messages.join(' ')
  }

  return null
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json()
  } catch {
    return undefined
  }
}

/**
 * Sends a request and returns the parsed JSON body.
 *
 * The result is `unknown` on purpose: callers must check its shape before
 * using it, instead of trusting that the server sent what we expected.
 * Throws ApiError for network failures, HTTP errors, and non-JSON responses.
 */
export async function requestJson(path: string, init?: RequestInit): Promise<unknown> {
  let response: Response
  try {
    response = await fetch(apiUrl(path), {
      ...init,
      headers: { Accept: 'application/json', ...(await authHeaders()), ...init?.headers },
    })
  } catch {
    // fetch only throws when no response arrived (server down, CORS, offline).
    throw new ApiError(NETWORK_ERROR_MESSAGE, 0)
  }

  const body = await readJson(response)

  if (!response.ok) {
    throw new ApiError(
      getErrorDetail(body) ?? `Request failed with status ${response.status}.`,
      response.status,
    )
  }

  if (body === undefined) {
    throw new ApiError(UNEXPECTED_RESPONSE_MESSAGE, response.status)
  }

  return body
}
