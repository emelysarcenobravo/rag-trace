import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { jsonResponse, mockedFetch } from '../test/http'
import {
  BackendUnavailableError,
  RETRY_DELAY_MS,
  WAKE_UP_TIMEOUT_MS,
  backendIsAwake,
  setBackendAwakeForTests,
  waitForBackend,
} from './backendStatus'

describe('waitForBackend', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    setBackendAwakeForTests(false)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('resolves as soon as GET /health answers', async () => {
    mockedFetch().mockResolvedValueOnce(jsonResponse({ status: 'healthy' }))

    await waitForBackend()

    expect(backendIsAwake()).toBe(true)
    expect(mockedFetch().mock.calls[0][0]).toBe('http://localhost:8000/health')
  })

  it('keeps trying while the server is starting', async () => {
    mockedFetch()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      // A starting Space answers with its own page, not our API.
      .mockResolvedValueOnce(new Response('<html>Starting…</html>', { status: 503 }))
      .mockResolvedValueOnce(jsonResponse({ status: 'something else' }))
      .mockResolvedValueOnce(jsonResponse({ status: 'healthy' }))

    const ready = waitForBackend()
    await vi.advanceTimersByTimeAsync(RETRY_DELAY_MS * 3)
    await ready

    expect(mockedFetch()).toHaveBeenCalledTimes(4)
    expect(backendIsAwake()).toBe(true)
  })

  it('shares one check between callers and skips it once awake', async () => {
    mockedFetch().mockResolvedValueOnce(jsonResponse({ status: 'healthy' }))

    await Promise.all([waitForBackend(), waitForBackend()])
    await waitForBackend()

    expect(mockedFetch()).toHaveBeenCalledTimes(1)
  })

  it('gives up after the timeout, and a later call tries again', async () => {
    mockedFetch().mockRejectedValue(new TypeError('Failed to fetch'))

    const ready = waitForBackend()
    const outcome = expect(ready).rejects.toBeInstanceOf(BackendUnavailableError)
    await vi.advanceTimersByTimeAsync(WAKE_UP_TIMEOUT_MS + RETRY_DELAY_MS)
    await outcome
    expect(backendIsAwake()).toBe(false)

    mockedFetch().mockReset().mockResolvedValueOnce(jsonResponse({ status: 'healthy' }))
    await expect(waitForBackend()).resolves.toBeUndefined()
  })
})
