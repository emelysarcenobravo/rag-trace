import { describe, expect, it } from 'vitest'
import { jsonResponse, mockedFetch } from '../test/http'
import {
  API_BASE_URL,
  ApiError,
  NETWORK_ERROR_MESSAGE,
  UNEXPECTED_RESPONSE_MESSAGE,
  apiUrl,
  getErrorDetail,
  requestJson,
} from './client'

describe('apiUrl', () => {
  it('defaults to the local backend when VITE_API_BASE_URL is not set', () => {
    expect(API_BASE_URL).toBe('http://localhost:8000')
  })

  it('joins the base URL and path with exactly one slash', () => {
    expect(apiUrl('/documents')).toBe('http://localhost:8000/documents')
    expect(apiUrl('documents')).toBe('http://localhost:8000/documents')
  })
})

describe('getErrorDetail', () => {
  it('reads a FastAPI string detail', () => {
    expect(getErrorDetail({ detail: 'Unable to retrieve documents.' })).toBe(
      'Unable to retrieve documents.',
    )
  })

  it('joins FastAPI validation (422) messages', () => {
    expect(
      getErrorDetail({ detail: [{ msg: 'Field required' }, { msg: 'Too long' }] }),
    ).toBe('Field required Too long')
  })

  it('returns null for bodies without a usable detail', () => {
    expect(getErrorDetail(undefined)).toBeNull()
    expect(getErrorDetail({ message: 'nope' })).toBeNull()
    expect(getErrorDetail({ detail: '' })).toBeNull()
    expect(getErrorDetail({ detail: [{ other: 1 }] })).toBeNull()
  })
})

describe('requestJson', () => {
  it('requests the full URL and returns the parsed JSON', async () => {
    mockedFetch().mockResolvedValueOnce(jsonResponse([{ id: 1 }]))

    await expect(requestJson('/documents')).resolves.toEqual([{ id: 1 }])

    const [url, init] = mockedFetch().mock.calls[0]
    expect(url).toBe('http://localhost:8000/documents')
    expect(init?.headers).toMatchObject({ Accept: 'application/json' })
  })

  it('throws an ApiError with the backend detail on HTTP errors', async () => {
    mockedFetch().mockResolvedValueOnce(
      jsonResponse({ detail: 'Unable to retrieve documents.' }, 503),
    )

    const error = await requestJson('/documents').catch((caught: unknown) => caught)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ message: 'Unable to retrieve documents.', status: 503 })
  })

  it('falls back to a generic message when the error body has no detail', async () => {
    mockedFetch().mockResolvedValueOnce(new Response('Internal Server Error', { status: 500 }))

    await expect(requestJson('/documents')).rejects.toMatchObject({
      message: 'Request failed with status 500.',
      status: 500,
    })
  })

  it('throws a friendly network error when the server cannot be reached', async () => {
    mockedFetch().mockRejectedValueOnce(new TypeError('Failed to fetch'))

    await expect(requestJson('/documents')).rejects.toMatchObject({
      message: NETWORK_ERROR_MESSAGE,
      status: 0,
    })
  })

  it('rejects successful responses that are not JSON', async () => {
    mockedFetch().mockResolvedValueOnce(new Response('<html></html>', { status: 200 }))

    await expect(requestJson('/documents')).rejects.toMatchObject({
      message: UNEXPECTED_RESPONSE_MESSAGE,
    })
  })
})
