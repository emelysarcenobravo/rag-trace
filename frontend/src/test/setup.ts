// Adds DOM matchers such as toBeInTheDocument() to Vitest's expect().
import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach, vi } from 'vitest'
import { setBackendAwakeForTests } from '../api/backendStatus'

// Tests must never call a real server. Every test starts with a fake fetch that
// fails; tests that need data tell it what to return (see src/test/http.ts).
beforeEach(() => {
  // Most tests aren't about a sleeping backend; BackendGate's tests change this.
  setBackendAwakeForTests(true)
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.reject(new Error('fetch was called without a mocked response'))),
  )
})

afterEach(() => {
  // Unmount rendered components so tests stay independent.
  cleanup()
  vi.unstubAllGlobals()
  // The Ask page saves its conversation here; start every test fresh.
  window.sessionStorage.clear()
})
